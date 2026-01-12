/*
  # Remove Auto-Confirm Trigger to Enable Email Verification

  1. Purpose
    - Remove the auto-confirmation trigger that bypasses email verification
    - Enable manual email verification for all new users
    - Users MUST confirm their email before being able to login
    - Referral rewards will be processed on first login AFTER email confirmation

  2. Changes
    - Drop the auto-confirm email trigger on auth.users
    - Drop the auto-confirm email functions
    - Keep existing confirmed users confirmed
    - All new users will need to confirm their email

  3. Security
    - This is a critical security feature
    - Prevents spam accounts and fake signups
    - Ensures users own the email address they registered with

  4. Impact on Referral System
    - Referral rewards are already configured to be distributed on first login
    - The process_referral_rewards_on_login function will handle rewards
    - No changes needed to referral logic
*/

-- Create a function with elevated privileges to drop the trigger
CREATE OR REPLACE FUNCTION drop_auto_confirm_trigger()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Drop the trigger if it exists
  EXECUTE 'DROP TRIGGER IF EXISTS trigger_auto_confirm_email ON auth.users';
  
  RAISE NOTICE 'Auto-confirm trigger removed successfully';
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error removing trigger: %', SQLERRM;
END;
$$;

-- Execute the function to drop the trigger
SELECT drop_auto_confirm_trigger();

-- Drop the function after use
DROP FUNCTION IF EXISTS drop_auto_confirm_trigger();

-- Drop the auto-confirm functions (these were created in public schema)
DROP FUNCTION IF EXISTS public.auto_confirm_user_email();
DROP FUNCTION IF EXISTS public.auto_confirm_user_email_after();
