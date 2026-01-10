/*
  # Fix Challenge Leaderboard Function - Numeric Type

  ## Overview
  Fixes the get_challenge_leaderboard function to use numeric type for total_points
  instead of integer, matching the actual column type in challenge_grids.

  ## Changes
  - Update function signature to return numeric for total_points
  - This matches the column type changed in previous migration to avoid rounding

  ## Impact
  - Fixes leaderboard display issue where users couldn't see rankings
  - No data changes, only function signature update
*/

-- Drop and recreate the function with correct numeric type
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
    COALESCE(COUNT(cp.id), 0) as predictions_count
  FROM challenge_entries ce
  INNER JOIN profiles p ON p.id = ce.user_id
  LEFT JOIN challenge_grids cg ON cg.user_id = ce.user_id AND cg.challenge_id = ce.challenge_id
  LEFT JOIN challenge_predictions cp ON cp.grid_id = cg.id
  WHERE ce.challenge_id = p_challenge_id
  GROUP BY ce.id, ce.user_id, ce.entered_at, cg.total_points, p.username, p.avatar_url
  ORDER BY COALESCE(cg.total_points, 0) DESC, ce.entered_at ASC;
END;
$$;