/*
  # Restore Challenge Prize System
  
  ## Changes
  - Re-adds `prize_pool` column to challenges table
  - Re-adds `prize_distribution` column to challenges table
  - Updates `create_challenge_with_matches` function to include prize parameters
  
  ## Reason
  Restoring to version 341 where challenges displayed prize pools
*/

-- Add prize columns back to challenges table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'challenges' AND column_name = 'prize_pool'
  ) THEN
    ALTER TABLE challenges ADD COLUMN prize_pool integer NOT NULL DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'challenges' AND column_name = 'prize_distribution'
  ) THEN
    ALTER TABLE challenges ADD COLUMN prize_distribution jsonb DEFAULT '{"top1": 50, "top5": 30, "top10": 20}'::jsonb;
  END IF;
END $$;

-- Recreate the create_challenge_with_matches function WITH prize parameters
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
    'prize_pool', c.prize_pool,
    'prize_distribution', c.prize_distribution,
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

-- Update existing challenges with prize pool (restoring typical values)
UPDATE challenges 
SET 
  prize_pool = 10000,
  prize_distribution = '{"top1": 50, "top5": 30, "top10": 20}'::jsonb
WHERE prize_pool = 0 OR prize_pool IS NULL;
