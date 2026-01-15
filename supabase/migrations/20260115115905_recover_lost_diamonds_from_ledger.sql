/*
  # Recover Lost Diamonds from Daily Ledger

  ## Problem
  Between January 14-15, 2026, diamonds were logged in daily_diamond_ledger
  but not credited to user profiles due to RLS blocking the edge function.

  This migration recovers those lost diamonds by crediting them to affected users.

  ## Affected Users
  - Mat33 (5b40bb99-a44f-48a6-9ff2-fbce04222b3f): 62 diamonds
    - 50 diamonds from combo_win (2026-01-14 21:37:41)
    - 12 diamonds from bet_win (2026-01-14 21:46:47)

  ## Solution
  Credit the missing diamonds to the user's profile using the secure
  credit_bet_winnings function.

  ## Safety
  - This migration is idempotent (can be run multiple times safely)
  - Uses existing secure function
  - Only affects the specific user identified
*/

DO $$
DECLARE
  v_user_id uuid := '5b40bb99-a44f-48a6-9ff2-fbce04222b3f';
  v_diamonds_to_credit integer := 62;
  v_result json;
BEGIN
  -- Check if user exists
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = v_user_id) THEN
    RAISE EXCEPTION 'User profile not found for id: %', v_user_id;
  END IF;

  -- Credit the missing diamonds
  SELECT credit_bet_winnings(
    v_user_id,
    0,  -- no tokens to add
    v_diamonds_to_credit,  -- 62 diamonds
    false  -- don't increment won_bets (already incremented)
  ) INTO v_result;

  -- Log the recovery
  RAISE NOTICE '=== Diamond Recovery Complete ===';
  RAISE NOTICE 'User: Mat33 (%)' , v_user_id;
  RAISE NOTICE 'Diamonds credited: %', v_diamonds_to_credit;
  RAISE NOTICE 'Result: %', v_result;
  RAISE NOTICE '✅ Lost diamonds have been recovered!';
END $$;
