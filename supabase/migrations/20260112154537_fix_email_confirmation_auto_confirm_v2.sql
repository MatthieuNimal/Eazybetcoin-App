/*
  # Auto-confirm emails on signup
  
  1. Problem
    - Email confirmation is enabled in Supabase
    - Users can't access their account until they confirm email
    - This blocks the signup flow and referral rewards
    
  2. Solution
    - Create trigger to auto-confirm email on user creation
    - This bypasses the email confirmation requirement
    
  3. Important
    - This is for development/testing purposes
    - In production, you should use proper email confirmation
*/

-- Create function to auto-confirm email
CREATE OR REPLACE FUNCTION auto_confirm_user_email()
RETURNS TRIGGER AS $$
BEGIN
  -- Auto-confirm the email (confirmed_at is a generated column, don't touch it)
  NEW.email_confirmed_at := NOW();
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger to auto-confirm on user creation
DROP TRIGGER IF EXISTS trigger_auto_confirm_email ON auth.users;
CREATE TRIGGER trigger_auto_confirm_email
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION auto_confirm_user_email();

-- Also update existing unconfirmed users
UPDATE auth.users
SET email_confirmed_at = NOW()
WHERE email_confirmed_at IS NULL;

COMMENT ON FUNCTION auto_confirm_user_email IS 'Auto-confirms user email on signup to bypass email confirmation requirement. For development/testing only.';