/*
  # Corriger les valeurs par défaut des diamants (0, pas 10)
  
  Cette migration corrige une erreur introduite lors de la réparation auth.
  Les migrations de backfill donnaient 10 diamants par défaut, alors que 
  le schéma original spécifie 0 diamants.
  
  IMPORTANT:
  - Ne touche PAS aux comptes existants (aucun UPDATE)
  - Corrige uniquement la logique future (trigger + documentation)
  - Les 10 diamants du parrainage restent inchangés (logique métier)
*/

-- Corriger le trigger handle_new_user pour donner 0 diamants par défaut (pas 10)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
DECLARE
  v_username text;
  v_referrer_id uuid;
  v_profile_exists boolean;
BEGIN
  -- Check if profile already exists (safety check)
  SELECT EXISTS(
    SELECT 1 FROM public.profiles WHERE id = NEW.id
  ) INTO v_profile_exists;

  IF v_profile_exists THEN
    -- Profile already exists, no need to create
    RAISE LOG 'Profile already exists for user %', NEW.id;
    RETURN NEW;
  END IF;

  -- Extract username from metadata or generate default
  v_username := COALESCE(
    NEW.raw_user_meta_data->>'username', 
    'user_' || substring(NEW.id::text, 1, 8)
  );

  -- Extract referrer_id from metadata if present
  v_referrer_id := NULL;
  IF NEW.raw_user_meta_data ? 'referrer_id' THEN
    BEGIN
      v_referrer_id := (NEW.raw_user_meta_data->>'referrer_id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      -- If conversion fails, just log and continue with NULL
      RAISE LOG 'Failed to parse referrer_id for user %, continuing without it', NEW.id;
      v_referrer_id := NULL;
    END;
  END IF;

  -- Insert profile with all default values
  -- CORRECTION: diamonds = 0 (pas 10, le parrainage ajoutera les diamants si applicable)
  BEGIN
    INSERT INTO public.profiles (
      id, 
      username, 
      tokens, 
      diamonds, 
      daily_bet_tickets,
      referrer_id
    )
    VALUES (
      NEW.id, 
      v_username, 
      1000,  -- Default tokens
      0,     -- CORRECTION: 0 diamonds (le parrainage ajoutera 10 si applicable)
      5,     -- Default daily bet tickets
      v_referrer_id
    );
    
    RAISE LOG 'Created profile for user % with username %', NEW.id, v_username;
  EXCEPTION WHEN OTHERS THEN
    -- Log the error but don't fail the user creation
    RAISE LOG 'CRITICAL: Failed to create profile for user %: %', NEW.id, SQLERRM;
    -- Re-raise to prevent user creation if profile creation fails
    RAISE;
  END;

  RETURN NEW;
END;
$$;

-- Documentation sur la logique des diamants
COMMENT ON FUNCTION public.handle_new_user() IS 
'Crée automatiquement un profil pour chaque nouvel utilisateur avec 1000 tokens et 0 diamants par défaut. Les diamants de parrainage (10 par utilisateur) sont ajoutés séparément par le système de parrainage.';
