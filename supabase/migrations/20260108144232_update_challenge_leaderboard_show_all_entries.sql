/*
  # Update Challenge Leaderboard to Show All Entries

  1. Changes
    - Modify get_challenge_leaderboard to show all users who entered the challenge
    - Display users even with 0 points and 0 predictions
    - Remove the requirement for validated grid
  
  2. Notes
    - Users appear immediately in leaderboard after entering
    - Sorted by total_points DESC, then by entry date ASC
*/

-- Drop and recreate the function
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
    ROW_NUMBER() OVER (ORDER BY COALESCE(cg.total_points, 0) DESC, ce.entered_at ASC) as rank,
    ce.user_id,
    p.username,
    p.avatar_url,
    COALESCE(cg.total_points, 0) as total_points,
    COALESCE(COUNT(cp.id) FILTER (WHERE cp.is_validated = true), 0) as predictions_count
  FROM challenge_entries ce
  INNER JOIN profiles p ON p.id = ce.user_id
  LEFT JOIN challenge_grids cg ON cg.user_id = ce.user_id AND cg.challenge_id = ce.challenge_id
  LEFT JOIN challenge_predictions cp ON cp.grid_id = cg.id AND cp.is_validated = true
  WHERE ce.challenge_id = p_challenge_id
  GROUP BY ce.user_id, ce.entered_at, p.username, p.avatar_url, cg.total_points
  ORDER BY COALESCE(cg.total_points, 0) DESC, ce.entered_at ASC;
END;
$$;