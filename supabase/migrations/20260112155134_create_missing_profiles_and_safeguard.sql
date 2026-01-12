/*
  # Create Missing Profiles and Add Safeguard
  
  1. Problem
    - Some users exist in auth.users but don't have a profile in profiles table
    - This causes app crashes when they try to log in
    - The trigger handle_new_user may not have fired for some users
    
  2. Solution
    - Create profiles for all users without one
    - Add a function to safely create profiles on-demand
    
  3. Impact
    - Fixes crashes for users without profiles
    - Prevents future issues with missing profiles
*/

-- First, create profiles for all users that don't have one
INSERT INTO profiles (id, username, tokens, diamonds)
SELECT 
  u.id,
  COALESCE(
    u.raw_user_meta_data->>'username',
    'user_' || substring(u.id::text, 1, 8)
  ) as username,
  1000 as tokens,
  0 as diamonds
FROM auth.users u
LEFT JOIN profiles p ON u.id = p.id
WHERE p.id IS NULL
ON CONFLICT (id) DO NOTHING;

-- Create a function to ensure profile exists (can be called from login)
CREATE OR REPLACE FUNCTION ensure_user_profile_exists(p_user_id uuid, p_username text DEFAULT NULL)
RETURNS profiles
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_profile profiles;
  v_username text;
BEGIN
  -- Try to get existing profile
  SELECT * INTO v_profile FROM profiles WHERE id = p_user_id;
  
  -- If profile exists, return it
  IF FOUND THEN
    RETURN v_profile;
  END IF;
  
  -- Profile doesn't exist, create it
  v_username := COALESCE(
    p_username,
    'user_' || substring(p_user_id::text, 1, 8)
  );
  
  -- Insert the profile
  INSERT INTO profiles (id, username, tokens, diamonds)
  VALUES (p_user_id, v_username, 1000, 0)
  ON CONFLICT (id) DO UPDATE
  SET username = EXCLUDED.username
  RETURNING * INTO v_profile;
  
  RETURN v_profile;
END;
$$;

COMMENT ON FUNCTION ensure_user_profile_exists IS 'Ensures a profile exists for a user. Creates one with default values if missing. Safe to call multiple times.';

-- Grant permissions
GRANT EXECUTE ON FUNCTION ensure_user_profile_exists TO authenticated;
GRANT EXECUTE ON FUNCTION ensure_user_profile_exists TO service_role;
GRANT EXECUTE ON FUNCTION ensure_user_profile_exists TO anon;