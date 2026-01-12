/*
  # Remove Prize System from Challenges

  ## Changes
  - Removes `prize_pool` column from challenges table
  - Removes `prize_distribution` column from challenges table
  - Updates `create_challenge_with_matches` function to remove prize parameters
  
  ## Reason
  Challenges are a separate game mode from the main betting system.
  They should NOT have any connection to rewards, diamonds, or prizes.
  Challenges use only their own POINTS system for ranking.
*/

-- Drop prize columns from challenges table
ALTER TABLE challenges 
  DROP COLUMN IF EXISTS prize_pool,
  DROP COLUMN IF EXISTS prize_distribution;

-- Recreate the create_challenge_with_matches function WITHOUT prize parameters
CREATE OR REPLACE FUNCTION create_challenge_with_matches(
  p_name text,
  p_description text,
  p_sport text,
  p_start_date timestamptz,
  p_end_date timestamptz,
  p_entry_price integer,
  p_rules text,
  p_status text,
  p_max_participants integer,
  p_match_ids uuid[]
)
RETURNS jsonb AS $$
DECLARE
  v_challenge_id uuid;
  v_match_id uuid;
  v_position integer := 0;
  v_created_by uuid;
  v_result jsonb;
BEGIN
  -- Use NULL for created_by when called via service role
  v_created_by := auth.uid();

  -- Insert challenge
  INSERT INTO challenges (
    name,
    description,
    sport,
    start_date,
    end_date,
    entry_price,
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
    p_rules,
    p_status,
    p_max_participants,
    v_created_by
  ) RETURNING id INTO v_challenge_id;

  -- Insert challenge_matches
  IF p_match_ids IS NOT NULL THEN
    FOREACH v_match_id IN ARRAY p_match_ids
    LOOP
      INSERT INTO challenge_matches (challenge_id, match_id, order_position)
      VALUES (v_challenge_id, v_match_id, v_position);
      v_position := v_position + 1;
    END LOOP;
  END IF;

  -- Build result
  SELECT jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'description', c.description,
    'sport', c.sport,
    'start_date', c.start_date,
    'end_date', c.end_date,
    'entry_price', c.entry_price,
    'rules', c.rules,
    'status', c.status,
    'max_participants', c.max_participants,
    'created_by', c.created_by,
    'created_at', c.created_at,
    'updated_at', c.updated_at,
    'matches', (
      SELECT jsonb_agg(cm.match_id ORDER BY cm.order_position)
      FROM challenge_matches cm
      WHERE cm.challenge_id = c.id
    )
  )
  INTO v_result
  FROM challenges c
  WHERE c.id = v_challenge_id;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
