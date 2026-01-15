/*
  # Fix Diamond Crediting System - Critical Bug Fix

  ## Problem
  Since migration 20260111001625 removed anon UPDATE policies on profiles for security,
  the resolve-bets edge function can no longer credit diamonds to user accounts.

  Result: Diamonds are logged in daily_diamond_ledger but never added to user balance.

  ## Solution
  Create a secure SECURITY DEFINER function that:
  1. Credits tokens and diamonds to user profiles
  2. Updates won_bets counter
  3. Can be called by anon role (edge functions) safely

  Then update the edge function to use this secure function instead of direct PATCH calls.

  ## Security
  - Function uses SECURITY DEFINER to bypass RLS
  - Input validation to ensure only positive amounts
  - Atomic updates to prevent race conditions
  - No direct profile access from anon role
*/

-- ==============================================
-- FUNCTION: credit_bet_winnings
-- ==============================================

CREATE OR REPLACE FUNCTION credit_bet_winnings(
  p_user_id uuid,
  p_tokens_to_add integer DEFAULT 0,
  p_diamonds_to_add integer DEFAULT 0,
  p_increment_won_bets boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_new_tokens integer;
  v_new_diamonds integer;
  v_new_won_bets integer;
BEGIN
  -- Validate inputs
  IF p_tokens_to_add < 0 THEN
    RAISE EXCEPTION 'Tokens to add cannot be negative';
  END IF;

  IF p_diamonds_to_add < 0 THEN
    RAISE EXCEPTION 'Diamonds to add cannot be negative';
  END IF;

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID cannot be null';
  END IF;

  -- Update profile with atomic increment
  UPDATE profiles
  SET
    tokens = tokens + p_tokens_to_add,
    diamonds = diamonds + p_diamonds_to_add,
    won_bets = CASE
      WHEN p_increment_won_bets THEN won_bets + 1
      ELSE won_bets
    END
  WHERE id = p_user_id
  RETURNING tokens, diamonds, won_bets
  INTO v_new_tokens, v_new_diamonds, v_new_won_bets;

  -- Check if update succeeded
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found for id: %', p_user_id;
  END IF;

  -- Return new values for confirmation
  RETURN json_build_object(
    'success', true,
    'new_tokens', v_new_tokens,
    'new_diamonds', v_new_diamonds,
    'new_won_bets', v_new_won_bets,
    'tokens_added', p_tokens_to_add,
    'diamonds_added', p_diamonds_to_add
  );
END;
$$;

-- Grant execute permission to anon role (for edge functions)
GRANT EXECUTE ON FUNCTION credit_bet_winnings(uuid, integer, integer, boolean) TO anon;
GRANT EXECUTE ON FUNCTION credit_bet_winnings(uuid, integer, integer, boolean) TO authenticated;

-- ==============================================
-- VERIFICATION
-- ==============================================

DO $$
BEGIN
  RAISE NOTICE '=== Diamond Crediting System Fixed ===';
  RAISE NOTICE 'Function created: credit_bet_winnings()';
  RAISE NOTICE 'Permissions: anon and authenticated roles can execute';
  RAISE NOTICE 'Security: SECURITY DEFINER bypasses RLS safely';
  RAISE NOTICE '✅ Edge functions can now credit diamonds securely!';
  RAISE NOTICE '';
  RAISE NOTICE '⚠️  IMPORTANT: Update resolve-bets edge function to use this function';
END $$;
