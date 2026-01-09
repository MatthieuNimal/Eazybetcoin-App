/*
  # Fix Challenge Leaderboard Type Mismatch

  1. Changes
    - Update get_challenge_leaderboard function to return numeric instead of integer for total_points
    - This fixes the error: "Returned type numeric does not match expected type integer"
  
  2. Notes
    - The challenge_grids.total_points column is numeric(10,2)
    - The function was incorrectly declaring it as integer
    - This caused the leaderboard to fail completely
*/

-- Drop and recreate the function with correct types
DROP FUNCTION IF EXISTS get_challenge_leaderboard(uuid);

CREATE OR REPLACE FUNCTION get_challenge_leaderboard(p_challenge_id uuid)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  username text,
  avatar_url text,
  total_points numeric,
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
