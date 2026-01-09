/*
  # Fix Challenge Prediction Validation to Allow Resolution

  1. Problem
    - The validation trigger blocks ALL updates after kickoff
    - This prevents automatic point calculation when matches finish
    - Users' points are not credited even when they win

  2. Solution
    - Modify trigger to block only prediction changes (predicted_home_score, predicted_away_score)
    - Allow resolution updates (points_earned, is_resolved) even after kickoff
    - Keep anti-cheat protection while enabling automatic point system

  3. Security
    - Still prevents users from creating predictions after kickoff
    - Still prevents users from modifying their predictions after kickoff
    - Allows system to resolve predictions and credit points automatically
*/

-- Drop existing trigger
DROP TRIGGER IF EXISTS validate_prediction_before_kickoff ON challenge_predictions;

-- Create improved validation function
CREATE OR REPLACE FUNCTION validate_challenge_prediction_timing()
RETURNS TRIGGER AS $$
DECLARE
  match_kickoff TIMESTAMPTZ;
BEGIN
  -- Get the match kickoff time
  SELECT m.match_date INTO match_kickoff
  FROM challenge_matches cm
  JOIN matches m ON m.id = cm.match_id
  WHERE cm.id = NEW.challenge_match_id;

  -- For INSERT operations: block if match has started
  IF TG_OP = 'INSERT' THEN
    IF NOW() >= match_kickoff THEN
      RAISE EXCEPTION 'Pronostic fermé : match commencé';
    END IF;
  END IF;

  -- For UPDATE operations: only block if user is changing predictions
  IF TG_OP = 'UPDATE' THEN
    -- Check if prediction scores are being changed
    IF (OLD.predicted_home_score IS DISTINCT FROM NEW.predicted_home_score OR
        OLD.predicted_away_score IS DISTINCT FROM NEW.predicted_away_score) THEN
      -- Block prediction changes after kickoff
      IF NOW() >= match_kickoff THEN
        RAISE EXCEPTION 'Pronostic fermé : match commencé';
      END IF;
    END IF;
    
    -- Allow updates to resolution fields (points_earned, is_resolved, updated_at)
    -- These are system updates for automatic point calculation
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Recreate trigger
CREATE TRIGGER validate_prediction_before_kickoff
  BEFORE INSERT OR UPDATE ON challenge_predictions
  FOR EACH ROW
  EXECUTE FUNCTION validate_challenge_prediction_timing();
