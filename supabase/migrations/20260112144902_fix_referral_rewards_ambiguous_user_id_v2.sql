/*
  # Fix Referral Rewards Function - Ambiguous Column Name

  1. Problem
    - The function parameter `user_id` conflicts with `user_id` columns in tables
    - SQL error: "column reference 'user_id' is ambiguous"
    - This prevents rewards from being distributed

  2. Solution
    - Drop the old function
    - Recreate with parameter named `p_user_id` to avoid conflicts
    - Update all references in the function body
    - Function behavior remains exactly the same

  3. Impact
    - Fixes referral rewards not being distributed at first login
    - No changes to data or existing records
*/

-- Drop the existing function
DROP FUNCTION IF EXISTS process_referral_rewards_on_login(uuid);

-- Recreate the function with fixed parameter name
CREATE OR REPLACE FUNCTION process_referral_rewards_on_login(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_referrer_id uuid;
  v_already_claimed boolean;
  v_referrer_username text;
  v_referred_username text;
BEGIN
  -- Lock the row to prevent concurrent execution
  SELECT referrer_id, referral_reward_claimed
  INTO v_referrer_id, v_already_claimed
  FROM profiles
  WHERE id = p_user_id
  FOR UPDATE;

  -- Check if rewards already claimed or no referrer
  IF v_already_claimed OR v_referrer_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'No rewards to claim',
      'already_claimed', v_already_claimed,
      'has_referrer', v_referrer_id IS NOT NULL
    );
  END IF;

  -- Verify referrer exists
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = v_referrer_id) THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Referrer not found'
    );
  END IF;

  -- Get usernames for logging
  SELECT username INTO v_referred_username FROM profiles WHERE id = p_user_id;
  SELECT username INTO v_referrer_username FROM profiles WHERE id = v_referrer_id;

  -- Award 10 diamonds to the referred user (filleul)
  UPDATE profiles
  SET diamonds = diamonds + 10
  WHERE id = p_user_id;

  -- Award 10 diamonds to the referrer (parrain)
  UPDATE profiles
  SET diamonds = diamonds + 10
  WHERE id = v_referrer_id;

  -- Create friendship if not already exists
  INSERT INTO friendships (user_id, friend_id, status)
  VALUES (p_user_id, v_referrer_id, 'accepted')
  ON CONFLICT (user_id, friend_id) DO NOTHING;

  -- Create reciprocal friendship
  INSERT INTO friendships (user_id, friend_id, status)
  VALUES (v_referrer_id, p_user_id, 'accepted')
  ON CONFLICT (user_id, friend_id) DO NOTHING;

  -- Mark rewards as claimed
  UPDATE profiles
  SET referral_reward_claimed = true
  WHERE id = p_user_id;

  -- Return success
  RETURN jsonb_build_object(
    'success', true,
    'message', 'Referral rewards distributed',
    'referrer_id', v_referrer_id,
    'referrer_username', v_referrer_username,
    'referred_username', v_referred_username,
    'diamonds_awarded', 10
  );

EXCEPTION
  WHEN OTHERS THEN
    -- Log error and return failure
    RAISE WARNING 'Error processing referral rewards for user %: %', p_user_id, SQLERRM;
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Error processing rewards',
      'error', SQLERRM
    );
END;
$$;

-- Update comment
COMMENT ON FUNCTION process_referral_rewards_on_login IS 'Processes referral rewards on first login after email confirmation. Fixed ambiguous column name issue. Idempotent and transaction-safe. Awards 10 diamonds each to referrer and referred user, creates friendship, and marks rewards as claimed.';

-- Ensure permissions are correct
GRANT EXECUTE ON FUNCTION process_referral_rewards_on_login TO authenticated;
GRANT EXECUTE ON FUNCTION process_referral_rewards_on_login TO service_role;
GRANT EXECUTE ON FUNCTION process_referral_rewards_on_login TO anon;
