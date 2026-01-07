/*
  # Fix Challenge Matches - Add Anon SELECT Policy
  
  1. Overview
    - Add policy to allow anon users to read challenge_matches
    - This is needed for the challenge detail page to work
  
  2. Changes
    - Add SELECT policy for anon role on challenge_matches table
  
  3. Security
    - Read-only access for challenge matches
    - No sensitive data exposed
*/

-- Add policy for anon users to read challenge_matches
CREATE POLICY "Anon can view challenge matches"
  ON challenge_matches FOR SELECT
  TO anon
  USING (true);
