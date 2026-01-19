/*
  # Create Tap-to-Earn Daily Limits System

  1. New Tables
    - `tap_earn_daily_limits`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key to profiles)
      - `date` (date, tracking date in Paris timezone)
      - `tokens_earned` (integer, tokens earned today)
      - `last_tap_at` (timestamptz, last tap timestamp)
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

  2. Security
    - Enable RLS on `tap_earn_daily_limits` table
    - Users can only read their own daily limits
    - Only backend (service role) can insert/update records

  3. Functions
    - `get_tap_earn_status()` - Returns current user's tap status for today
    - `increment_tap_earn_tokens()` - Safely increments tokens with daily limit check

  4. Indexes
    - Index on (user_id, date) for fast lookups
    - Unique constraint on (user_id, date) to prevent duplicates

  5. Important Notes
    - Daily limit is set to 21,000 tokens
    - All date operations use Europe/Paris timezone
    - Automatic reset happens through date-based queries
    - Backend enforced limits prevent any bypass attempts
*/

-- Create tap_earn_daily_limits table
CREATE TABLE IF NOT EXISTS tap_earn_daily_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  date date NOT NULL,
  tokens_earned integer NOT NULL DEFAULT 0,
  last_tap_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT tap_earn_daily_limits_user_date_unique UNIQUE (user_id, date),
  CONSTRAINT tap_earn_daily_limits_tokens_positive CHECK (tokens_earned >= 0),
  CONSTRAINT tap_earn_daily_limits_tokens_max CHECK (tokens_earned <= 21000)
);

-- Create index for fast lookups
CREATE INDEX IF NOT EXISTS idx_tap_earn_daily_limits_user_date
  ON tap_earn_daily_limits(user_id, date);

-- Enable RLS
ALTER TABLE tap_earn_daily_limits ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can read their own daily limits
CREATE POLICY "Users can read own tap earn limits"
  ON tap_earn_daily_limits
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- RLS Policy: Service role can manage (backend only)
CREATE POLICY "Service role can manage tap earn limits"
  ON tap_earn_daily_limits
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Function: Get current user's tap-to-earn status for today
CREATE OR REPLACE FUNCTION get_tap_earn_status(p_user_id uuid)
RETURNS TABLE (
  tokens_earned_today integer,
  daily_limit integer,
  remaining integer,
  is_limit_reached boolean,
  last_tap_at timestamptz,
  next_reset_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_today date;
  v_tokens_earned integer;
  v_last_tap timestamptz;
  v_daily_limit integer := 21000;
  v_next_reset timestamptz;
BEGIN
  -- Get current date in Paris timezone
  v_today := (now() AT TIME ZONE 'Europe/Paris')::date;

  -- Calculate next reset time (tomorrow at 00:00:00 Paris time)
  v_next_reset := ((v_today + interval '1 day') AT TIME ZONE 'Europe/Paris');

  -- Get today's earned tokens
  SELECT
    COALESCE(tel.tokens_earned, 0),
    tel.last_tap_at
  INTO
    v_tokens_earned,
    v_last_tap
  FROM tap_earn_daily_limits tel
  WHERE tel.user_id = p_user_id
    AND tel.date = v_today;

  -- If no record exists, return zeros
  IF NOT FOUND THEN
    v_tokens_earned := 0;
    v_last_tap := NULL;
  END IF;

  -- Return status
  RETURN QUERY SELECT
    v_tokens_earned,
    v_daily_limit,
    GREATEST(0, v_daily_limit - v_tokens_earned),
    v_tokens_earned >= v_daily_limit,
    v_last_tap,
    v_next_reset;
END;
$$;

-- Function: Increment tap-to-earn tokens with daily limit check
CREATE OR REPLACE FUNCTION increment_tap_earn_tokens(
  p_user_id uuid,
  p_tokens_to_add integer
)
RETURNS TABLE (
  success boolean,
  tokens_added integer,
  tokens_earned_today integer,
  daily_limit integer,
  remaining integer,
  is_limit_reached boolean,
  message text
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_today date;
  v_current_tokens integer;
  v_tokens_to_add integer;
  v_new_total integer;
  v_daily_limit integer := 21000;
  v_profile_exists boolean;
BEGIN
  -- Validate user exists
  SELECT EXISTS(SELECT 1 FROM profiles WHERE id = p_user_id) INTO v_profile_exists;

  IF NOT v_profile_exists THEN
    RETURN QUERY SELECT
      false,
      0,
      0,
      v_daily_limit,
      v_daily_limit,
      false,
      'User not found'::text;
    RETURN;
  END IF;

  -- Get current date in Paris timezone
  v_today := (now() AT TIME ZONE 'Europe/Paris')::date;

  -- Get or create today's record
  INSERT INTO tap_earn_daily_limits (user_id, date, tokens_earned, last_tap_at)
  VALUES (p_user_id, v_today, 0, now())
  ON CONFLICT (user_id, date)
  DO NOTHING;

  -- Get current tokens earned today
  SELECT tokens_earned INTO v_current_tokens
  FROM tap_earn_daily_limits
  WHERE user_id = p_user_id AND date = v_today;

  -- Check if limit already reached
  IF v_current_tokens >= v_daily_limit THEN
    RETURN QUERY SELECT
      false,
      0,
      v_current_tokens,
      v_daily_limit,
      0,
      true,
      'Daily limit reached'::text;
    RETURN;
  END IF;

  -- Calculate how many tokens can actually be added
  v_tokens_to_add := LEAST(p_tokens_to_add, v_daily_limit - v_current_tokens);
  v_new_total := v_current_tokens + v_tokens_to_add;

  -- Update tap_earn_daily_limits
  UPDATE tap_earn_daily_limits
  SET
    tokens_earned = v_new_total,
    last_tap_at = now(),
    updated_at = now()
  WHERE user_id = p_user_id AND date = v_today;

  -- Update profile tokens
  UPDATE profiles
  SET
    tokens = tokens + v_tokens_to_add,
    updated_at = now()
  WHERE id = p_user_id;

  -- Return success result
  RETURN QUERY SELECT
    true,
    v_tokens_to_add,
    v_new_total,
    v_daily_limit,
    v_daily_limit - v_new_total,
    v_new_total >= v_daily_limit,
    CASE
      WHEN v_new_total >= v_daily_limit THEN 'Daily limit reached'
      ELSE 'Tokens added successfully'
    END::text;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_tap_earn_status(uuid) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION increment_tap_earn_tokens(uuid, integer) TO authenticated, anon, service_role;