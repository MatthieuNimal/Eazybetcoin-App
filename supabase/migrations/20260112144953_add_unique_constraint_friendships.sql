/*
  # Add Unique Constraint to Friendships Table

  1. Problem
    - The friendships table doesn't have a unique constraint on (user_id, friend_id)
    - This causes ON CONFLICT clause to fail in the referral rewards function
    - Without this constraint, duplicate friendships could be created

  2. Solution
    - Add a unique constraint on (user_id, friend_id) combination
    - This ensures each friendship pair is unique
    - Allows ON CONFLICT clause to work properly

  3. Safety
    - First removes any duplicate friendships if they exist
    - Then adds the constraint
    - No data loss, only cleanup of potential duplicates
*/

-- Remove any duplicate friendships (keep only the oldest one per pair)
DELETE FROM friendships a
USING friendships b
WHERE a.id > b.id 
  AND a.user_id = b.user_id 
  AND a.friend_id = b.friend_id;

-- Add unique constraint
ALTER TABLE friendships 
ADD CONSTRAINT friendships_user_friend_unique 
UNIQUE (user_id, friend_id);

-- Add helpful comment
COMMENT ON CONSTRAINT friendships_user_friend_unique ON friendships 
IS 'Ensures each user-friend pair is unique, prevents duplicate friendships';
