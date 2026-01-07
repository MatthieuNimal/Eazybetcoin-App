/*
  # Fix Challenges - Add Anon SELECT Policy
  
  1. Overview
    - Add policy to allow anon users to read challenges
    - This is needed for the challenge pages to work properly
  
  2. Changes
    - Add SELECT policy for anon role on challenges table
  
  3. Security
    - Read-only access for active/upcoming/finished challenges
    - No sensitive data exposed
*/

-- Add policy for anon users to read challenges
CREATE POLICY "Anon can view challenges"
  ON challenges FOR SELECT
  TO anon
  USING (status IN ('upcoming', 'active', 'finished'));
