/*
  # Process Referral Rewards on First Login

  1. Purpose
    - Distributes referral rewards ONLY on the first successful login after email confirmation
    - NOT at registration or account creation
    - Ensures idempotent behavior to prevent duplicate rewards

  2. Function: process_referral_rewards_on_login
    - Checks if user has a referrer AND rewards not yet claimed
    - Awards 10 diamonds to both referrer and referred user
    - Creates friendship between referrer and referred user
    - Marks referral_reward_claimed = true to prevent re-processing
    - Returns success status and message

  3. Security
    - Uses row-level locking (FOR UPDATE) to prevent race conditions
    - Transaction-safe: all-or-nothing approach
    - Idempotent: safe to call multiple times, only processes once

  4. Important
    - Does NOT affect existing users or their rewards
    - Only applies to new users going forward
    - Called from login API endpoint
*/

-- Create function to process referral rewards on first login
CREATE OR REPLACE FUNCTION process_referral_rewards_on_login(user_id uuid)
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
  WHERE id = user_id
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
  SELECT username INTO v_referred_username FROM profiles WHERE id = user_id;
  SELECT username INTO v_referrer_username FROM profiles WHERE id = v_referrer_id;

  -- Award 10 diamonds to the referred user (filleul)
  UPDATE profiles
  SET diamonds = diamonds + 10
  WHERE id = user_id;

  -- Award 10 diamonds to the referrer (parrain)
  UPDATE profiles
  SET diamonds = diamonds + 10
  WHERE id = v_referrer_id;

  -- Create friendship if not already exists
  INSERT INTO friendships (user_id, friend_id, status)
  VALUES (user_id, v_referrer_id, 'accepted')
  ON CONFLICT (user_id, friend_id) DO NOTHING;

  -- Create reciprocal friendship
  INSERT INTO friendships (user_id, friend_id, status)
  VALUES (v_referrer_id, user_id, 'accepted')
  ON CONFLICT (user_id, friend_id) DO NOTHING;

  -- Mark rewards as claimed
  UPDATE profiles
  SET referral_reward_claimed = true
  WHERE id = user_id;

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
    RAISE WARNING 'Error processing referral rewards for user %: %', user_id, SQLERRM;
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Error processing rewards',
      'error', SQLERRM
    );
END;
$$;

-- Add comment
COMMENT ON FUNCTION process_referral_rewards_on_login IS 'Processes referral rewards on first login after email confirmation. Idempotent and transaction-safe. Awards 10 diamonds each to referrer and referred user, creates friendship, and marks rewards as claimed.';

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION process_referral_rewards_on_login TO authenticated;
GRANT EXECUTE ON FUNCTION process_referral_rewards_on_login TO service_role;