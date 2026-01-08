/*
  # Create Challenge Points Calculation System

  1. New Functions
    - calculate_challenge_prediction_points: Calculate points for a single prediction
    - resolve_challenge_match_predictions: Resolve all predictions for a finished match
  
  2. Points Rules (Challenge mode only)
    - Wrong prediction: 0 points
    - Correct result (right winner/draw, wrong score): 100 × odds (rounded)
    - Exact score: (100 × odds) + 150 bonus
  
  3. Notes
    - Automatically updates challenge_predictions.points_earned
    - Automatically updates challenge_grids.total_points
    - Only affects Challenge mode, isolated from main game
*/

-- Function to calculate points for a challenge prediction
CREATE OR REPLACE FUNCTION calculate_challenge_prediction_points(
  p_predicted_home integer,
  p_predicted_away integer,
  p_actual_home integer,
  p_actual_away integer,
  p_odds_a numeric,
  p_odds_b numeric,
  p_odds_draw numeric
)
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  v_points integer := 0;
  v_predicted_result text;
  v_actual_result text;
  v_relevant_odds numeric;
  v_is_exact_score boolean := false;
BEGIN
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
  
  -- Calculate points
  IF v_is_exact_score THEN
    -- Exact score: (100 × odds) + 150 bonus
    v_points := ROUND(100 * v_relevant_odds) + 150;
  ELSIF v_predicted_result = v_actual_result THEN
    -- Correct result but wrong score: 100 × odds
    v_points := ROUND(100 * v_relevant_odds);
  ELSE
    -- Wrong prediction: 0 points
    v_points := 0;
  END IF;
  
  RETURN v_points;
END;
$$;

-- Function to resolve all predictions for a finished match
CREATE OR REPLACE FUNCTION resolve_challenge_match_predictions(p_match_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_match record;
  v_challenge_match record;
  v_prediction record;
  v_points integer;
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
      -- Calculate points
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
      
      -- Update grid total points
      UPDATE challenge_grids
      SET 
        total_points = (
          SELECT COALESCE(SUM(points_earned), 0)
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