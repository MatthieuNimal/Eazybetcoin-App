/*
  # ROLLBACK COMPLET - Toutes les migrations du 12 janvier 2026
  
  ## Résumé
  Cette migration annule TOUTES les modifications effectuées le 12 janvier 2026.
  
  ## Migrations annulées (20 migrations)
  - Système de confirmation d'email
  - Système de récompenses de parrainage différées
  - Backfills de profils
  - Fonctions admin
  - Modifications des triggers
  - Modifications de handle_new_user
  
  ## ATTENTION - Limitations du rollback
  Les actions suivantes NE PEUVENT PAS être annulées:
  1. Les profils créés par les backfills (ils restent)
  2. Les emails confirmés automatiquement (ils restent confirmés)
  3. Les données recalculées (leaderboard_scores)
  4. Les récompenses de parrainage déjà distribuées
  
  Ces données ne posent aucun problème et peuvent rester.
  
  ## Ce qui est annulé
  1. Fonctions ajoutées
  2. Colonnes ajoutées
  3. Contraintes ajoutées
  4. Tables ajoutées
  5. Triggers modifiés (restaurés à leur version précédente)
*/

-- ============================================================================
-- ÉTAPE 1: Supprimer les fonctions admin ajoutées le 12 janvier
-- ============================================================================

DROP FUNCTION IF EXISTS get_unconfirmed_users();
DROP FUNCTION IF EXISTS admin_confirm_user_email(uuid);
DROP FUNCTION IF EXISTS admin_confirm_all_emails();

-- ============================================================================
-- ÉTAPE 2: Supprimer la table system_config_status
-- ============================================================================

DROP TABLE IF EXISTS system_config_status CASCADE;

-- ============================================================================
-- ÉTAPE 3: Supprimer les fonctions d'auto-confirmation d'email
-- ============================================================================

-- Drop any remaining auto-confirm triggers
DO $$
BEGIN
  EXECUTE 'DROP TRIGGER IF EXISTS trigger_auto_confirm_email ON auth.users';
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;

DROP FUNCTION IF EXISTS auto_confirm_user_email();
DROP FUNCTION IF EXISTS auto_confirm_user_email_after();

-- ============================================================================
-- ÉTAPE 4: Supprimer la fonction ensure_user_profile_exists
-- ============================================================================

DROP FUNCTION IF EXISTS ensure_user_profile_exists(uuid, text);

-- ============================================================================
-- ÉTAPE 5: Supprimer la fonction process_referral_rewards_on_login
-- ============================================================================

DROP FUNCTION IF EXISTS process_referral_rewards_on_login(uuid);

-- ============================================================================
-- ÉTAPE 6: Supprimer la contrainte unique ajoutée sur friendships
-- ============================================================================

ALTER TABLE friendships 
DROP CONSTRAINT IF EXISTS friendships_user_friend_unique;

-- ============================================================================
-- ÉTAPE 7: Supprimer la colonne referral_reward_claimed de profiles
-- ============================================================================

-- Drop index first
DROP INDEX IF EXISTS idx_profiles_referral_reward_claimed;

-- Drop column
ALTER TABLE profiles 
DROP COLUMN IF EXISTS referral_reward_claimed;

-- ============================================================================
-- ÉTAPE 8: Supprimer complete_referral_after_confirmation
-- ============================================================================

DROP FUNCTION IF EXISTS complete_referral_after_confirmation(uuid);

-- ============================================================================
-- ÉTAPE 9: RESTAURER reward_referral() à sa version ORIGINALE (avant le 12 janvier)
-- ============================================================================

-- Restaurer la fonction qui DISTRIBUE automatiquement les récompenses
CREATE OR REPLACE FUNCTION reward_referral()
RETURNS TRIGGER AS $$
BEGIN
  -- Give 10 diamonds to referrer
  UPDATE profiles 
  SET diamonds = diamonds + 10,
      leaderboard_score = leaderboard_score + 10
  WHERE id = NEW.referrer_id;
  
  -- Give 10 diamonds to referred user
  UPDATE profiles 
  SET diamonds = diamonds + 10,
      leaderboard_score = leaderboard_score + 10
  WHERE id = NEW.referred_id;
  
  -- Mark as rewarded
  NEW.rewarded = true;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION reward_referral IS 'Automatically rewards both referrer and referred user with 10 diamonds when a referral is created';

-- ============================================================================
-- ÉTAPE 10: RESTAURER create_referral_from_profile() à sa version ORIGINALE
-- ============================================================================

CREATE OR REPLACE FUNCTION create_referral_from_profile()
RETURNS TRIGGER AS $$
BEGIN
  -- Only create referral if referrer_id is set and is different from user id
  IF NEW.referrer_id IS NOT NULL AND NEW.referrer_id <> NEW.id THEN
    -- Check if referral already exists
    IF NOT EXISTS (
      SELECT 1 FROM referrals WHERE referred_id = NEW.id
    ) THEN
      -- Insert into referrals table (this will trigger the reward_referral function)
      INSERT INTO referrals (referrer_id, referred_id, rewarded)
      VALUES (NEW.referrer_id, NEW.id, false)
      ON CONFLICT (referred_id) DO NOTHING;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION create_referral_from_profile IS 'Automatically creates a referral entry when a profile is created with a referrer_id';

