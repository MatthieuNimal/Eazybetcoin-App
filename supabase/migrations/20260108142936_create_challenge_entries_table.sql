/*
  # Create Challenge Entries Table

  1. New Tables
    - `challenge_entries`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key to profiles)
      - `challenge_id` (uuid, foreign key to challenges)
      - `entered_at` (timestamptz)
      - Unique constraint on (user_id, challenge_id)
  
  2. Security
    - Enable RLS on `challenge_entries` table
    - Add policy for authenticated users to view all entries
    - Add policy for authenticated users to create their own entries
    - Add policy for users to view their own entries
  
  3. Notes
    - This table tracks when users explicitly enter a challenge
    - Required before users can make predictions or appear in leaderboards
*/

-- Create challenge_entries table
CREATE TABLE IF NOT EXISTS challenge_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  entered_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, challenge_id)
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_challenge_entries_user_id ON challenge_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_challenge_entries_challenge_id ON challenge_entries(challenge_id);

-- Enable RLS
ALTER TABLE challenge_entries ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can view challenge entries (for leaderboard)
CREATE POLICY "Anyone can view challenge entries"
  ON challenge_entries
  FOR SELECT
  USING (true);

-- Policy: Authenticated users can create their own entries
CREATE POLICY "Users can enter challenges"
  ON challenge_entries
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can view their own entries
CREATE POLICY "Users can view own entries"
  ON challenge_entries
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);