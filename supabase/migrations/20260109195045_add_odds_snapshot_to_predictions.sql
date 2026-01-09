/*
  # Add Odds Snapshot to Challenge Predictions

  1. Schema Changes
    - Add `odds_a_at_validation`, `odds_draw_at_validation`, `odds_b_at_validation` to challenge_predictions
    - These store the odds at the moment the prediction is validated (match starts)

  2. Trigger
    - Create trigger to automatically save odds when prediction is validated
    - Ensures points are calculated based on odds at validation time, not current odds

  3. Function Update
    - Update resolve function to use saved odds instead of current match odds

  4. Notes
    - Fixes issue where odds changes after prediction affect points calculation
    - Example: User predicts with odds 2.88, but odds become 2.90 later
    - Points should use 2.88 (odds at validation), not 2.90 (current odds)
*/

-- Add odds snapshot columns
ALTER TABLE challenge_predictions
  ADD COLUMN IF NOT EXISTS odds_a_at_validation numeric(5,2),
  ADD COLUMN IF NOT EXISTS odds_draw_at_validation numeric(5,2),
  ADD COLUMN IF NOT EXISTS odds_b_at_validation numeric(5,2);

-- Create function to save odds at validation
CREATE OR REPLACE FUNCTION save_odds_at_validation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_match_id uuid;
  v_match_odds record;
BEGIN
  -- Only proceed if prediction is being validated (false -> true)
  IF NEW.is_validated = true AND (OLD.is_validated IS NULL OR OLD.is_validated = false) THEN
    -- Get match_id from challenge_match
    SELECT match_id INTO v_match_id
    FROM challenge_matches
    WHERE id = NEW.challenge_match_id;

    IF v_match_id IS NOT NULL THEN
      -- Get current odds from match
      SELECT odds_a, odds_draw, odds_b INTO v_match_odds
      FROM matches
      WHERE id = v_match_id;

      -- Save odds snapshot
      NEW.odds_a_at_validation := v_match_odds.odds_a;
      NEW.odds_draw_at_validation := v_match_odds.odds_draw;
      NEW.odds_b_at_validation := v_match_odds.odds_b;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS trigger_save_odds_at_validation ON challenge_predictions;
CREATE TRIGGER trigger_save_odds_at_validation
  BEFORE UPDATE ON challenge_predictions
  FOR EACH ROW
  EXECUTE FUNCTION save_odds_at_validation();

-- Update resolve function to use saved odds
CREATE OR REPLACE FUNCTION resolve_challenge_match_predictions(p_match_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_match record;
  v_challenge_match record;
  v_prediction record;
  v_points numeric;
BEGIN
  -- Get match details
  SELECT * INTO v_match
  FROM matches
  WHERE id = p_match_id
    AND status = 'finished'
    AND score_home IS NOT NULL
    AND score_away IS NOT NULL;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Loop through all challenge matches using this match
  FOR v_challenge_match IN
    SELECT id, challenge_id
    FROM challenge_matches
    WHERE match_id = p_match_id
  LOOP
    -- Loop through all predictions for this challenge match
    FOR v_prediction IN
      SELECT 
        cp.id, 
        cp.grid_id, 
        cp.predicted_home_score, 
        cp.predicted_away_score,
        cp.odds_a_at_validation,
        cp.odds_draw_at_validation,
        cp.odds_b_at_validation
      FROM challenge_predictions cp
      WHERE cp.challenge_match_id = v_challenge_match.id
        AND cp.is_validated = true
        AND cp.is_resolved = false
    LOOP
      -- Calculate points using odds at validation time (or fallback to current odds)
      v_points := calculate_challenge_prediction_points(
        v_prediction.predicted_home_score,
        v_prediction.predicted_away_score,
        v_match.score_home,
        v_match.score_away,
        COALESCE(v_prediction.odds_a_at_validation, v_match.odds_a),
        COALESCE(v_prediction.odds_b_at_validation, v_match.odds_b),
        COALESCE(v_prediction.odds_draw_at_validation, v_match.odds_draw)
      );

      -- Update prediction
      UPDATE challenge_predictions
      SET
        points_earned = v_points,
        is_resolved = true,
        updated_at = now()
      WHERE id = v_prediction.id;

      -- Update grid total points (sum without rounding)
      UPDATE challenge_grids
      SET
        total_points = (
          SELECT COALESCE(ROUND(SUM(points_earned)::numeric, 2), 0)
          FROM challenge_predictions
          WHERE grid_id = v_prediction.grid_id
            AND is_resolved = true
        ),
        updated_at = now()
      WHERE id = v_prediction.grid_id;
    END LOOP;
  END LOOP;
END;
$$;