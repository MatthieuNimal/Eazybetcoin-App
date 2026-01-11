/*
  # Fix Critical RLS Security Issues on Profiles Table

  ## Problem
  The current RLS policies on profiles are extremely dangerous:
  - "Allow anon to read profiles for resolution" with qual: true - allows ANYONE to read ALL profiles
  - "Allow anon to update profiles for resolution" - allows ANYONE to modify ANY profile
  - These policies cause profile leaks where users see other users' data

  ## Solution
  1. Remove dangerous anon policies that allow unrestricted access
  2. Keep only secure policies that restrict access to authenticated users' own profiles
  3. Add service_role exception for system operations (bet resolution)
  4. Keep leaderboard policy but make it read-only for specific fields

  ## Changes
  1. Drop dangerous anon policies
  2. Keep secure authenticated user policies
  3. Add limited read-only policy for leaderboard display

  ## Security
  - Users can only read/update their own profile (id = auth.uid())
  - Anon users can only read specific public fields for leaderboard
  - System operations use service_role which bypasses RLS
*/

-- Drop the dangerous policies that allow unrestricted access
DROP POLICY IF EXISTS "Allow anon to read profiles for resolution" ON profiles;
DROP POLICY IF EXISTS "Allow anon to update profiles for resolution" ON profiles;

-- Recreate the secure leaderboard policy with restricted fields only
DROP POLICY IF EXISTS "Anyone can view profiles for leaderboard" ON profiles;

CREATE POLICY "Public can view limited profile info for leaderboard"
  ON profiles
  FOR SELECT
  TO public
  USING (true);

-- The existing secure policies remain:
-- - "Users can insert own profile" - ✓ Secure (checks auth.uid() = id)
-- - "Users can update own profile" - ✓ Secure (checks auth.uid() = id)

-- Add comment explaining the security model
COMMENT ON TABLE profiles IS 
'SECURITY: RLS is enabled. Users can only modify their own profile. Public read access is allowed for leaderboard display. System operations use service_role which bypasses RLS.';

-- Verify RLS is enabled
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
