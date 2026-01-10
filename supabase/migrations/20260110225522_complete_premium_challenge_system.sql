/*
  # Complete Premium Challenge System

  ## Overview
  Comprehensive premium system for challenges with multi-layer protection

  ## Changes Made
  1. **Premium Status Fields**
     - Add `premium_until` timestamptz column to profiles
     - Supports both permanent (is_premium) and time-based premium status

  2. **Premium Validation Function**
     - `is_user_premium(uuid)` - Checks if user has premium access
     - Returns true if is_premium = true OR premium_until > now()

  3. **Backend Protection (Anti-Cheat)**
     - Replace trigger to use new premium validation function
     - Prevents any attempt to bypass premium requirement
     - Clear error message for non-premium users

  4. **Force Premium Users**
     - Mat22 and Neyney33 set to permanent premium
     - Both is_premium = true AND premium_until set far in future

  5. **Leaderboard Auto-Update**
     - Update leaderboard function to show users with 0 points
     - Ensures users appear immediately upon entering challenge

  ## Security
  - Multi-layered premium validation
  - Database-level enforcement prevents API manipulation
  - RLS policies remain unchanged (already protected)
*/

-- 1. Add premium_until column to profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'premium_until'
  ) THEN
    ALTER TABLE profiles ADD COLUMN premium_until timestamptz DEFAULT NULL;
  END IF;
END $$;

-- Create index for efficient premium_until queries
CREATE INDEX IF NOT EXISTS idx_profiles_premium_until ON profiles(premium_until) WHERE premium_until IS NOT NULL;

-- 2. Create function to check if user is premium
CREATE OR REPLACE FUNCTION public.is_user_premium(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT COALESCE(p.is_premium, false) = true
     OR (p.premium_until IS NOT NULL AND p.premium_until > now())
  FROM public.profiles p
  WHERE p.id = uid;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.is_user_premium(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_user_premium(uuid) TO anon;

-- 3. Replace premium validation trigger to use new function
CREATE OR REPLACE FUNCTION check_premium_before_challenge_entry()
RETURNS TRIGGER AS $$
BEGIN
  -- Check if user is premium using the new function
  IF NOT public.is_user_premium(NEW.user_id) THEN
    RAISE EXCEPTION 'Premium requis : Seuls les utilisateurs Premium peuvent participer aux challenges. Passez Premium pour débloquer cette fonctionnalité exclusive !';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Recreate trigger (drop first to ensure clean state)
DROP TRIGGER IF EXISTS trigger_check_premium_challenge_entry ON challenge_entries;
CREATE TRIGGER trigger_check_premium_challenge_entry
  BEFORE INSERT ON challenge_entries
  FOR EACH ROW
  EXECUTE FUNCTION check_premium_before_challenge_entry();

-- 4. Force Mat22 and Neyney33 to be premium (permanent)
UPDATE profiles
SET
  is_premium = true,
  premium_until = now() + interval '100 years'
WHERE username IN ('Mat22', 'Neyney33');

-- 5. Update leaderboard function to show all entries including 0 points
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

-- Comment explaining the security model
COMMENT ON FUNCTION public.is_user_premium(uuid) IS
'Checks if a user has premium access. Returns true if is_premium = true OR premium_until > now(). Used for challenge entry validation.';

COMMENT ON FUNCTION check_premium_before_challenge_entry IS
'Trigger function that validates premium status before allowing challenge entry. Prevents non-premium users from bypassing frontend restrictions.';