/*
  # Enable Realtime for Challenges Tables

  1. Changes
    - Enable Supabase Realtime on challenge_predictions table
    - Enable Supabase Realtime on challenge_grids table
    - Enable Supabase Realtime on challenge_entries table
    
  2. Purpose
    - Allow real-time updates of challenge leaderboard
    - Automatically refresh leaderboard when points are earned
    - Improve UX with live updates
    
  3. Notes
    - Only affects Challenge mode tables
    - No impact on regular bets/matches
    - Requires Supabase Realtime subscription on client side
*/

-- Enable Realtime for challenge_predictions
ALTER PUBLICATION supabase_realtime ADD TABLE challenge_predictions;

-- Enable Realtime for challenge_grids (where total_points are stored)
ALTER PUBLICATION supabase_realtime ADD TABLE challenge_grids;

-- Enable Realtime for challenge_entries (for leaderboard updates)
ALTER PUBLICATION supabase_realtime ADD TABLE challenge_entries;
