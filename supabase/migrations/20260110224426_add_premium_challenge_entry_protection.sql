/*
  # Protect Challenge Entry - Premium Only

  1. Security Enhancement
    - Add trigger to validate premium status before allowing challenge entry
    - Automatically create leaderboard entry (challenge_grids) when user enters challenge
    - Prevent non-premium users from entering challenges (anti-cheat protection)
  
  2. Changes
    - Create function to check premium status before challenge entry
    - Create trigger to auto-create challenge_grids entry
    - Ensure Mat22 and Neyney33 are premium
  
  3. Protection
    - Backend validation prevents API manipulation
    - Users must have is_premium = true to enter challenges
    - Automatic leaderboard entry creation for seamless UX
*/

-- Function to validate premium status before challenge entry
CREATE OR REPLACE FUNCTION check_premium_before_challenge_entry()
RETURNS TRIGGER AS $$
BEGIN
  -- Check if user is premium
  IF NOT EXISTS (
    SELECT 1 FROM profiles 
    WHERE id = NEW.user_id 
    AND is_premium = true
  ) THEN
    RAISE EXCEPTION 'Seuls les utilisateurs Premium peuvent participer aux challenges. Passez Premium pour débloquer cette fonctionnalité !';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to check premium status before inserting challenge entry
DROP TRIGGER IF EXISTS trigger_check_premium_challenge_entry ON challenge_entries;
CREATE TRIGGER trigger_check_premium_challenge_entry
  BEFORE INSERT ON challenge_entries
  FOR EACH ROW
  EXECUTE FUNCTION check_premium_before_challenge_entry();

-- Function to auto-create challenge_grids entry when user enters challenge
CREATE OR REPLACE FUNCTION auto_create_challenge_grid()
RETURNS TRIGGER AS $$
BEGIN
  -- Create a grid entry for the user in this challenge
  INSERT INTO challenge_grids (challenge_id, user_id, total_points)
  VALUES (NEW.challenge_id, NEW.user_id, 0)
  ON CONFLICT (challenge_id, user_id) DO NOTHING;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to auto-create challenge_grids entry after challenge entry
DROP TRIGGER IF EXISTS trigger_auto_create_challenge_grid ON challenge_entries;
CREATE TRIGGER trigger_auto_create_challenge_grid
  AFTER INSERT ON challenge_entries
  FOR EACH ROW
  EXECUTE FUNCTION auto_create_challenge_grid();

-- Ensure Mat22 and Neyney33 are premium
UPDATE profiles SET is_premium = true WHERE username IN ('Mat22', 'Neyney33');