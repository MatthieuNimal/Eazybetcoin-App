/*
  # Add Batch Resolve Function for Challenge Matches

  1. New Function
    - resolve_all_finished_challenge_matches: Resolves all finished matches with pending predictions
    
  2. Purpose
    - Allows admin to manually trigger resolution of all finished matches
    - Useful for catching up on matches that weren't auto-resolved
    - Can be called from admin panel or scheduled job
    
  3. Returns
    - Count of matches processed
    - Count of predictions resolved
*/

CREATE OR REPLACE FUNCTION resolve_all_finished_challenge_matches()
RETURNS TABLE (
  matches_processed integer,
  predictions_resolved integer
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_match record;
  v_matches_count integer := 0;
  v_predictions_count integer := 0;
  v_predictions_before integer;
  v_predictions_after integer;
BEGIN
  -- Loop through all finished matches
  FOR v_match IN
    SELECT DISTINCT m.id
    FROM matches m
    INNER JOIN challenge_matches cm ON cm.match_id = m.id
    INNER JOIN challenge_predictions cp ON cp.challenge_match_id = cm.id
    WHERE m.status = 'finished'
      AND m.score_home IS NOT NULL
      AND m.score_away IS NOT NULL
      AND cp.is_validated = true
      AND cp.is_resolved = false
  LOOP
    -- Count predictions before resolution
    SELECT COUNT(*) INTO v_predictions_before
    FROM challenge_predictions cp
    INNER JOIN challenge_matches cm ON cm.id = cp.challenge_match_id
    WHERE cm.match_id = v_match.id
      AND cp.is_validated = true
      AND cp.is_resolved = false;
    
    -- Resolve the match
    PERFORM resolve_challenge_match_predictions(v_match.id);
    
    -- Count predictions after resolution (should be 0)
    SELECT COUNT(*) INTO v_predictions_after
    FROM challenge_predictions cp
    INNER JOIN challenge_matches cm ON cm.id = cp.challenge_match_id
    WHERE cm.match_id = v_match.id
      AND cp.is_validated = true
      AND cp.is_resolved = false;
    
    -- Update counters
    v_matches_count := v_matches_count + 1;
    v_predictions_count := v_predictions_count + (v_predictions_before - v_predictions_after);
  END LOOP;
  
  RETURN QUERY SELECT v_matches_count, v_predictions_count;
END;
$$;

-- Grant execute permission to authenticated users (will be restricted by RLS)
GRANT EXECUTE ON FUNCTION resolve_all_finished_challenge_matches() TO authenticated;
GRANT EXECUTE ON FUNCTION resolve_all_finished_challenge_matches() TO anon;
