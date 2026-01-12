/*
  # Fix Auth + Profiles System (NO RESET, SURGICAL FIX)

  ## Description
  Repairs authentication and profile system without touching existing user data.
  - Fixes missing profiles (backfill)
  - Ensures robust profile creation trigger
  - Validates RLS policies
  - NO data loss or account deletion

  ## Changes Made
  1. Backfill: Creates profiles for any auth.users without a profile
     - Default values: tokens=1000, diamonds=10, daily_bet_tickets=5
     - Preserves any existing profiles (idempotent)

  2. Trigger Enhancement: Makes handle_new_user more robust
     - Adds better error handling
     - Ensures profile creation never fails silently
     - Logs issues for debugging

  3. RLS Verification: Confirms policies allow proper access
     - Public can read for leaderboard
     - Users can create/update their own profile
     - Trigger has SECURITY DEFINER to bypass RLS during creation

  ## Security
  - All RLS policies remain intact
  - No modification to existing user balances
  - No deletion of any records
  - Idempotent: can be run multiple times safely
*/

-- ============================================================================
-- STEP 1: BACKFILL MISSING PROFILES (SAFE & IDEMPOTENT)
-- ============================================================================

-- Create profiles for users that don't have one yet
-- This is completely safe and won't touch existing profiles
INSERT INTO public.profiles (
  id, 
  username, 
  tokens, 
  diamonds, 
  daily_bet_tickets,
  referrer_id
)
SELECT 
  u.id,
  COALESCE(u.raw_user_meta_data->>'username', 'user_' || substring(u.id::text, 1, 8)),
  1000, -- Default tokens
  10,   -- Default diamonds
  5,    -- Default daily tickets
  -- Try to extract referrer_id from metadata if present
  CASE 
    WHEN u.raw_user_meta_data ? 'referrer_id' THEN
      (u.raw_user_meta_data->>'referrer_id')::uuid
    ELSE NULL
  END
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = u.id
)
ON CONFLICT (id) DO NOTHING; -- Idempotent: if profile exists, do nothing

-- ============================================================================
-- STEP 2: ENHANCE TRIGGER FOR ROBUSTNESS
-- ============================================================================

-- Drop and recreate the trigger function with better error handling
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
DECLARE
  v_username text;
  v_referrer_id uuid;
  v_profile_exists boolean;
BEGIN
  -- Check if profile already exists (safety check)
  SELECT EXISTS(
    SELECT 1 FROM public.profiles WHERE id = NEW.id
  ) INTO v_profile_exists;

  IF v_profile_exists THEN
    -- Profile already exists, no need to create
    RAISE LOG 'Profile already exists for user %', NEW.id;
    RETURN NEW;
  END IF;

  -- Extract username from metadata or generate default
  v_username := COALESCE(
    NEW.raw_user_meta_data->>'username', 
    'user_' || substring(NEW.id::text, 1, 8)
  );

  -- Extract referrer_id from metadata if present
  v_referrer_id := NULL;
  IF NEW.raw_user_meta_data ? 'referrer_id' THEN
    BEGIN
      v_referrer_id := (NEW.raw_user_meta_data->>'referrer_id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      -- If conversion fails, just log and continue with NULL
      RAISE LOG 'Failed to parse referrer_id for user %, continuing without it', NEW.id;
      v_referrer_id := NULL;
    END;
  END IF;

  -- Insert profile with all default values
  BEGIN
    INSERT INTO public.profiles (
      id, 
      username, 
      tokens, 
      diamonds, 
      daily_bet_tickets,
      referrer_id
    )
    VALUES (
      NEW.id, 
      v_username, 
      1000,  -- Default tokens
      10,    -- Default diamonds
      5,     -- Default daily bet tickets
      v_referrer_id
    );
    
    RAISE LOG 'Created profile for user % with username %', NEW.id, v_username;
  EXCEPTION WHEN OTHERS THEN
    -- Log the error but don't fail the user creation
    RAISE LOG 'CRITICAL: Failed to create profile for user %: %', NEW.id, SQLERRM;
    -- Re-raise to prevent user creation if profile creation fails
    RAISE;
  END;

  RETURN NEW;
END;
$$;

-- Ensure trigger is active (drop and recreate to be safe)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- STEP 3: VERIFY RLS POLICIES (NO CHANGES, JUST DOCUMENTATION)
-- ============================================================================

/*
  Current RLS policies on profiles:
  
  1. "Public can view limited profile info for leaderboard"
     - Command: SELECT
     - Roles: public
     - Condition: true (allows reading for leaderboard)
  
  2. "Users can insert own profile"
     - Command: INSERT
     - Roles: authenticated
     - Condition: auth.uid() = id
  
  3. "Users can update own profile"
     - Command: UPDATE
     - Roles: authenticated
     - Condition: auth.uid() = id
  
  These policies are correct and secure:
  - Public can read (needed for leaderboard)
  - Users can only modify their own profile
  - Trigger has SECURITY DEFINER to bypass RLS during creation
*/

-- ============================================================================
-- VERIFICATION QUERY (RUN MANUALLY TO CHECK)
-- ============================================================================

/*
  To verify all users now have profiles, run:
  
  SELECT COUNT(*) as missing_profiles
  FROM auth.users u
  WHERE NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = u.id
  );
  
  Expected result: 0 (no missing profiles)
*/
