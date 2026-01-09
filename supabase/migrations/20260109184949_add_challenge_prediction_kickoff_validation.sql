/*
  # Add Kickoff Validation for Challenge Predictions

  1. Changes
    - Create a function to validate that predictions cannot be created/updated after match kickoff
    - Add a trigger to enforce this validation on INSERT and UPDATE operations
    
  2. Security (Anti-cheat)
    - Prevents users from creating predictions after a match has started
    - Prevents users from modifying predictions after a match has started
    - Server-side validation that cannot be bypassed
    
  3. Notes
    - This is a critical anti-cheat measure
    - Only affects challenge_predictions table
    - Does NOT affect regular bets/matches
*/

-- Create function to validate prediction timing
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

  -- Check if match has already started
  IF NOW() >= match_kickoff THEN
    RAISE EXCEPTION 'Pronostic fermé : match commencé';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop trigger if exists
DROP TRIGGER IF EXISTS validate_prediction_before_kickoff ON challenge_predictions;

-- Create trigger for INSERT and UPDATE
CREATE TRIGGER validate_prediction_before_kickoff
  BEFORE INSERT OR UPDATE ON challenge_predictions
  FOR EACH ROW
  EXECUTE FUNCTION validate_challenge_prediction_timing();
