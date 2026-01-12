/*
  # Disable Automatic Referral Rewards

  1. Changes
    - Replace reward_referral() trigger function to NOT distribute rewards at signup
    - Rewards will now be distributed on first login via API logic
    - Keep the referral entry creation for tracking purposes

  2. Security
    - Ensures referral relationship is recorded
    - Prevents duplicate referral entries
    - Rewards distribution moved to controlled login flow

  3. Important
    - This is an idempotent change - the trigger simply records the relationship
    - Actual reward distribution happens in login API when referral_reward_claimed = false
*/

-- Replace the reward_referral function to NOT distribute rewards automatically
CREATE OR REPLACE FUNCTION reward_referral()
RETURNS TRIGGER AS $$
BEGIN
  -- Simply mark the referral as created but DO NOT distribute rewards
  -- Rewards will be distributed on first login
  NEW.rewarded = false;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update trigger comment
COMMENT ON FUNCTION reward_referral IS 'Records referral relationship without distributing rewards. Rewards are distributed on first login when email is confirmed.';