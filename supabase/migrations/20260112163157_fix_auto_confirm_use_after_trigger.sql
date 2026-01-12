/*
  # Fix Auto-Confirm Email - Use AFTER INSERT Trigger
  
  1. Problem
    - BEFORE INSERT trigger may not work properly with Supabase Auth
    - Email confirmation is still blocking users from logging in
    
  2. Solution
    - Replace BEFORE INSERT trigger with AFTER INSERT trigger
    - Update the user record immediately after creation
    - Remove email confirmation check from login flow
    
  3. Impact
    - Users can sign up and login immediately without email confirmation
    - Email confirmation is automatically set for all new users
*/

-- Drop old trigger
DROP TRIGGER IF EXISTS trigger_auto_confirm_email ON auth.users;

-- Create new function that updates after insert
CREATE OR REPLACE FUNCTION auto_confirm_user_email_after()
RETURNS TRIGGER AS $$
BEGIN
  -- Update the email_confirmed_at if it's null
  IF NEW.email_confirmed_at IS NULL THEN
    UPDATE auth.users
    SET email_confirmed_at = NOW()
    WHERE id = NEW.id;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create AFTER INSERT trigger
CREATE TRIGGER trigger_auto_confirm_email
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION auto_confirm_user_email_after();

COMMENT ON FUNCTION auto_confirm_user_email_after IS 'Auto-confirms user email after signup using AFTER INSERT trigger. For development/testing only.';