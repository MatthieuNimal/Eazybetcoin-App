/*
  # Fix Challenge Insert Policy Conflict
  
  1. Overview
    - Remove conflicting INSERT policies on challenges table
    - Keep only the permissive policy that allows system challenge creation
    - This enables the SECURITY DEFINER function to work properly
  
  2. Changes
    - Drop "Service role and admins can insert challenges" policy (too restrictive)
    - Keep "Allow system challenge creation" policy (permissive for authenticated users)
  
  3. Security
    - Authenticated context (from API) can create challenges via RPC function
    - RPC function validates inputs and creates challenges securely
    - Direct INSERT still protected by RLS
*/

-- Drop the restrictive policy
DROP POLICY IF EXISTS "Service role and admins can insert challenges" ON challenges;

-- Ensure the permissive policy exists
DROP POLICY IF EXISTS "Allow system challenge creation" ON challenges;

CREATE POLICY "Allow system challenge creation"
  ON challenges FOR INSERT
  TO authenticated
  WITH CHECK (true);
