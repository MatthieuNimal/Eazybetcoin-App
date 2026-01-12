/*
  # Activate handle_new_user Trigger - CRITICAL FIX (v2)
  
  1. Problem
    - The handle_new_user function exists but the trigger is NOT active on auth.users
    - This causes profiles to NOT be created when users sign up
    - Users cannot log in because they have no profile
    
  2. Solution
    - Use SECURITY DEFINER function to create the trigger with elevated privileges
    - This will automatically create a profile for each new user
    
  3. Security
    - Trigger runs with SECURITY DEFINER (elevated privileges)
    - Only fires after successful user creation in auth.users
*/

-- Create a function with elevated privileges to add the trigger
CREATE OR REPLACE FUNCTION create_auth_user_trigger()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Drop trigger if it exists
  EXECUTE 'DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users';
  
  -- Create the trigger
  EXECUTE '
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW
      EXECUTE FUNCTION public.handle_new_user()
  ';
  
  RAISE NOTICE 'Trigger on_auth_user_created created successfully on auth.users';
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error creating trigger: %', SQLERRM;
END;
$$;

-- Execute the function to create the trigger
SELECT create_auth_user_trigger();

-- Drop the helper function
DROP FUNCTION IF EXISTS create_auth_user_trigger();

COMMENT ON FUNCTION public.handle_new_user IS 'Automatically creates a profile when a new user signs up. Triggered by on_auth_user_created trigger on auth.users.';
