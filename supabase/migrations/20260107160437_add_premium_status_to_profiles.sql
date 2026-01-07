/*
  # Add Premium Status to Profiles

  ## Overview
  Adds a premium status field to the profiles table to enable premium-only features
  like the Challenges mode.

  ## Changes
  - Add `is_premium` boolean column to profiles table
  - Default value is false (free users)
  - Add index for efficient filtering of premium users

  ## Security
  - No RLS changes needed
  - Only admins can modify premium status through admin endpoints
*/

-- Add is_premium column to profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'is_premium'
  ) THEN
    ALTER TABLE profiles ADD COLUMN is_premium boolean DEFAULT false NOT NULL;
  END IF;
END $$;

-- Add index for premium user filtering
CREATE INDEX IF NOT EXISTS idx_profiles_is_premium ON profiles(is_premium) WHERE is_premium = true;