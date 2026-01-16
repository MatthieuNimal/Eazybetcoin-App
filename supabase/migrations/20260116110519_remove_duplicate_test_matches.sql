/*
  # Remove duplicate test matches and prevent future duplicates
  
  1. Changes
    - Removed duplicate test matches with external_api_id like 'test_%'
    - These were duplicates of real matches from TheOddsAPI
    - Add UNIQUE constraint on (team_a, team_b, match_date) to prevent same match at same time
  
  2. Duplicates removed
    - AS Monaco vs Lorient (2026-01-16 18:00:00)
    - Paris Saint Germain vs Lille (2026-01-16 20:00:00)
    - RC Lens vs Auxerre (2026-01-17 16:00:00)
  
  3. Prevention
    - UNIQUE constraint on external_api_id (already exists)
    - NEW: UNIQUE constraint on (team_a, team_b, match_date, competition) to block identical matches
    - This ensures no duplicate matches regardless of external_api_id
*/

-- Step 1: Remove any remaining test matches (already done via SQL but documented here)
DELETE FROM matches
WHERE external_api_id LIKE 'test_%';

-- Step 2: Add UNIQUE constraint on match key fields to prevent duplicates
-- This will prevent the same match (teams + date + competition) from being inserted twice
CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_unique_match 
ON matches(team_a, team_b, match_date, competition)
WHERE status != 'finished';

-- Note: We only apply this to non-finished matches to allow historical duplicates if needed
-- The constraint prevents duplicate upcoming/live matches which is the main concern
