/*
  # Fix Challenge Points Calculation - Remove Rounding

  1. Schema Changes
    - Change `challenge_predictions.points_earned` from integer to numeric(10,2)
    - Change `challenge_grids.total_points` from integer to numeric(10,2)

  2. Function Updates
    - Update `calculate_challenge_prediction_points` to return numeric without rounding
    - Normalize odds to 2 decimal places before calculation
    - Calculate points exactly: (100 × odds) or (100 × odds) + 150

  3. Points Rules (NO ROUNDING)
    - Wrong prediction: 0 points
    - Correct result (right winner/draw, wrong score): 100 × odds (exact, no rounding)
    - Exact score: (100 × odds) + 150 (exact, no rounding)

  4. Notes
    - Odds are normalized to 2 decimals before calculation
    - Final result stored with 2 decimal precision
    - Example: odds 2.90 → correct result = 290.00, exact score = 440.00
*/

-- Change column types to numeric(10,2)
ALTER TABLE challenge_predictions
  ALTER COLUMN points_earned TYPE numeric(10,2);

ALTER TABLE challenge_grids
  ALTER COLUMN total_points TYPE numeric(10,2);

-- Recreate function with no rounding
DROP FUNCTION IF EXISTS calculate_challenge_prediction_points(integer, integer, integer, integer, numeric, numeric, numeric);

CREATE OR REPLACE FUNCTION calculate_challenge_prediction_points(
  p_predicted_home integer,
  p_predicted_away integer,
  p_actual_home integer,
  p_actual_away integer,
  p_odds_a numeric,
  p_odds_b numeric,
  p_odds_draw numeric
)
RETURNS numeric
LANGUAGE plpgsql
AS $$
DECLARE
  v_points numeric := 0;
  v_predicted_result text;
  v_actual_result text;
  v_relevant_odds numeric;
  v_is_exact_score boolean := false;
BEGIN
  -- Normalize odds to 2 decimal places
  p_odds_a := ROUND(p_odds_a::numeric, 2);
  p_odds_b := ROUND(p_odds_b::numeric, 2);
  p_odds_draw := ROUND(p_odds_draw::numeric, 2);

  -- Check if exact score match
  IF p_predicted_home = p_actual_home AND p_predicted_away = p_actual_away THEN
    v_is_exact_score := true;
  END IF;

  -- Determine predicted result (1, X, or 2)
  IF p_predicted_home > p_predicted_away THEN
    v_predicted_result := '1';
    v_relevant_odds := p_odds_a;
  ELSIF p_predicted_home < p_predicted_away THEN
    v_predicted_result := '2';
    v_relevant_odds := p_odds_b;
  ELSE
    v_predicted_result := 'X';
    v_relevant_odds := p_odds_draw;
  END IF;

  -- Determine actual result (1, X, or 2)
  IF p_actual_home > p_actual_away THEN
    v_actual_result := '1';
  ELSIF p_actual_home < p_actual_away THEN
    v_actual_result := '2';
  ELSE
    v_actual_result := 'X';
  END IF;

  -- Calculate points WITHOUT ROUNDING
  IF v_is_exact_score THEN
    -- Exact score: (100 × odds) + 150 bonus
    v_points := (100 * v_relevant_odds) + 150;
  ELSIF v_predicted_result = v_actual_result THEN
    -- Correct result but wrong score: 100 × odds
    v_points := 100 * v_relevant_odds;
  ELSE
    -- Wrong prediction: 0 points
    v_points := 0;
  END IF;

  -- Round to 2 decimal places for storage precision
  v_points := ROUND(v_points::numeric, 2);

  RETURN v_points;
END;
$$;

-- Update resolve function to handle numeric points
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
      SELECT cp.id, cp.grid_id, cp.predicted_home_score, cp.predicted_away_score
      FROM challenge_predictions cp
      WHERE cp.challenge_match_id = v_challenge_match.id
        AND cp.is_validated = true
        AND cp.is_resolved = false
    LOOP
      -- Calculate points (no rounding)
      v_points := calculate_challenge_prediction_points(
        v_prediction.predicted_home_score,
        v_prediction.predicted_away_score,
        v_match.score_home,
        v_match.score_away,
        v_match.odds_a,
        v_match.odds_b,
        v_match.odds_draw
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