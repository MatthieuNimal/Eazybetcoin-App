/*
  # Create Challenges System

  ## Overview
  Creates a complete premium challenges system for EazyBet that is totally independent
  from the main game (tokens, diamonds, airdrop, global leaderboard).
  
  Challenges use their own POINTS system for ranking.

  ## New Tables
  
  ### `challenges`
  Main challenge information
  - `id` (uuid, primary key)
  - `name` (text) - Challenge name
  - `description` (text) - Challenge description
  - `sport` (text) - Sport type (football, nba, rugby, etc)
  - `start_date` (timestamptz) - Challenge start date
  - `end_date` (timestamptz) - Challenge end date
  - `entry_price` (integer) - Entry price (could be 0 for free challenges)
  - `prize_pool` (integer) - Total prize pool displayed
  - `prize_distribution` (jsonb) - Prize distribution rules (top 1, top 5, top 10, etc)
  - `rules` (text) - Specific rules text
  - `status` (text) - upcoming, active, finished
  - `max_participants` (integer, nullable) - Max number of participants
  - `created_by` (uuid) - Admin who created it
  - `created_at` (timestamptz)
  - `updated_at` (timestamptz)

  ### `challenge_matches`
  Matches selected by admin for a specific challenge
  - `id` (uuid, primary key)
  - `challenge_id` (uuid, foreign key to challenges)
  - `match_id` (uuid, foreign key to matches table)
  - `order_position` (integer) - Display order in the grid
  - `created_at` (timestamptz)

  ### `challenge_grids`
  User's participation in a challenge (one grid per user per challenge)
  - `id` (uuid, primary key)
  - `challenge_id` (uuid, foreign key to challenges)
  - `user_id` (uuid, foreign key to profiles)
  - `is_validated` (boolean) - Grid locked status
  - `validated_at` (timestamptz, nullable) - When grid was validated
  - `total_points` (integer) - Total points earned (calculated after matches)
  - `created_at` (timestamptz)
  - `updated_at` (timestamptz)
  - UNIQUE constraint on (challenge_id, user_id)

  ### `challenge_predictions`
  Individual predictions for each match in a user's grid
  - `id` (uuid, primary key)
  - `grid_id` (uuid, foreign key to challenge_grids)
  - `challenge_match_id` (uuid, foreign key to challenge_matches)
  - `predicted_home_score` (integer)
  - `predicted_away_score` (integer)
  - `points_earned` (integer) - Points earned (0, base, or bonus)
  - `is_resolved` (boolean) - Whether match result is known
  - `created_at` (timestamptz)
  - `updated_at` (timestamptz)
  - UNIQUE constraint on (grid_id, challenge_match_id)

  ## Security
  - Enable RLS on all tables
  - Users can read all active/upcoming challenges
  - Users can only manage their own grids and predictions
  - Only admins can create/modify challenges and challenge_matches
  - Leaderboard data is public within each challenge
*/

-- Create challenges table
CREATE TABLE IF NOT EXISTS challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  sport text NOT NULL DEFAULT 'football',
  start_date timestamptz NOT NULL,
  end_date timestamptz NOT NULL,
  entry_price integer NOT NULL DEFAULT 0,
  prize_pool integer NOT NULL DEFAULT 0,
  prize_distribution jsonb DEFAULT '{"top1": 50, "top5": 30, "top10": 20}'::jsonb,
  rules text DEFAULT '',
  status text NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'active', 'finished')),
  max_participants integer,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create challenge_matches table
CREATE TABLE IF NOT EXISTS challenge_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  order_position integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  UNIQUE(challenge_id, match_id)
);

-- Create challenge_grids table
CREATE TABLE IF NOT EXISTS challenge_grids (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_validated boolean DEFAULT false,
  validated_at timestamptz,
  total_points integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(challenge_id, user_id)
);

-- Create challenge_predictions table
CREATE TABLE IF NOT EXISTS challenge_predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grid_id uuid NOT NULL REFERENCES challenge_grids(id) ON DELETE CASCADE,
  challenge_match_id uuid NOT NULL REFERENCES challenge_matches(id) ON DELETE CASCADE,
  predicted_home_score integer NOT NULL,
  predicted_away_score integer NOT NULL,
  points_earned integer DEFAULT 0,
  is_resolved boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(grid_id, challenge_match_id)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_challenges_status ON challenges(status);
