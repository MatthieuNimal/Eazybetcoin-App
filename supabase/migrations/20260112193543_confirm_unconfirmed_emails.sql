/*
  # Confirmer automatiquement les emails non confirmés
  
  Cette migration confirme tous les emails des utilisateurs qui ne sont pas encore confirmés,
  afin qu'ils puissent se connecter immédiatement sans attendre l'email de confirmation.
  
  ATTENTION: Cette approche doit être utilisée UNIQUEMENT pour le développement ou les tests.
  En production, il est fortement recommandé d'utiliser la confirmation par email pour la sécurité.
*/

-- Confirmer tous les emails non confirmés
UPDATE auth.users 
SET email_confirmed_at = NOW() 
WHERE email_confirmed_at IS NULL;

-- Afficher le nombre de comptes confirmés
DO $$
DECLARE
  confirmed_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO confirmed_count 
  FROM auth.users 
  WHERE email_confirmed_at IS NOT NULL;
  
  RAISE NOTICE 'Nombre total de comptes avec email confirmé: %', confirmed_count;
END $$;
