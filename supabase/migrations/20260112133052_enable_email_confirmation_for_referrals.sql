/*
  # Enable Email Confirmation for Referrals

  1. Changes
    - Modify create_referral_from_profile() to NOT create referral immediately
    - Create new function to complete referral after email confirmation
    - Referral rewards are only given after email is confirmed

  2. Flow
    - User signs up with referrer_id → profile created with referrer_id, NO referral yet
    - User confirms email → call complete_referral_after_confirmation()
    - Function creates referral entry → triggers reward_referral() → diamonds awarded

  3. Important
    - Existing users not affected
    - Only NEW signups require email confirmation before getting referral rewards
*/

-- Modify the trigger to NOT create referral immediately, just store referrer_id
CREATE OR REPLACE FUNCTION create_referral_from_profile()
RETURNS TRIGGER AS $$
BEGIN
  -- Just return NEW without creating referral
  -- Referral will be created after email confirmation
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to complete referral after email confirmation
CREATE OR REPLACE FUNCTION complete_referral_after_confirmation(p_user_id uuid)
RETURNS jsonb AS $$
DECLARE
  v_referrer_id uuid;
  v_email_confirmed timestamptz;
  v_referral_exists boolean;
BEGIN
  -- Get user's referrer_id from profile
  SELECT referrer_id INTO v_referrer_id
  FROM profiles
  WHERE id = p_user_id;

  -- Check if referral already exists
  SELECT EXISTS (
    SELECT 1 FROM referrals WHERE referred_id = p_user_id
  ) INTO v_referral_exists;

  -- If no referrer or referral already exists, return
  IF v_referrer_id IS NULL OR v_referral_exists THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'No referrer or referral already exists'
    );
  END IF;

  -- Check if email is confirmed in auth.users
  SELECT email_confirmed_at INTO v_email_confirmed
  FROM auth.users
  WHERE id = p_user_id;

  IF v_email_confirmed IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Email not confirmed yet'
    );
  END IF;

  -- Prevent self-referral
  IF v_referrer_id = p_user_id THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Cannot refer yourself'
    );
  END IF;

  -- Create the referral (this will trigger reward_referral and award diamonds)
  INSERT INTO referrals (referrer_id, referred_id, rewarded)
  VALUES (v_referrer_id, p_user_id, false)
  ON CONFLICT (referred_id) DO NOTHING;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Referral completed successfully'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add comment
COMMENT ON FUNCTION complete_referral_after_confirmation IS 'Completes referral and awards diamonds after user confirms their email. Call this after email verification.';