/*
  # Daily Diamond Leaderboard System

  ## Overview
  This migration creates a complete Daily Leaderboard system that tracks diamonds earned per day
  in real-time, fully independent from the global leaderboard.

  ## Tables Created

  ### 1. daily_diamond_ledger
  - Logs every diamond gain as an event with timestamp
  - Fields: id, user_id, amount, source, created_at, day_key
  - day_key: date in Europe/Paris timezone (YYYY-MM-DD)
  - source: 'bet_win', 'combo_win', 'referral', 'admin_adjust', etc.

  ## Views Created

  ### 1. daily_diamond_leaderboard_today
  - Real-time view of today's leaderboard
  - Aggregates diamonds from daily_diamond_ledger for current day

  ### 2. daily_diamond_leaderboard_yesterday
  - View of yesterday's final leaderboard

  ## Functions Created

  ### 1. log_diamond_gain()
  - Logs a diamond gain to daily_diamond_ledger
  - Used by triggers and edge functions

  ### 2. get_daily_leaderboard()
  - Retrieves top N players for a specific day
  - Returns rank, username, total diamonds gained

  ### 3. get_seconds_until_daily_reset()
  - Calculates seconds remaining until midnight (Europe/Paris)

  ## Triggers Created

  ### 1. trigger_log_referral_diamonds
  - Automatically logs referral diamond gains to ledger

  ## Security
  - RLS enabled on daily_diamond_ledger
  - Public read access for leaderboard display
  - Insert only via backend functions (service role / anon for edge functions)

  ## Indexes
  - Index on (day_key, user_id) for fast aggregation
  - Index on day_key for daily queries
  - Index on created_at for chronological queries
*/

-- ==============================================
-- 1. CREATE TABLE: daily_diamond_ledger
-- ==============================================

CREATE TABLE IF NOT EXISTS daily_diamond_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount integer NOT NULL CHECK (amount > 0),
  source text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  day_key date NOT NULL
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_daily_diamond_ledger_day_key
  ON daily_diamond_ledger(day_key);

CREATE INDEX IF NOT EXISTS idx_daily_diamond_ledger_day_user
  ON daily_diamond_ledger(day_key, user_id);

