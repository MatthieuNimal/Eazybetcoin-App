/*
  # Fix claim_daily_reward function for idempotent operation

  1. Corrections
    - Read from `daily_diamond_ledger` instead of `daily_leaderboard_entries`
    - Use `profiles.id` instead of `profiles.user_id`
    - Ensure transaction safety with proper rollback
    - Add detailed logging for debugging

  2. Security
    - Unique constraint on (user_id, day_key) prevents double claims at database level
    - Function is idempotent - safe to call multiple times
    - SECURITY DEFINER ensures proper permissions
*/

-- Recreate claim_daily_reward function with correct table references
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
  user_diamonds numeric;
  new_token_balance integer;
BEGIN
  -- Calculate yesterday in Europe/Paris timezone
  yesterday_date := (now() AT TIME ZONE 'Europe/Paris' - interval '1 day')::date;

  RAISE NOTICE '[CLAIM_DAILY_REWARD] User % claiming for day %', claiming_user_id, yesterday_date;

  -- Check if already claimed (protected by unique constraint)
  SELECT EXISTS(
    SELECT 1 FROM daily_leaderboard_rewards_claims
    WHERE user_id = claiming_user_id AND day_key = yesterday_date
  ) INTO already_claimed;

  IF already_claimed THEN
    -- Get the existing claim info
    SELECT rank, reward_tokens INTO user_rank, reward_amount
    FROM daily_leaderboard_rewards_claims
    WHERE user_id = claiming_user_id AND day_key = yesterday_date;

    RAISE NOTICE '[CLAIM_DAILY_REWARD] Already claimed: rank=%, reward=%', user_rank, reward_amount;

    RETURN json_build_object(
      'status', 'already_claimed',
      'rank', user_rank,
      'reward_tokens', reward_amount,
      'day_key', yesterday_date,
      'message', 'Récompense déjà réclamée'
    );
  END IF;

  -- Get user's rank and diamonds from yesterday's leaderboard (using daily_diamond_ledger)
  SELECT
    position,
    total_diamonds
  INTO user_rank, user_diamonds
  FROM (
    SELECT
      ddl.user_id,
      ROW_NUMBER() OVER (ORDER BY SUM(ddl.amount) DESC) as position,
      SUM(ddl.amount) as total_diamonds
    FROM daily_diamond_ledger ddl
    WHERE ddl.day_key = yesterday_date
    GROUP BY ddl.user_id
  ) ranked
  WHERE user_id = claiming_user_id;

  -- If user not found in leaderboard, they're not eligible
  IF user_rank IS NULL THEN
    RAISE NOTICE '[CLAIM_DAILY_REWARD] User not in leaderboard for %', yesterday_date;

    RETURN json_build_object(
      'status', 'not_eligible',
      'rank', NULL,
      'reward_tokens', 0,
      'day_key', yesterday_date,
      'message', 'Aucune activité trouvée dans le classement d''hier'
    );
  END IF;

  RAISE NOTICE '[CLAIM_DAILY_REWARD] User rank: %, diamonds: %', user_rank, user_diamonds;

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

  RAISE NOTICE '[CLAIM_DAILY_REWARD] Calculated reward: %', reward_amount;

  -- If no reward, still record the claim but don't credit tokens
  IF reward_amount = 0 THEN
    INSERT INTO daily_leaderboard_rewards_claims (user_id, day_key, rank, reward_tokens)
    VALUES (claiming_user_id, yesterday_date, user_rank, reward_amount)
    ON CONFLICT (user_id, day_key) DO NOTHING;

    RETURN json_build_object(
      'status', 'not_eligible',
      'rank', user_rank,
      'reward_tokens', 0,
      'day_key', yesterday_date,
      'message', 'Classé hors du top 100'
    );
  END IF;

  -- Record the claim (protected by unique constraint)
  INSERT INTO daily_leaderboard_rewards_claims (user_id, day_key, rank, reward_tokens)
  VALUES (claiming_user_id, yesterday_date, user_rank, reward_amount)
  ON CONFLICT (user_id, day_key) DO NOTHING;

  -- Check if insert succeeded (in case of race condition)
  IF NOT FOUND THEN
    RAISE NOTICE '[CLAIM_DAILY_REWARD] Race condition detected - claim already exists';

    -- Return already_claimed status
    RETURN json_build_object(
      'status', 'already_claimed',
      'rank', user_rank,
      'reward_tokens', reward_amount,
      'day_key', yesterday_date,
      'message', 'Récompense déjà réclamée'
    );
  END IF;

  -- Credit the tokens (using profiles.id not profiles.user_id)
  UPDATE profiles
  SET tokens = tokens + reward_amount
  WHERE id = claiming_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for user %', claiming_user_id;
  END IF;

  -- Get new token balance
  SELECT tokens INTO new_token_balance
  FROM profiles
  WHERE id = claiming_user_id;

  RAISE NOTICE '[CLAIM_DAILY_REWARD] Tokens credited. New balance: %', new_token_balance;

  -- Return success
  RETURN json_build_object(
    'status', 'claimed',
    'rank', user_rank,
    'reward_tokens', reward_amount,
    'new_token_balance', new_token_balance,
    'day_key', yesterday_date,
    'message', 'Récompense réclamée avec succès'
  );
EXCEPTION
  WHEN unique_violation THEN
    -- Another process claimed it first
    RAISE NOTICE '[CLAIM_DAILY_REWARD] Unique violation - already claimed by another request';

    SELECT rank, reward_tokens INTO user_rank, reward_amount
    FROM daily_leaderboard_rewards_claims
    WHERE user_id = claiming_user_id AND day_key = yesterday_date;

    RETURN json_build_object(
      'status', 'already_claimed',
      'rank', user_rank,
      'reward_tokens', reward_amount,
      'day_key', yesterday_date,
      'message', 'Récompense déjà réclamée'
    );
  WHEN OTHERS THEN
    -- Log and return error
    RAISE WARNING '[CLAIM_DAILY_REWARD] Error: %', SQLERRM;
    RETURN json_build_object(
      'status', 'error',
      'message', 'Erreur lors de la réclamation: ' || SQLERRM
    );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION claim_daily_reward TO authenticated;

-- Add helpful comment
COMMENT ON FUNCTION claim_daily_reward IS
  'Idempotent function to claim yesterday''s daily leaderboard reward. Protected by unique constraint on (user_id, day_key).';