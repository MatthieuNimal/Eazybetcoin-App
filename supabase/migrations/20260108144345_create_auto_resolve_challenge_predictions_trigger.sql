/*
  # Create Auto-Resolve Challenge Predictions Trigger

  1. New Trigger
    - trigger_resolve_challenge_predictions: Automatically resolve challenge predictions when a match finishes
  
  2. Behavior
    - Triggers when a match status changes to 'finished' and has final scores
    - Automatically calculates and updates points for all related challenge predictions
    - Updates challenge_grids total_points immediately
    - Leaderboard refreshes automatically with new points
  
  3. Notes
    - Only affects Challenge mode
    - Ensures instant point updates when match results are available
    - Completely isolated from main game economy
*/

-- Trigger function to auto-resolve challenge predictions
CREATE OR REPLACE FUNCTION trigger_resolve_challenge_predictions()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Only process if match is finished with valid scores
  IF NEW.status = 'finished' 
     AND NEW.score_home IS NOT NULL 
     AND NEW.score_away IS NOT NULL
     AND (OLD.status != 'finished' OR OLD.score_home IS NULL OR OLD.score_away IS NULL)
  THEN
    -- Resolve all challenge predictions for this match
    PERFORM resolve_challenge_match_predictions(NEW.id);
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger on matches table
DROP TRIGGER IF EXISTS auto_resolve_challenge_predictions ON matches;

CREATE TRIGGER auto_resolve_challenge_predictions
AFTER UPDATE ON matches
FOR EACH ROW
EXECUTE FUNCTION trigger_resolve_challenge_predictions();