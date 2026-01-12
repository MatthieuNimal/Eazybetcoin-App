-- ============================================================================
-- DIAGNOSTIC RAPIDE - Configuration Auth & Profiles
-- ============================================================================
-- Copiez-collez ces requêtes dans Supabase SQL Editor pour diagnostic rapide

-- ============================================================================
-- 1. VÉRIFIER LE TRIGGER
-- ============================================================================
SELECT
  '✅ Trigger exists: ' || trigger_name AS check_result,
  'Event: ' || event_manipulation AS event,
  'Timing: ' || action_timing AS timing,
  'Function: ' || action_statement AS function
FROM information_schema.triggers
WHERE event_object_table = 'users'
  AND event_object_schema = 'auth'
  AND trigger_name = 'on_auth_user_created';

-- Résultat attendu: 1 ligne avec trigger_name = 'on_auth_user_created'
-- Si aucun résultat: Le trigger n'existe pas → Relancer la migration

-- ============================================================================
-- 2. VÉRIFIER LA FONCTION TRIGGER
-- ============================================================================
SELECT
  pg_proc.proname AS function_name,
  pg_proc.prosecdef AS is_security_definer,
  'SECURITY DEFINER: ' || CASE WHEN pg_proc.prosecdef THEN '✅ YES' ELSE '❌ NO (PROBLÈME!)' END AS security_check
FROM pg_proc
JOIN pg_namespace ON pg_proc.pronamespace = pg_namespace.oid
WHERE pg_namespace.nspname = 'public'
  AND pg_proc.proname = 'handle_new_user';

-- Résultat attendu: is_security_definer = true
-- Si false: Le trigger n'a pas les permissions → Relancer la migration

-- ============================================================================
-- 3. VÉRIFIER RLS POLICIES SUR PROFILES
-- ============================================================================
SELECT
  policyname,
  cmd AS command,
  roles,
  CASE
    WHEN cmd = 'INSERT' AND roles::text LIKE '%authenticated%' THEN '✅ OK'
    WHEN cmd = 'SELECT' AND roles::text LIKE '%public%' THEN '✅ OK'
    WHEN cmd = 'UPDATE' AND roles::text LIKE '%authenticated%' THEN '✅ OK'
    ELSE '⚠️ Check needed'
  END AS status
FROM pg_policies
WHERE tablename = 'profiles'
ORDER BY cmd;

-- Résultat attendu: 3 policies minimum
-- - INSERT pour authenticated
-- - SELECT pour public
-- - UPDATE pour authenticated

-- ============================================================================
-- 4. COMPTER USERS vs PROFILES
-- ============================================================================
SELECT
  (SELECT COUNT(*) FROM auth.users) AS total_users,
  (SELECT COUNT(*) FROM public.profiles) AS total_profiles,
  CASE
    WHEN (SELECT COUNT(*) FROM auth.users) = (SELECT COUNT(*) FROM public.profiles)
    THEN '✅ All users have profiles'
    ELSE '❌ MISSING PROFILES: ' || ((SELECT COUNT(*) FROM auth.users) - (SELECT COUNT(*) FROM public.profiles))::text
  END AS profile_check;

-- Résultat attendu: total_users = total_profiles
-- Si différent: Des users n'ont pas de profil → Relancer le backfill

-- ============================================================================
-- 5. LISTER LES USERS SANS PROFIL
-- ============================================================================
SELECT
  u.id,
  u.email,
  u.created_at,
  u.email_confirmed_at,
  u.raw_user_meta_data->>'username' AS username_in_metadata
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = u.id
)
ORDER BY u.created_at DESC;

-- Résultat attendu: 0 lignes
-- Si des lignes: Ces users n'ont pas de profil → Créer manuellement ou attendre fallback

-- ============================================================================
-- 6. VÉRIFIER LES DERNIERS USERS CRÉÉS
-- ============================================================================
SELECT
  u.id,
  u.email,
  u.created_at,
  u.email_confirmed_at,
  u.raw_user_meta_data->>'username' AS username,
  p.username AS profile_username,
  p.tokens,
  p.diamonds,
  CASE
    WHEN p.id IS NOT NULL THEN '✅ Profile exists'
    ELSE '❌ NO PROFILE'
  END AS profile_status
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
ORDER BY u.created_at DESC
LIMIT 10;

-- Résultat: Voir les 10 derniers users et leur profil

-- ============================================================================
-- 7. TESTER LA CRÉATION DE PROFIL MANUELLEMENT (OPTIONNEL)
-- ============================================================================
-- ⚠️ ATTENTION: Ceci va créer un faux user pour tester le trigger
-- Décommentez uniquement si vous voulez tester, puis supprimez le user après

/*
-- Créer un user test
DO $$
DECLARE
  test_user_id uuid;
BEGIN
  test_user_id := gen_random_uuid();

  -- Insérer dans auth.users (déclenche le trigger)
  INSERT INTO auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_user_meta_data,
    created_at,
    updated_at,
    aud,
    role
  ) VALUES (
    test_user_id,
    '00000000-0000-0000-0000-000000000000',
    'test-trigger-' || test_user_id::text || '@example.com',
    crypt('testpassword123', gen_salt('bf')),
    now(),
    '{"username": "test_trigger_' || substring(test_user_id::text, 1, 8) || '"}'::jsonb,
    now(),
    now(),
    'authenticated',
    'authenticated'
  );

  RAISE NOTICE 'Test user created with ID: %', test_user_id;
  RAISE NOTICE 'Now checking if profile was created...';

  -- Attendre un peu pour le trigger
  PERFORM pg_sleep(1);

  -- Vérifier si le profil existe
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = test_user_id) THEN
    RAISE NOTICE '✅ SUCCESS: Profile was created by trigger!';
  ELSE
    RAISE WARNING '❌ FAILURE: Profile was NOT created by trigger!';
  END IF;

  -- Nettoyer (supprimer le user de test)
  DELETE FROM auth.users WHERE id = test_user_id;
  RAISE NOTICE 'Test user deleted';
END $$;
*/

-- ============================================================================
-- 8. VÉRIFIER LES LOGS D'ERREUR (POSTGRES)
-- ============================================================================
-- Cette requête montre les logs récents si disponibles
-- Note: Peut ne pas fonctionner sur toutes les instances Supabase

/*
SELECT *
FROM pg_stat_statements
WHERE query LIKE '%handle_new_user%'
ORDER BY calls DESC
LIMIT 10;
*/

-- ============================================================================
-- RÉSUMÉ DES VÉRIFICATIONS
-- ============================================================================
-- ✅ Query 1: Trigger existe
-- ✅ Query 2: Fonction a SECURITY DEFINER
-- ✅ Query 3: RLS policies OK
-- ✅ Query 4: Tous les users ont un profil
-- ✅ Query 5: Aucun user sans profil
-- ✅ Query 6: Derniers users ont tous un profil
-- ✅ Query 7: Test manuel (optionnel)

-- Si toutes les vérifications passent, le système est OK côté DB
-- Si l'inscription échoue encore, c'est un problème de configuration Supabase Auth
-- Voir AUTH_SIGNUP_DIAGNOSTIC.md pour plus de détails
