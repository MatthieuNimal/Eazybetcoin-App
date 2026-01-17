/*
  # Fix claim_daily_reward to use correct profiles column

  ## Problem
  - The function tries to query profiles.user_id which doesn't exist
  - Should use profiles.id instead

  ## Solution
  - Update all references to use profiles.id
*/

CREATE OR REPLACE FUNCTION claim_daily_reward(claiming_user_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  yesterday_date date;
  user_rank integer;
  reward_amount integer;
  already_claimed boolean;
  user_diamonds bigint;
  new_token_balance integer;
BEGIN
  -- Calculate yesterday in Europe/Paris timezone
  yesterday_date := (now() AT TIME ZONE 'Europe/Paris' - interval '1 day')::date;

  -- Check if already claimed
  SELECT EXISTS(
    SELECT 1 FROM daily_leaderboard_rewards_claims
    WHERE user_id = claiming_user_id AND day_key = yesterday_date
  ) INTO already_claimed;

  IF already_claimed THEN
    -- Get the existing claim info
    SELECT rank, reward_tokens INTO user_rank, reward_amount
    FROM daily_leaderboard_rewards_claims
    WHERE user_id = claiming_user_id AND day_key = yesterday_date;

    RETURN json_build_object(
      'status', 'already_claimed',
      'rank', user_rank,
      'reward_tokens', reward_amount,
      'day_key', yesterday_date
    );
  END IF;

  -- Get user's rank and diamonds from yesterday's daily_diamond_ledger
  SELECT
    position,
    total_diamonds
  INTO user_rank, user_diamonds
  FROM (
    SELECT
      user_id,
      ROW_NUMBER() OVER (ORDER BY SUM(amount) DESC) as position,
      SUM(amount) as total_diamonds
    FROM daily_diamond_ledger
    WHERE day_key = yesterday_date
    GROUP BY user_id
  ) ranked
  WHERE user_id = claiming_user_id;

  -- If user not found in leaderboard, they're not eligible
  IF user_rank IS NULL THEN
    RETURN json_build_object(
      'status', 'not_eligible',
      'rank', NULL,
      'reward_tokens', 0,
      'day_key', yesterday_date,
      'message', 'No activity found in yesterday''s leaderboard'
    );
  END IF;

  -- Determine reward based on rank
  IF user_rank = 1 THEN
    reward_amount := 2000;
  ELSIF user_rank >= 2 AND user_rank <= 3 THEN
    reward_amount := 1200;
  ELSIF user_rank >= 4 AND user_rank <= 10 THEN
    reward_amount := 600;
  ELSIF user_rank >= 11 AND user_rank <= 50 THEN
    reward_amount := 250;
  ELSIF user_rank >= 51 AND user_rank <= 100 THEN
    reward_amount := 100;
  ELSE
    reward_amount := 0;
  END IF;

  -- If no reward, still record the claim but don't credit tokens
  IF reward_amount = 0 THEN
    INSERT INTO daily_leaderboard_rewards_claims (user_id, day_key, rank, reward_tokens)
    VALUES (claiming_user_id, yesterday_date, user_rank, reward_amount);

    RETURN json_build_object(
      'status', 'not_eligible',
      'rank', user_rank,
      'reward_tokens', 0,
      'day_key', yesterday_date,
      'message', 'Rank outside rewarded range'
    );
  END IF;

  -- Start transaction: record claim + credit tokens
  BEGIN
    -- Record the claim
    INSERT INTO daily_leaderboard_rewards_claims (user_id, day_key, rank, reward_tokens)
    VALUES (claiming_user_id, yesterday_date, user_rank, reward_amount);

    -- Credit the tokens using correct profiles.id column
    UPDATE profiles
    SET tokens = tokens + reward_amount
    WHERE id = claiming_user_id;

    -- Get new token balance using correct profiles.id column
    SELECT tokens INTO new_token_balance
    FROM profiles
    WHERE id = claiming_user_id;

    -- Return success
    RETURN json_build_object(
      'status', 'claimed',
      'rank', user_rank,
      'reward_tokens', reward_amount,
      'new_token_balance', new_token_balance,
      'day_key', yesterday_date
    );
  EXCEPTION
    WHEN OTHERS THEN
      -- Rollback will happen automatically
      RAISE WARNING 'Failed to claim reward: %', SQLERRM;
      RETURN json_build_object(
        'status', 'error',
        'message', SQLERRM
      );
  END;
END;
$$;