CREATE INDEX IF NOT EXISTS idx_challenges_dates ON challenges(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_challenge_matches_challenge ON challenge_matches(challenge_id);
CREATE INDEX IF NOT EXISTS idx_challenge_grids_challenge ON challenge_grids(challenge_id);
CREATE INDEX IF NOT EXISTS idx_challenge_grids_user ON challenge_grids(user_id);
CREATE INDEX IF NOT EXISTS idx_challenge_grids_points ON challenge_grids(challenge_id, total_points DESC);
CREATE INDEX IF NOT EXISTS idx_challenge_predictions_grid ON challenge_predictions(grid_id);

-- Enable RLS
ALTER TABLE challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_grids ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_predictions ENABLE ROW LEVEL SECURITY;

-- RLS Policies for challenges
CREATE POLICY "Anyone can view active and upcoming challenges"
  ON challenges FOR SELECT
  TO authenticated
  USING (status IN ('upcoming', 'active', 'finished'));

CREATE POLICY "Admins can insert challenges"
  ON challenges FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Admins can update challenges"
  ON challenges FOR UPDATE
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

CREATE POLICY "Admins can delete challenges"
  ON challenges FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- RLS Policies for challenge_matches
CREATE POLICY "Anyone can view challenge matches"
  ON challenge_matches FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admins can manage challenge matches"
  ON challenge_matches FOR ALL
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

-- RLS Policies for challenge_grids
CREATE POLICY "Users can view all grids in a challenge"
  ON challenge_grids FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can create their own grid"
  ON challenge_grids FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own grid before validation"
  ON challenge_grids FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins can update any grid"
  ON challenge_grids FOR UPDATE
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

-- RLS Policies for challenge_predictions
CREATE POLICY "Users can view their own predictions"
  ON challenge_predictions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM challenge_grids
      WHERE challenge_grids.id = challenge_predictions.grid_id
      AND challenge_grids.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can view validated predictions from others"
  ON challenge_predictions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM challenge_grids
      WHERE challenge_grids.id = challenge_predictions.grid_id
      AND challenge_grids.is_validated = true
    )
  );

CREATE POLICY "Users can insert their own predictions"
  ON challenge_predictions FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM challenge_grids
      WHERE challenge_grids.id = challenge_predictions.grid_id
      AND challenge_grids.user_id = auth.uid()
      AND challenge_grids.is_validated = false
    )
  );

CREATE POLICY "Users can update their own unvalidated predictions"
  ON challenge_predictions FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM challenge_grids
      WHERE challenge_grids.id = challenge_predictions.grid_id
      AND challenge_grids.user_id = auth.uid()
      AND challenge_grids.is_validated = false
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM challenge_grids
      WHERE challenge_grids.id = challenge_predictions.grid_id
      AND challenge_grids.user_id = auth.uid()
      AND challenge_grids.is_validated = false
    )
  );

CREATE POLICY "Admins can update any prediction for scoring"
  ON challenge_predictions FOR UPDATE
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

-- Function to auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add triggers for updated_at
DROP TRIGGER IF EXISTS update_challenges_updated_at ON challenges;
CREATE TRIGGER update_challenges_updated_at
  BEFORE UPDATE ON challenges
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_challenge_grids_updated_at ON challenge_grids;
CREATE TRIGGER update_challenge_grids_updated_at
  BEFORE UPDATE ON challenge_grids
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_challenge_predictions_updated_at ON challenge_predictions;
CREATE TRIGGER update_challenge_predictions_updated_at
  BEFORE UPDATE ON challenge_predictions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Function to calculate points for a challenge prediction
CREATE OR REPLACE FUNCTION calculate_challenge_points(
  p_predicted_home integer,
  p_predicted_away integer,
  p_actual_home integer,
  p_actual_away integer,
  p_odds numeric
)
RETURNS integer AS $$
DECLARE
  v_points integer := 0;
  v_predicted_result text;
  v_actual_result text;
BEGIN
  -- Determine predicted result
  IF p_predicted_home > p_predicted_away THEN
    v_predicted_result := 'home';
  ELSIF p_predicted_away > p_predicted_home THEN
    v_predicted_result := 'away';
  ELSE
    v_predicted_result := 'draw';
  END IF;

  -- Determine actual result
  IF p_actual_home > p_actual_away THEN
    v_actual_result := 'home';
  ELSIF p_actual_away > p_actual_home THEN
    v_actual_result := 'away';
  ELSE
    v_actual_result := 'draw';
  END IF;

  -- Check for exact score
  IF p_predicted_home = p_actual_home AND p_predicted_away = p_actual_away THEN
    -- Exact score: (100 × odds) + 150
    v_points := ROUND(100 * p_odds) + 150;
  ELSIF v_predicted_result = v_actual_result THEN
    -- Correct result only: 100 × odds
    v_points := ROUND(100 * p_odds);
  ELSE
    -- Wrong prediction: 0 points
    v_points := 0;
  END IF;

  RETURN v_points;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to get challenge leaderboard
CREATE OR REPLACE FUNCTION get_challenge_leaderboard(p_challenge_id uuid)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  username text,
  avatar_url text,
  total_points integer,
  predictions_count bigint
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    ROW_NUMBER() OVER (ORDER BY cg.total_points DESC, cg.validated_at ASC) as rank,
    cg.user_id,
    p.username,
    p.avatar_url,
    cg.total_points,
    COUNT(cp.id) as predictions_count
  FROM challenge_grids cg
  INNER JOIN profiles p ON p.id = cg.user_id
  LEFT JOIN challenge_predictions cp ON cp.grid_id = cg.id
  WHERE cg.challenge_id = p_challenge_id
    AND cg.is_validated = true
  GROUP BY cg.id, cg.user_id, cg.total_points, cg.validated_at, p.username, p.avatar_url
  ORDER BY cg.total_points DESC, cg.validated_at ASC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;