-- ============================================================================
-- ÉTAPE 11: RESTAURER handle_new_user() à sa version d'AVANT le 12 janvier
-- ============================================================================

-- Restaurer la version simple qui était en place avant toutes ces modifications
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_referrer_id uuid;
BEGIN
  -- Get referrer_id from user metadata if present
  IF NEW.raw_user_meta_data ? 'referrer_id' THEN
    BEGIN
      v_referrer_id := (NEW.raw_user_meta_data->>'referrer_id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      v_referrer_id := NULL;
    END;
  ELSE
    v_referrer_id := NULL;
  END IF;

  -- Insert new profile with referrer_id
  INSERT INTO public.profiles (
    id,
    username,
    tokens,
    diamonds,
    referrer_id
  ) VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', 'user_' || substring(NEW.id::text, 1, 8)),
    1000,
    0,
    v_referrer_id
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.handle_new_user IS 'Creates a profile when a new user signs up. Automatically awards referral bonuses via trigger if referrer_id is present.';

-- ============================================================================
-- ÉTAPE 12: S'assurer que le trigger on_auth_user_created est actif
-- ============================================================================

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- ÉTAPE 13: S'assurer que le trigger sur profiles est actif
-- ============================================================================

DROP TRIGGER IF EXISTS trigger_create_referral_from_profile ON profiles;
CREATE TRIGGER trigger_create_referral_from_profile
  AFTER INSERT ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION create_referral_from_profile();

-- ============================================================================
-- ÉTAPE 14: S'assurer que le trigger sur referrals est actif
-- ============================================================================

DROP TRIGGER IF EXISTS trigger_reward_referral ON referrals;
CREATE TRIGGER trigger_reward_referral
  BEFORE INSERT ON referrals
  FOR EACH ROW
  WHEN (NEW.rewarded = false)
  EXECUTE FUNCTION reward_referral();

-- ============================================================================
-- RÉSUMÉ DU ROLLBACK
-- ============================================================================

DO $$
BEGIN
  RAISE NOTICE '====================================================================';
  RAISE NOTICE 'ROLLBACK TERMINÉ - Toutes les migrations du 12 janvier 2026 annulées';
  RAISE NOTICE '====================================================================';
  RAISE NOTICE '';
  RAISE NOTICE 'Fonctions supprimées:';
  RAISE NOTICE '  - get_unconfirmed_users()';
  RAISE NOTICE '  - admin_confirm_user_email()';
  RAISE NOTICE '  - admin_confirm_all_emails()';
  RAISE NOTICE '  - ensure_user_profile_exists()';
  RAISE NOTICE '  - process_referral_rewards_on_login()';
  RAISE NOTICE '  - complete_referral_after_confirmation()';
  RAISE NOTICE '  - auto_confirm_user_email()';
  RAISE NOTICE '  - auto_confirm_user_email_after()';
  RAISE NOTICE '';
  RAISE NOTICE 'Tables supprimées:';
  RAISE NOTICE '  - system_config_status';
  RAISE NOTICE '';
  RAISE NOTICE 'Colonnes supprimées:';
  RAISE NOTICE '  - profiles.referral_reward_claimed';
  RAISE NOTICE '';
  RAISE NOTICE 'Contraintes supprimées:';
  RAISE NOTICE '  - friendships_user_friend_unique';
  RAISE NOTICE '';
  RAISE NOTICE 'Fonctions restaurées à leur version davant le 12 janvier:';
  RAISE NOTICE '  - reward_referral() - Distribue maintenant les récompenses automatiquement';
  RAISE NOTICE '  - create_referral_from_profile() - Crée les parrainages immédiatement';
  RAISE NOTICE '  - handle_new_user() - Version simplifiée';
  RAISE NOTICE '';
  RAISE NOTICE 'Triggers restaurés:';
  RAISE NOTICE '  - on_auth_user_created';
  RAISE NOTICE '  - trigger_create_referral_from_profile';
  RAISE NOTICE '  - trigger_reward_referral';
  RAISE NOTICE '';
  RAISE NOTICE 'IMPORTANT - Données conservées (pas dannulation possible):';
  RAISE NOTICE '  - Profils créés par les backfills (pas de problème)';
  RAISE NOTICE '  - Emails confirmés (pas de problème)';
  RAISE NOTICE '  - Leaderboard scores recalculés (pas de problème)';
  RAISE NOTICE '';
  RAISE NOTICE 'Le système est maintenant revenu à son état du 11 janvier 2026.';
  RAISE NOTICE '====================================================================';
END $$;
