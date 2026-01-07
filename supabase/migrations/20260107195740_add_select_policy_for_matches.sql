/*
  # Add SELECT policy for matches table

  ## Problem
  Users cannot view matches because there's no SELECT policy defined.
  This prevents the challenges page from displaying match data.

  ## Solution
  Add a SELECT policy allowing authenticated users to view all matches.

  ## Changes
  - Add SELECT policy for authenticated users on matches table
  - Add SELECT policy for anon users on matches table
*/

-- Allow authenticated users to view all matches
DROP POLICY IF EXISTS "Authenticated users can view all matches" ON matches;
CREATE POLICY "Authenticated users can view all matches"
  ON matches
  FOR SELECT
  TO authenticated
  USING (true);

-- Also allow anon users to view matches (for challenge system)
DROP POLICY IF EXISTS "Anon users can view all matches" ON matches;
CREATE POLICY "Anon users can view all matches"
  ON matches
  FOR SELECT
  TO anon
  USING (true);
