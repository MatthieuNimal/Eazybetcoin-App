/*
  # Update Challenge Leaderboard Function

  1. Changes
    - Update get_challenge_leaderboard to only show users who have entered the challenge
    - Filter by challenge_entries table to ensure gating is enforced
  
  2. Notes
    - Users must explicitly enter a challenge to appear in the leaderboard
    - This enforces the entry gating system
*/

-- Drop and recreate the function with updated logic
DROP FUNCTION IF EXISTS get_challenge_leaderboard(uuid);

CREATE OR REPLACE FUNCTION get_challenge_leaderboard(p_challenge_id uuid)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  username text,
  avatar_url text,
  total_points integer,
  predictions_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ROW_NUMBER() OVER (ORDER BY cg.total_points DESC, cg.validated_at ASC) as rank,
    cg.user_id,
    p.username,
    p.avatar_url,
    cg.total_points,
    COUNT(cp.id) as predictions_count
  FROM challenge_grids cg
  INNER JOIN profiles p ON p.id = cg.user_id
  INNER JOIN challenge_entries ce ON ce.user_id = cg.user_id AND ce.challenge_id = cg.challenge_id
  LEFT JOIN challenge_predictions cp ON cp.grid_id = cg.id
  WHERE cg.challenge_id = p_challenge_id
    AND cg.is_validated = true
  GROUP BY cg.id, cg.user_id, cg.total_points, cg.validated_at, p.username, p.avatar_url
  ORDER BY cg.total_points DESC, cg.validated_at ASC;
END;
$$;