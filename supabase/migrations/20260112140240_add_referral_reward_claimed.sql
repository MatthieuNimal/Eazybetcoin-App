/*
  # Add Referral Reward Claimed Flag

  1. Changes
    - Add `referral_reward_claimed` column to profiles table
    - This tracks whether the referral rewards have been distributed

  2. Purpose
    - Move referral reward distribution from signup to first login
    - Ensures rewards are only given once the user confirms their email and logs in
    - Prevents duplicate rewards with idempotent flag

  3. Migration Safety
    - Uses IF NOT EXISTS to prevent errors on re-run
    - Sets default to false for new users
    - Existing users without referrer_id will remain false
*/

-- Add referral_reward_claimed column to profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'referral_reward_claimed'
  ) THEN
    ALTER TABLE profiles ADD COLUMN referral_reward_claimed boolean DEFAULT false NOT NULL;
  END IF;
END $$;

-- Create index for performance on referral reward checks
CREATE INDEX IF NOT EXISTS idx_profiles_referral_reward_claimed
ON profiles(referrer_id, referral_reward_claimed)
WHERE referrer_id IS NOT NULL AND referral_reward_claimed = false;

-- Add comment to explain the field
COMMENT ON COLUMN profiles.referral_reward_claimed IS 'Indicates if the referral rewards (10 diamonds each) have been distributed to both referrer and referred user. Set to true on first successful login after email confirmation.';