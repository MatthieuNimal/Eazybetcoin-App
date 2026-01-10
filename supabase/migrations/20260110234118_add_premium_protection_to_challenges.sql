/*
  # Add Premium Protection to Challenges

  ## Overview
  Restricts challenge participation to Premium users only.
  Non-premium users cannot enter challenges or make predictions, even by forcing API calls.

  ## Changes
  1. Update challenge_entries INSERT policy to require premium status
  2. Update challenge_predictions INSERT/UPDATE policies to require premium status
  3. Update helper function to check if user has active premium

  ## Security
  - Premium status is checked based on is_premium flag AND premium_until date
  - Protection is at the database level (anti-cheat)
  - No bypass possible from frontend

  ## Impact
  - Only premium users can participate in challenges
  - If premium expires, user loses access immediately
*/

-- Drop existing function first
DROP FUNCTION IF EXISTS is_user_premium(uuid);

-- Create helper function to check if user has active premium
CREATE OR REPLACE FUNCTION is_user_premium(user_id_param uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
  user_is_premium boolean;
  user_premium_until timestamptz;
BEGIN
  SELECT is_premium, premium_until 
  INTO user_is_premium, user_premium_until
  FROM profiles
  WHERE id = user_id_param;
  
  -- Premium is active if:
  -- 1. is_premium is true AND premium_until is NULL (lifetime premium), OR
  -- 2. premium_until is in the future
  RETURN (user_is_premium = true AND user_premium_until IS NULL) 
      OR (user_premium_until IS NOT NULL AND user_premium_until > now());
END;
$$;

-- Drop and recreate the challenge_entries INSERT policy with premium check
DROP POLICY IF EXISTS "Users can enter challenges" ON challenge_entries;

CREATE POLICY "Premium users can enter challenges"
  ON challenge_entries
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id 
    AND is_user_premium(auth.uid())
  );

-- Drop and recreate the challenge_predictions INSERT policy with premium check
DROP POLICY IF EXISTS "Users can insert their own predictions" ON challenge_predictions;

CREATE POLICY "Premium users can insert predictions"
  ON challenge_predictions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM challenge_grids
      WHERE challenge_grids.id = challenge_predictions.grid_id
        AND challenge_grids.user_id = auth.uid()
        AND challenge_grids.is_validated = false
        AND is_user_premium(auth.uid())
    )
  );

-- Drop and recreate the challenge_predictions UPDATE policy with premium check
DROP POLICY IF EXISTS "Users can update their own unvalidated predictions" ON challenge_predictions;

CREATE POLICY "Premium users can update predictions"
  ON challenge_predictions
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM challenge_grids
      WHERE challenge_grids.id = challenge_predictions.grid_id
        AND challenge_grids.user_id = auth.uid()
        AND challenge_grids.is_validated = false
        AND is_user_premium(auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM challenge_grids
      WHERE challenge_grids.id = challenge_predictions.grid_id
        AND challenge_grids.user_id = auth.uid()
        AND challenge_grids.is_validated = false
        AND is_user_premium(auth.uid())
    )
  );

-- Update leaderboard function to only show premium users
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
    AND is_user_premium(ce.user_id)  -- Only show active premium users
  GROUP BY ce.id, ce.user_id, ce.entered_at, cg.total_points, p.username, p.avatar_url
  ORDER BY COALESCE(cg.total_points, 0) DESC, ce.entered_at ASC;
END;
$$;