/*
  # Ajouter des fonctions admin pour gérer la confirmation d'email
  
  1. Fonctions créées
    - `get_unconfirmed_users` : Liste tous les utilisateurs avec email non confirmé
    - `admin_confirm_user_email` : Confirme l'email d'un utilisateur spécifique
    - `admin_confirm_all_emails` : Confirme tous les emails non confirmés
  
  2. Sécurité
    - Ces fonctions sont accessibles uniquement aux utilisateurs authentifiés (admin check à faire côté client)
*/

-- Fonction pour lister les utilisateurs avec email non confirmé
CREATE OR REPLACE FUNCTION get_unconfirmed_users()
RETURNS TABLE (
  id uuid,
  email text,
  created_at timestamptz
) 
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    u.id,
    u.email::text,
    u.created_at
  FROM auth.users u
  WHERE u.email_confirmed_at IS NULL
  ORDER BY u.created_at DESC;
END;
$$;

-- Fonction pour confirmer l'email d'un utilisateur spécifique
CREATE OR REPLACE FUNCTION admin_confirm_user_email(user_id uuid)
RETURNS boolean
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE auth.users 
  SET email_confirmed_at = NOW() 
  WHERE id = user_id 
  AND email_confirmed_at IS NULL;
  
  RETURN FOUND;
END;
$$;

-- Fonction pour confirmer tous les emails non confirmés
CREATE OR REPLACE FUNCTION admin_confirm_all_emails()
RETURNS integer
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  confirmed_count integer;
BEGIN
  UPDATE auth.users 
  SET email_confirmed_at = NOW() 
  WHERE email_confirmed_at IS NULL;
  
  GET DIAGNOSTICS confirmed_count = ROW_COUNT;
  
  RETURN confirmed_count;
END;
$$;

-- Autoriser l'exécution des fonctions aux utilisateurs authentifiés
GRANT EXECUTE ON FUNCTION get_unconfirmed_users() TO authenticated;
GRANT EXECUTE ON FUNCTION admin_confirm_user_email(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_confirm_all_emails() TO authenticated;
