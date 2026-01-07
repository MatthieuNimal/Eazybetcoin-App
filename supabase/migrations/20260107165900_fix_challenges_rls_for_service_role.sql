/*
  # Fix Challenges RLS for Service Role

  1. Changes
    - Add policy to allow service_role to bypass RLS and create challenges
    - This enables automatic challenge creation via API routes

  2. Security
    - Only service_role can bypass (backend only)
    - Regular users still need admin role
*/

-- Drop existing insert policy and recreate with service_role bypass
DROP POLICY IF EXISTS "Admins can insert challenges" ON challenges;

-- Allow service_role to insert (bypasses RLS automatically)
-- Allow admins to insert via authenticated context
CREATE POLICY "Service role and admins can insert challenges"
  ON challenges FOR INSERT
  WITH CHECK (
    -- Service role bypasses this anyway, but we add explicit check for admins
    auth.jwt()->>'role' = 'service_role' 
    OR
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );
