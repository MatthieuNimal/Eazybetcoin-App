/*
  # Automatic Bet History Cleanup System

  ## Overview
  This migration creates an automatic cleanup system that removes old completed bets from the history.
  Users will only see bet results from the last 30 days in their "Résultats" tab.

  ## What This Does
  1. Creates a SQL function `cleanup_old_bets()` that:
     - Deletes completed bets (simple bets) older than 30 days
     - Deletes completed combo bets older than 30 days
     - Automatically removes associated selections via CASCADE
     - Only affects finished bets (where is_win IS NOT NULL)

  2. Schedules automatic daily cleanup at 03:00 Europe/Paris timezone via pg_cron

  ## What This DOES NOT Affect
  - Active/pending bets (is_win IS NULL) are NEVER deleted
  - User profiles remain unchanged
  - Leaderboard scores are NOT affected (already calculated)
  - Daily leaderboard data is preserved
  - Diamonds already credited remain in user accounts
  - Rewards and challenges are NOT affected

  ## Tables Modified
  - `bets` - Historical completed bets older than 30 days are deleted
  - `combo_bets` - Historical completed combo bets older than 30 days are deleted
  - `combo_bet_selections` - Automatically deleted via CASCADE when parent combo_bet is removed

  ## Performance
  - Adds indexes on (is_win, created_at) for efficient cleanup queries
  - Cleanup runs once daily during low-traffic hours (3 AM)
  - Function uses efficient bulk delete operations

  ## Security
  - Function runs with SECURITY DEFINER (admin privileges)
  - Only deletes old completed bets, never active ones
  - Preserves all user balance and statistics data
*/

-- Add indexes for efficient cleanup queries
CREATE INDEX IF NOT EXISTS idx_bets_cleanup
  ON bets(created_at)
  WHERE is_win IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_combo_bets_cleanup
  ON combo_bets(created_at)
  WHERE is_win IS NOT NULL;

-- Create the cleanup function
CREATE OR REPLACE FUNCTION cleanup_old_bets()
RETURNS TABLE(
  deleted_simple_bets bigint,
  deleted_combo_bets bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_deleted_simple bigint;
  v_deleted_combo bigint;
  v_cutoff_date timestamptz;
BEGIN
  -- Calculate cutoff date (30 days ago)
  v_cutoff_date := now() - interval '30 days';

  -- Delete old completed simple bets
  WITH deleted AS (
    DELETE FROM bets
    WHERE is_win IS NOT NULL  -- Only completed bets
      AND created_at < v_cutoff_date
    RETURNING id
  )
  SELECT count(*) INTO v_deleted_simple FROM deleted;

  -- Delete old completed combo bets
  -- Associated selections will be auto-deleted via CASCADE
  WITH deleted AS (
    DELETE FROM combo_bets
    WHERE is_win IS NOT NULL  -- Only completed combo bets
      AND created_at < v_cutoff_date
    RETURNING id
  )
  SELECT count(*) INTO v_deleted_combo FROM deleted;

  -- Log the cleanup results
  RAISE NOTICE 'Cleanup completed: % simple bets, % combo bets deleted',
    v_deleted_simple, v_deleted_combo;

  -- Return results
  deleted_simple_bets := v_deleted_simple;
  deleted_combo_bets := v_deleted_combo;

  RETURN NEXT;
END;
$$;

-- Grant execute permission to authenticated users (for manual testing if needed)
GRANT EXECUTE ON FUNCTION cleanup_old_bets() TO authenticated;

-- Enable pg_cron extension if not already enabled
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule daily cleanup at 03:00 Europe/Paris time
-- First, remove any existing cleanup job with the same name
SELECT cron.unschedule('daily-bet-cleanup') WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'daily-bet-cleanup'
);

-- Schedule the new job
-- Runs every day at 03:00 AM Europe/Paris timezone
SELECT cron.schedule(
  'daily-bet-cleanup',
  '0 3 * * *',  -- Cron expression: 3 AM daily
  $$SELECT cleanup_old_bets()$$
);

-- Add comment for documentation
COMMENT ON FUNCTION cleanup_old_bets() IS
'Automatically removes completed bets older than 30 days. Runs daily at 3 AM via pg_cron. Only affects historical data, never impacts active bets, user balances, or leaderboard scores.';