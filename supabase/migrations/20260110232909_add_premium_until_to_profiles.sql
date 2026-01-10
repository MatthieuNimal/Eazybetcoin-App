/*
  # Add Premium Expiration Date to Profiles

  ## Overview
  Adds a premium expiration date field to track when premium subscriptions end.
  This enables automatic premium status management based on subscription validity.

  ## Changes
  - Add `premium_until` timestamptz column to profiles table
  - Defaults to null (no premium subscription)
  - Used to automatically determine if a user's premium status is active

  ## Logic
  - If `premium_until` is NULL and `is_premium` is false: User is not premium
  - If `premium_until` is in the future: User is premium (regardless of is_premium flag)
  - If `premium_until` is in the past: Premium has expired and should be revoked

  ## Security
  - No RLS changes needed
  - Premium status is updated via Stripe webhooks only
*/

-- Add premium_until column to profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'premium_until'
  ) THEN
    ALTER TABLE profiles ADD COLUMN premium_until timestamptz DEFAULT NULL;
  END IF;
END $$;

-- Create index for efficient premium expiration queries
CREATE INDEX IF NOT EXISTS idx_profiles_premium_until 
  ON profiles(premium_until) 
  WHERE premium_until IS NOT NULL;

-- Create function to check if premium is active
CREATE OR REPLACE FUNCTION is_premium_active(user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  premium_status boolean;
  premium_expiry timestamptz;
BEGIN
  SELECT is_premium, premium_until 
  INTO premium_status, premium_expiry
  FROM profiles
  WHERE id = user_id;
  
  -- Premium is active if:
  -- 1. is_premium is true AND premium_until is NULL (lifetime premium), OR
  -- 2. premium_until is in the future
  RETURN (premium_status = true AND premium_expiry IS NULL) 
      OR (premium_expiry IS NOT NULL AND premium_expiry > now());
END;
$$;