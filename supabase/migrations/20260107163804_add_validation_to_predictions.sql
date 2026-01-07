/*
  # Add per-match validation to challenge predictions

  ## Overview
  Adds an is_validated field to challenge_predictions to support match-by-match validation
  instead of validating the entire grid at once.

  ## Changes
  - Add `is_validated` boolean column to challenge_predictions table
  - Add `validated_at` timestamptz column to track when each prediction was validated
  - Default is_validated to false

  ## Security
  - No RLS changes needed
*/

-- Add is_validated column to challenge_predictions
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'challenge_predictions' AND column_name = 'is_validated'
  ) THEN
    ALTER TABLE challenge_predictions ADD COLUMN is_validated boolean DEFAULT false NOT NULL;
  END IF;
END $$;

-- Add validated_at column to challenge_predictions
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'challenge_predictions' AND column_name = 'validated_at'
  ) THEN
    ALTER TABLE challenge_predictions ADD COLUMN validated_at timestamptz;
  END IF;
END $$;

-- Create index for filtering validated predictions
CREATE INDEX IF NOT EXISTS idx_challenge_predictions_validated ON challenge_predictions(is_validated) WHERE is_validated = true;