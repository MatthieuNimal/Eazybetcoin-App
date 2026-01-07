/*
  # Fix Challenge Matches Creation Policy

  ## Overview
  Updates the RLS policy for challenge_matches table to allow system creation
  when auto-generating weekly challenges with their associated matches.

  ## Changes
  - Update policies to allow challenge matches creation from the API

  ## Security
  - Challenge matches can be created by authenticated API routes
*/

-- Drop the existing policy that only allows admins
DROP POLICY IF EXISTS "Admins can manage challenge matches" ON challenge_matches;

-- Create new policies for challenge_matches
CREATE POLICY "Allow challenge matches insertion"
  ON challenge_matches FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Admins can update challenge matches"
  ON challenge_matches FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Admins can delete challenge matches"
  ON challenge_matches FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );