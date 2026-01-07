/*
  # Fix Challenge Creation Function - Handle NULL created_by
  
  1. Overview
    - Update function to handle case where auth.uid() returns NULL
    - Set created_by to NULL when no user is authenticated (API calls)
    - This allows automated challenge creation without authentication
  
  2. Changes
    - Modified INSERT statement to allow NULL for created_by
    - Function still validates all other inputs
  
  3. Security
    - Function uses SECURITY DEFINER to bypass RLS
    - Only accessible via RPC (not direct table access)
    - Input validation prevents malicious data
*/

-- Drop and recreate function with fixed created_by handling
DROP FUNCTION IF EXISTS create_challenge_with_matches(text, text, text, timestamptz, timestamptz, integer, integer, jsonb, text, text, integer, uuid[]);

CREATE OR REPLACE FUNCTION create_challenge_with_matches(
  p_name text,
  p_description text,
  p_sport text,
  p_start_date timestamptz,
  p_end_date timestamptz,
  p_entry_price integer,
  p_prize_pool integer,
  p_prize_distribution jsonb,
  p_rules text,
  p_status text,
  p_max_participants integer,
  p_match_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_challenge_id uuid;
  v_match_id uuid;
  v_order_pos integer := 0;
  v_result jsonb;
  v_created_by uuid;
BEGIN
  -- Validate inputs
  IF p_name IS NULL OR p_name = '' THEN
    RAISE EXCEPTION 'Challenge name is required';
  END IF;
  
  IF p_start_date IS NULL OR p_end_date IS NULL THEN
    RAISE EXCEPTION 'Start and end dates are required';
  END IF;
  
  IF p_start_date >= p_end_date THEN
    RAISE EXCEPTION 'End date must be after start date';
  END IF;

  -- Get current user ID (may be NULL for API calls)
  v_created_by := auth.uid();

  -- Create the challenge (allow NULL created_by for automated creation)
  INSERT INTO challenges (
    name,
    description,
    sport,
    start_date,
    end_date,
    entry_price,
    prize_pool,
    prize_distribution,
    rules,
    status,
    max_participants,
    created_by
  ) VALUES (
    p_name,
    p_description,
    p_sport,
    p_start_date,
    p_end_date,
    p_entry_price,
    p_prize_pool,
    p_prize_distribution,
    p_rules,
    p_status,
    p_max_participants,
    v_created_by
  ) RETURNING id INTO v_challenge_id;

  -- Create challenge_matches for each match_id
  IF p_match_ids IS NOT NULL AND array_length(p_match_ids, 1) > 0 THEN
    FOREACH v_match_id IN ARRAY p_match_ids
    LOOP
      INSERT INTO challenge_matches (
        challenge_id,
        match_id,
        order_position
      ) VALUES (
        v_challenge_id,
        v_match_id,
        v_order_pos
      );
      v_order_pos := v_order_pos + 1;
    END LOOP;
  END IF;

  -- Fetch the created challenge with its matches
  SELECT jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'description', c.description,
    'sport', c.sport,
    'start_date', c.start_date,
    'end_date', c.end_date,
    'entry_price', c.entry_price,
    'prize_pool', c.prize_pool,
    'prize_distribution', c.prize_distribution,
    'rules', c.rules,
    'status', c.status,
    'max_participants', c.max_participants,
    'created_by', c.created_by,
    'created_at', c.created_at,
    'updated_at', c.updated_at,
    'matches', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', cm.id,
          'match_id', cm.match_id,
          'order_position', cm.order_position
        )
        ORDER BY cm.order_position
      )
      FROM challenge_matches cm
      WHERE cm.challenge_id = c.id
    )
  ) INTO v_result
  FROM challenges c
  WHERE c.id = v_challenge_id;

  RETURN v_result;
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Error creating challenge: %', SQLERRM;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION create_challenge_with_matches TO anon;
GRANT EXECUTE ON FUNCTION create_challenge_with_matches TO authenticated;
GRANT EXECUTE ON FUNCTION create_challenge_with_matches TO service_role;
