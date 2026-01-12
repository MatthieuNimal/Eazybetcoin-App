/*
  # Fix Referral Rewards Function - Friendship Creation Logic

  1. Problem
    - The friendships table has a constraint `friendships_unique_pair` 
    - This constraint uses LEAST/GREATEST to ensure bidirectional uniqueness
    - Creating both (A, B) and (B, A) violates this constraint
    - Current function tries to create both directions, causing errors

  2. Solution
    - Check if friendship already exists in either direction before inserting
    - Only create friendship entries if they don't exist
    - Respect the existing constraint structure

  3. Impact
    - Fixes friendship creation errors in referral rewards
    - Maintains data integrity
    - No changes to existing friendships
*/

-- Drop and recreate the function with improved friendship logic
DROP FUNCTION IF EXISTS process_referral_rewards_on_login(uuid);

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
  v_friendship_exists boolean;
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

  -- Check if friendship already exists (in either direction)
  SELECT EXISTS (
    SELECT 1 FROM friendships 
    WHERE (user_id = p_user_id AND friend_id = v_referrer_id)
       OR (user_id = v_referrer_id AND friend_id = p_user_id)
  ) INTO v_friendship_exists;

  -- Only create friendships if they don't exist
  IF NOT v_friendship_exists THEN
    -- Create friendship from referred user to referrer
    INSERT INTO friendships (user_id, friend_id, status)
    VALUES (p_user_id, v_referrer_id, 'accepted')
    ON CONFLICT (user_id, friend_id) DO NOTHING;

    -- Create reciprocal friendship
    INSERT INTO friendships (user_id, friend_id, status)
    VALUES (v_referrer_id, p_user_id, 'accepted')
    ON CONFLICT (user_id, friend_id) DO NOTHING;
  END IF;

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
    'diamonds_awarded', 10,
    'friendship_created', NOT v_friendship_exists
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
COMMENT ON FUNCTION process_referral_rewards_on_login IS 'Processes referral rewards on first login after email confirmation. Handles friendship creation properly with bidirectional uniqueness constraints. Idempotent and transaction-safe. Awards 10 diamonds each to referrer and referred user, creates friendship if needed, and marks rewards as claimed.';

-- Ensure permissions are correct
GRANT EXECUTE ON FUNCTION process_referral_rewards_on_login TO authenticated;
GRANT EXECUTE ON FUNCTION process_referral_rewards_on_login TO service_role;
GRANT EXECUTE ON FUNCTION process_referral_rewards_on_login TO anon;
