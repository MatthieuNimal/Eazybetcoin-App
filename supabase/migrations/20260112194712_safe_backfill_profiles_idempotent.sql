/*
  # Safe Profile Backfill - Idempotent
  
  This migration creates profiles for any auth.users that don't have one.
  - Completely safe and idempotent
  - Won't touch existing profiles
  - Uses default values for new profiles
  - Preserves referrer_id from metadata
*/

-- Create profiles for users without one (completely safe)
INSERT INTO public.profiles (
  id, 
  username, 
  tokens, 
  diamonds, 
  daily_bet_tickets,
  referrer_id
)
SELECT 
  u.id,
  COALESCE(u.raw_user_meta_data->>'username', 'user_' || substring(u.id::text, 1, 8)),
  1000, -- Default tokens
  10,   -- Default diamonds  
  5,    -- Default daily tickets
  CASE 
    WHEN u.raw_user_meta_data ? 'referrer_id' THEN
      (u.raw_user_meta_data->>'referrer_id')::uuid
    ELSE NULL
  END
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = u.id
)
AND u.email_confirmed_at IS NOT NULL -- Only create for confirmed users
ON CONFLICT (id) DO NOTHING;

-- Log result
DO $$
DECLARE
  missing_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO missing_count
  FROM auth.users u
  WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id)
  AND u.email_confirmed_at IS NOT NULL;
  
  RAISE NOTICE 'Remaining users without profiles: %', missing_count;
END $$;
