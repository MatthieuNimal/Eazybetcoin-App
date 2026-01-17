/*
  # Fix credit_tokens Function

  ## Problem
  - The credit_tokens function uses `WHERE user_id = target_user_id`
  - But the profiles table uses `id` as the primary key, not `user_id`
  - This causes token crediting to fail silently

  ## Solution
  - Update the function to use `WHERE id = target_user_id`
*/

-- Fix the credit_tokens function to use correct column name
CREATE OR REPLACE FUNCTION credit_tokens(
  target_user_id uuid,
  amount integer,
  reason text DEFAULT 'daily_reward'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Update user's token balance using correct column name
  UPDATE profiles
  SET tokens = tokens + amount
  WHERE id = target_user_id;

  -- Return success
  RETURN true;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Failed to credit tokens: %', SQLERRM;
    RETURN false;
END;
$$;
