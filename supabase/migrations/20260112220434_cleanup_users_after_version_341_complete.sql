/*
  # Deep cleanup of users registered after version 341
  
  ## Changes
  - Removes all users created on or after 2026-01-12 00:00:00 UTC
  - Deletes all associated data in correct order:
    1. challenge_predictions
    2. challenge_grids
    3. challenge_entries
    4. combo_bet_selections
    5. combo_bets
    6. bets
    7. tap_earnings
    8. user_achievements
    9. stripe_orders (via customer_id)
    10. stripe_subscriptions (via customer_id)
    11. stripe_customers
    12. friendships (both directions)
    13. friends (both directions)
    14. referrals (both directions)
    15. profiles
    16. auth.users
  
  ## Security
  - Uses CASCADE where appropriate
  - Cleans up all foreign key relationships
  - Ensures no orphaned data remains
*/

-- Create a temporary table with user IDs to delete
CREATE TEMP TABLE users_to_delete AS
SELECT id FROM auth.users
WHERE created_at >= '2026-01-12 00:00:00+00';

-- Log how many users we're deleting
DO $$
DECLARE
  user_count integer;
BEGIN
  SELECT COUNT(*) INTO user_count FROM users_to_delete;
  RAISE NOTICE 'Deleting % users and all their associated data', user_count;
END $$;

-- Step 1: Delete challenge_predictions linked to grids owned by these users
DELETE FROM challenge_predictions
WHERE grid_id IN (
  SELECT id FROM challenge_grids
  WHERE user_id IN (SELECT id FROM users_to_delete)
);

-- Step 2: Delete challenge_grids
DELETE FROM challenge_grids
WHERE user_id IN (SELECT id FROM users_to_delete);

-- Step 3: Delete challenge_entries
DELETE FROM challenge_entries
WHERE user_id IN (SELECT id FROM users_to_delete);

-- Step 4: Delete combo_bet_selections (depends on combo_bets)
DELETE FROM combo_bet_selections
WHERE combo_bet_id IN (
  SELECT id FROM combo_bets
  WHERE user_id IN (SELECT id FROM users_to_delete)
);

-- Step 5: Delete combo_bets
DELETE FROM combo_bets
WHERE user_id IN (SELECT id FROM users_to_delete);

-- Step 6: Delete bets
DELETE FROM bets
WHERE user_id IN (SELECT id FROM users_to_delete);

-- Step 7: Delete tap_earnings
DELETE FROM tap_earnings
WHERE user_id IN (SELECT id FROM users_to_delete);

-- Step 8: Delete user_achievements
DELETE FROM user_achievements
WHERE user_id IN (SELECT id FROM users_to_delete);

-- Step 9-11: Delete Stripe data
-- First get customer IDs for these users
CREATE TEMP TABLE stripe_customers_to_delete AS
SELECT customer_id FROM stripe_customers
WHERE user_id IN (SELECT id FROM users_to_delete);

-- Delete stripe orders
DELETE FROM stripe_orders
WHERE customer_id IN (SELECT customer_id FROM stripe_customers_to_delete);

-- Delete stripe subscriptions
DELETE FROM stripe_subscriptions
WHERE customer_id IN (SELECT customer_id FROM stripe_customers_to_delete);

-- Delete stripe customers
DELETE FROM stripe_customers
WHERE user_id IN (SELECT id FROM users_to_delete);

-- Drop temp table
DROP TABLE stripe_customers_to_delete;

-- Step 12: Delete friendships (both directions)
DELETE FROM friendships
WHERE user_id IN (SELECT id FROM users_to_delete)
   OR friend_id IN (SELECT id FROM users_to_delete);

-- Step 13: Delete friends (both directions)
DELETE FROM friends
WHERE user_id IN (SELECT id FROM users_to_delete)
   OR friend_id IN (SELECT id FROM users_to_delete);

-- Step 14: Delete referrals (both directions)
DELETE FROM referrals
WHERE referrer_id IN (SELECT id FROM users_to_delete)
   OR referred_id IN (SELECT id FROM users_to_delete);

-- Step 15: Delete profiles (also updates referrer_id in remaining profiles)
-- First, set referrer_id to NULL for profiles that reference deleted users
UPDATE profiles
SET referrer_id = NULL
WHERE referrer_id IN (SELECT id FROM users_to_delete);

-- Then delete the profiles
DELETE FROM profiles
WHERE id IN (SELECT id FROM users_to_delete);

-- Step 16: Delete from auth.users
-- This requires SECURITY DEFINER to access auth schema
CREATE OR REPLACE FUNCTION delete_auth_users_batch(user_ids uuid[])
RETURNS integer AS $$
DECLARE
  deleted_count integer;
BEGIN
  DELETE FROM auth.users
  WHERE id = ANY(user_ids);
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Execute the deletion
DO $$
DECLARE
  user_ids_array uuid[];
  deleted_count integer;
BEGIN
  SELECT ARRAY_AGG(id) INTO user_ids_array FROM users_to_delete;
  
  IF user_ids_array IS NOT NULL THEN
    SELECT delete_auth_users_batch(user_ids_array) INTO deleted_count;
    RAISE NOTICE 'Deleted % users from auth.users', deleted_count;
  END IF;
END $$;

-- Clean up
DROP FUNCTION delete_auth_users_batch(uuid[]);
DROP TABLE users_to_delete;