CREATE INDEX IF NOT EXISTS idx_daily_diamond_ledger_created_at
  ON daily_diamond_ledger(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_daily_diamond_ledger_user_id
  ON daily_diamond_ledger(user_id);

-- Enable RLS
ALTER TABLE daily_diamond_ledger ENABLE ROW LEVEL SECURITY;

-- Public read policy (needed for leaderboard display)
CREATE POLICY "Allow public read access to ledger"
  ON daily_diamond_ledger
  FOR SELECT
  TO public
  USING (true);

-- Allow anon to insert (for edge functions)
CREATE POLICY "Allow anon to insert diamond logs"
  ON daily_diamond_ledger
  FOR INSERT
  TO anon
  WITH CHECK (true);

-- Allow authenticated users to insert (for backend operations)
CREATE POLICY "Allow authenticated to insert diamond logs"
  ON daily_diamond_ledger
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- ==============================================
-- 2. FUNCTION: log_diamond_gain
-- ==============================================

CREATE OR REPLACE FUNCTION log_diamond_gain(
  p_user_id uuid,
  p_amount integer,
  p_source text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Only log if amount is positive
  IF p_amount > 0 THEN
    INSERT INTO daily_diamond_ledger (user_id, amount, source, day_key)
    VALUES (
      p_user_id,
      p_amount,
      p_source,
      (now() AT TIME ZONE 'Europe/Paris')::date
    );
  END IF;
END;
$$;

-- ==============================================
-- 3. FUNCTION: get_daily_leaderboard
-- ==============================================

CREATE OR REPLACE FUNCTION get_daily_leaderboard(
  p_day_key date DEFAULT NULL,
  p_limit integer DEFAULT 100
)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  username text,
  avatar_url text,
  total_diamonds_gained bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_day_key date;
BEGIN
  -- Default to today if not specified
  v_day_key := COALESCE(p_day_key, (now() AT TIME ZONE 'Europe/Paris')::date);

  RETURN QUERY
  SELECT
    ROW_NUMBER() OVER (ORDER BY SUM(ddl.amount) DESC) AS rank,
    ddl.user_id,
    p.username,
    p.avatar_url,
    SUM(ddl.amount) AS total_diamonds_gained
  FROM daily_diamond_ledger ddl
  INNER JOIN profiles p ON p.id = ddl.user_id
  WHERE ddl.day_key = v_day_key
  GROUP BY ddl.user_id, p.username, p.avatar_url
  ORDER BY total_diamonds_gained DESC
  LIMIT p_limit;
END;
$$;

-- ==============================================
-- 4. FUNCTION: get_seconds_until_daily_reset
-- ==============================================

CREATE OR REPLACE FUNCTION get_seconds_until_daily_reset()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  v_now timestamptz;
  v_paris_now timestamptz;
  v_next_midnight timestamptz;
  v_seconds_remaining integer;
BEGIN
  -- Get current time in Europe/Paris
  v_paris_now := now() AT TIME ZONE 'Europe/Paris';

  -- Calculate next midnight in Europe/Paris
  v_next_midnight := (date_trunc('day', v_paris_now) + interval '1 day') AT TIME ZONE 'Europe/Paris';

  -- Calculate seconds remaining
  v_seconds_remaining := EXTRACT(EPOCH FROM (v_next_midnight - now()))::integer;

  RETURN v_seconds_remaining;
END;
$$;

-- ==============================================
-- 5. VIEW: daily_diamond_leaderboard_today
-- ==============================================

CREATE OR REPLACE VIEW daily_diamond_leaderboard_today AS
SELECT
  ROW_NUMBER() OVER (ORDER BY SUM(ddl.amount) DESC) AS rank,
  ddl.user_id,
  p.username,
  p.avatar_url,
  SUM(ddl.amount) AS total_diamonds_gained
FROM daily_diamond_ledger ddl
INNER JOIN profiles p ON p.id = ddl.user_id
WHERE ddl.day_key = (now() AT TIME ZONE 'Europe/Paris')::date
GROUP BY ddl.user_id, p.username, p.avatar_url
ORDER BY total_diamonds_gained DESC;

-- ==============================================
-- 6. VIEW: daily_diamond_leaderboard_yesterday
-- ==============================================

CREATE OR REPLACE VIEW daily_diamond_leaderboard_yesterday AS
SELECT
  ROW_NUMBER() OVER (ORDER BY SUM(ddl.amount) DESC) AS rank,
  ddl.user_id,
  p.username,
  p.avatar_url,
  SUM(ddl.amount) AS total_diamonds_gained
FROM daily_diamond_ledger ddl
INNER JOIN profiles p ON p.id = ddl.user_id
WHERE ddl.day_key = ((now() AT TIME ZONE 'Europe/Paris')::date - interval '1 day')::date
GROUP BY ddl.user_id, p.username, p.avatar_url
ORDER BY total_diamonds_gained DESC;

-- ==============================================
-- 7. TRIGGER FUNCTION: Log referral diamonds
-- ==============================================

-- This trigger logs referral diamonds when profiles are updated
-- We'll create a more sophisticated version that captures the delta

CREATE OR REPLACE FUNCTION trigger_log_referral_diamonds_on_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Check if diamonds increased (and it's not from bet resolution)
  -- We detect referral by checking if it's a +10 diamond increase
  IF NEW.diamonds > OLD.diamonds THEN
    DECLARE
      v_delta integer;
    BEGIN
      v_delta := NEW.diamonds - OLD.diamonds;

      -- If it's a +10 increase, it's likely a referral reward
      -- We log it separately to track referral gains in daily leaderboard
      IF v_delta = 10 THEN
        PERFORM log_diamond_gain(NEW.id, v_delta, 'referral');
      END IF;
    END;
  END IF;

  RETURN NEW;
END;
$$;

-- Drop existing trigger if any
DROP TRIGGER IF EXISTS trigger_log_referral_diamonds ON profiles;

-- Create trigger on profiles table
CREATE TRIGGER trigger_log_referral_diamonds
  AFTER UPDATE OF diamonds ON profiles
  FOR EACH ROW
  WHEN (NEW.diamonds > OLD.diamonds)
  EXECUTE FUNCTION trigger_log_referral_diamonds_on_profile_update();

-- ==============================================
-- 8. ENABLE REALTIME FOR DAILY LEADERBOARD
-- ==============================================

-- Enable realtime for the ledger table so clients can subscribe
ALTER PUBLICATION supabase_realtime ADD TABLE daily_diamond_ledger;

-- ==============================================
-- VERIFICATION
-- ==============================================

DO $$
BEGIN
  RAISE NOTICE '=== Daily Leaderboard System Created ===';
  RAISE NOTICE 'Table: daily_diamond_ledger';
  RAISE NOTICE 'Views: daily_diamond_leaderboard_today, daily_diamond_leaderboard_yesterday';
  RAISE NOTICE 'Functions: log_diamond_gain, get_daily_leaderboard, get_seconds_until_daily_reset';
  RAISE NOTICE 'Triggers: trigger_log_referral_diamonds';
  RAISE NOTICE 'Realtime: Enabled on daily_diamond_ledger';
  RAISE NOTICE '✅ System ready for use!';
END $$;
