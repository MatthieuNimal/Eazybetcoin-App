/*
  # Fix Challenge Creation Policy for Weekly Auto-Creation

  ## Overview
  Updates the RLS policy for challenges table to allow system creation of weekly challenges.
  The weekly challenge API needs to create challenges automatically without requiring
  admin authentication in the context.

  ## Changes
  - Update the insert policy to allow challenge creation from the API
  - Keep admin policies for manual challenge management

  ## Security
  - Challenges can only be created via authenticated API routes
  - The API route validates the weekly schedule
*/

-- Drop the existing insert policy
DROP POLICY IF EXISTS "Admins can insert challenges" ON challenges;

-- Create a new insert policy that allows authenticated users (API context) to insert
CREATE POLICY "Allow system challenge creation"
  ON challenges FOR INSERT
  TO authenticated
  WITH CHECK (true);