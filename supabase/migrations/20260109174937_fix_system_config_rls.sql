/*
  # Fix system_config RLS policies

  1. Security
    - Add SELECT policy for authenticated users to read configuration
    - Add UPDATE policy for admin users to update configuration
    - Keep system_config protected with RLS enabled
  
  2. Changes
    - Allow authenticated users to SELECT from system_config
    - Allow admin users to INSERT/UPDATE system_config
*/

-- Allow authenticated users to read system configuration
CREATE POLICY "Authenticated users can read system config"
  ON system_config
  FOR SELECT
  TO authenticated
  USING (true);

-- Allow admins to manage system configuration
CREATE POLICY "Admins can manage system config"
  ON system_config
  FOR ALL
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
