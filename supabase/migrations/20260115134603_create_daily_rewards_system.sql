/*
  # Create Daily Rewards System

  1. New Tables
    - `daily_leaderboard_rewards_claims`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key to auth.users)
      - `day_key` (date, the day being rewarded - yesterday)
      - `rank` (integer, user's rank on that day)
      - `reward_tokens` (integer, tokens awarded)
      - `claimed_at` (timestamptz, when claimed)

  2. Functions
    - `credit_tokens(user_id, amount, reason)` - Safely credit tokens with transaction
    - `claim_daily_reward(claiming_user_id)` - Process daily reward claim

  3. Security
    - Enable RLS on `daily_leaderboard_rewards_claims`
    - Users can read their own claims
    - Insert only via secure functions
    - Unique constraint prevents double claims

  4. Reward Tiers (based on yesterday's daily leaderboard)
    - Rank #1: +2000 tokens
    - Rank #2-3: +1200 tokens
    - Rank #4-10: +600 tokens
    - Rank #11-50: +250 tokens
    - Rank #51-100: +100 tokens
    - Outside top 100: 0 tokens
*/

-- Create the claims table
CREATE TABLE IF NOT EXISTS daily_leaderboard_rewards_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day_key date NOT NULL,
  rank integer NOT NULL,
  reward_tokens integer NOT NULL DEFAULT 0,
  claimed_at timestamptz NOT NULL DEFAULT now()
);

-- Create unique constraint to prevent double claims
CREATE UNIQUE INDEX IF NOT EXISTS daily_leaderboard_rewards_claims_user_day_unique
  ON daily_leaderboard_rewards_claims(user_id, day_key);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS daily_leaderboard_rewards_claims_day_key_idx
  ON daily_leaderboard_rewards_claims(day_key);

CREATE INDEX IF NOT EXISTS daily_leaderboard_rewards_claims_user_id_day_key_idx
  ON daily_leaderboard_rewards_claims(user_id, day_key);

-- Enable RLS
ALTER TABLE daily_leaderboard_rewards_claims ENABLE ROW LEVEL SECURITY;

-- Users can read their own claims
CREATE POLICY "Users can view own reward claims"
  ON daily_leaderboard_rewards_claims
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Create function to safely credit tokens
CREATE OR REPLACE FUNCTION credit_tokens(
  target_user_id uuid,
  amount integer,
  reason text DEFAULT 'daily_reward'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Update user's token balance
  UPDATE profiles
  SET tokens = tokens + amount
  WHERE user_id = target_user_id;

  -- Return success
  RETURN true;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Failed to credit tokens: %', SQLERRM;
    RETURN false;
END;
$$;

-- Create function to claim daily reward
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

  -- Get user's rank and diamonds from yesterday's leaderboard
  SELECT
    position,
    diamonds_won
  INTO user_rank, user_diamonds
  FROM (
    SELECT
      user_id,
      ROW_NUMBER() OVER (ORDER BY SUM(diamonds_won) DESC) as position,
      SUM(diamonds_won) as diamonds_won
    FROM daily_leaderboard_entries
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

    -- Credit the tokens
    IF NOT credit_tokens(claiming_user_id, reward_amount, 'daily_reward') THEN
      RAISE EXCEPTION 'Failed to credit tokens';
    END IF;

    -- Get new token balance
    SELECT tokens INTO new_token_balance
    FROM profiles
    WHERE user_id = claiming_user_id;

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

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION credit_tokens TO authenticated;
GRANT EXECUTE ON FUNCTION claim_daily_reward TO authenticated;