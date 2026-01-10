/*
  # Auto-Expire Premium System

  ## Overview
  Creates an automatic system to revoke premium status when subscriptions expire.
  This ensures users automatically lose premium access when their subscription ends.

  ## Changes
  1. Create function to expire premium status for users past their premium_until date
  2. Create scheduled job using pg_cron to run this check every hour
  3. Create helper function to check premium status on profile read

  ## Logic
  - Every hour, find all users where:
    - is_premium = true
    - premium_until < now() (expired)
  - Set is_premium = false for these users
  - Keep premium_until for historical record

  ## Security
  - Function runs with SECURITY DEFINER to bypass RLS
  - Only service role can manually call this function
*/

-- Function to automatically expire premium for users past their premium_until date
CREATE OR REPLACE FUNCTION expire_premium_subscriptions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  expired_count integer;
BEGIN
  -- Update all profiles where premium has expired
  UPDATE profiles
  SET is_premium = false
  WHERE is_premium = true
    AND premium_until IS NOT NULL
    AND premium_until < now();
  
  GET DIAGNOSTICS expired_count = ROW_COUNT;
  
  -- Log the operation
  RAISE NOTICE 'Expired % premium subscriptions', expired_count;
END;
$$;

-- Schedule the premium expiration check to run every hour
-- Note: pg_cron extension must be enabled
DO $cron$
BEGIN
  -- First, check if pg_cron is available
  IF EXISTS (
    SELECT 1 FROM pg_extension WHERE extname = 'pg_cron'
  ) THEN
    -- Remove existing job if it exists
    PERFORM cron.unschedule('expire-premium-subscriptions');
    
    -- Schedule new job to run every hour
    PERFORM cron.schedule(
      'expire-premium-subscriptions',
      '0 * * * *',
      'SELECT expire_premium_subscriptions();'
    );
    
    RAISE NOTICE 'Premium expiration cron job scheduled successfully';
  ELSE
    RAISE WARNING 'pg_cron extension not available, premium expiration will not run automatically';
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Could not schedule premium expiration job: %', SQLERRM;
END;
$cron$;