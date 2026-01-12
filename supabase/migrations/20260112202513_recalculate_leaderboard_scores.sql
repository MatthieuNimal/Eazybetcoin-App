/*
  # Recalculer les scores du classement
  
  Cette migration met à jour les leaderboard_scores pour qu'ils correspondent
  aux diamants actuels de chaque utilisateur.
  
  Problème identifié:
  - Certains comptes (lucsky, Padre, Madre) ont 10 diamants mais leaderboard_score = 0
  - Le classement n'affiche donc pas correctement leur position
  
  Solution:
  - Recalculer leaderboard_score = diamonds pour tous les utilisateurs
  - Garantit que le classement reflète les diamants actuels
*/

-- Mettre à jour tous les leaderboard_scores pour qu'ils correspondent aux diamants
UPDATE profiles 
SET leaderboard_score = diamonds
WHERE leaderboard_score != diamonds;

-- Log le nombre de comptes mis à jour
DO $$
DECLARE
  updated_count INTEGER;
BEGIN
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RAISE NOTICE 'Nombre de comptes avec leaderboard_score mis à jour: %', updated_count;
END $$;

-- Vérifier qu'il n'y a plus de désalignement
DO $$
DECLARE
  misaligned_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO misaligned_count
  FROM profiles
  WHERE leaderboard_score != diamonds;
  
  IF misaligned_count > 0 THEN
    RAISE WARNING 'Il reste % comptes avec leaderboard_score désaligné', misaligned_count;
  ELSE
    RAISE NOTICE 'Tous les leaderboard_scores sont maintenant alignés avec les diamants';
  END IF;
END $$;
