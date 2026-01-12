# Diagnostic d'Inscription - Guide de Dépannage

## Modifications Effectuées

### 1. Logs Détaillés Ajoutés
- **Fichier**: `lib/auth-context.tsx` - fonction `signUp()`
- **Logs ajoutés**:
  - Début/fin du processus d'inscription
  - Vérification du username
  - Appel à Supabase Auth
  - Réponse complète de Supabase (user, session, confirmation email)
  - Vérification et création du profil

### 2. Fallback de Création de Profil
- **Problème résolu**: Si le trigger `handle_new_user` échoue silencieusement
- **Solution**: Création manuelle du profil après 2 secondes si absent
- **Valeurs par défaut**:
  - tokens: 1000
  - diamonds: 10
  - daily_bet_tickets: 5

### 3. EmailRedirectTo Ajouté Partout
- **Context Auth** (`lib/auth-context.tsx`): ✅ Ajouté
- **API Route** (`app/api/auth/register/route.ts`): ✅ Ajouté
- **URL**: `https://eazybetcoin.netlify.app/auth/callback` ou origin dynamique

### 4. Route Callback Email
- **Fichier**: `app/auth/callback/route.ts` ✅ Créé
- **Fonction**: Échange le code de confirmation contre une session
- **Redirection**: `/auth?confirmed=true` en cas de succès

---

## Diagnostic à Effectuer

### Étape 1: Tester l'Inscription en Local/Prod

1. **Ouvrir la console navigateur** (F12 → Console)
2. **Aller sur** `/auth`
3. **Créer un compte** avec un email test
4. **Observer les logs dans la console**:

#### Logs Attendus (succès):
```
[signUp] ===== START SIGNUP =====
[signUp] Email: test@example.com
[signUp] Username: testuser
[signUp] Has referrerId: false
[signUp] Checking if username exists...
[signUp] Username available, proceeding...
[signUp] Redirect URL: https://eazybetcoin.netlify.app/auth/callback
[signUp] Metadata: {username: "testuser"}
[signUp] Calling supabase.auth.signUp...
[signUp] Supabase response received
[signUp] Error: none
[signUp] User created: true
[signUp] User ID: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
[signUp] Session: false (si confirmation requise) ou true (si auto-confirmé)
[signUp] User email confirmed: no (si confirmation requise) ou yes
[signUp] User created successfully, waiting 2s for trigger...
[signUp] Checking if profile was created by trigger...
[signUp] Profile exists (created by trigger)
[signUp] Fetching complete profile for user: ...
[signUp] ===== SIGNUP COMPLETE =====
```

#### Logs d'Erreur Possibles:

**A. Aucun user créé**:
```
[signUp] Error: <MESSAGE D'ERREUR>
[signUp] No user in response data!
```
→ **Cause**: Problème Supabase Auth (voir Étape 2)

**B. User créé mais pas de profil**:
```
[signUp] Profile NOT created by trigger, creating fallback profile...
[signUp] Fallback profile created successfully
```
→ **OK**: Le fallback a fonctionné, l'utilisateur peut se connecter

**C. User créé, fallback échoue**:
```
[signUp] Fallback profile creation failed: ...
```
→ **Cause**: Problème RLS ou permissions (voir Étape 3)

---

### Étape 2: Vérifier Configuration Supabase Auth

#### Dans le Dashboard Supabase:

1. **Aller dans**: Authentication → Providers
   - ✅ **Email** doit être activé (toggle ON)
   - Vérifier qu'il n'y a pas de message d'erreur

2. **Aller dans**: Authentication → Settings

   **A. Email Templates**:
   - ✅ Vérifier que le template "Confirm signup" existe
   - ✅ Vérifier que `{{ .ConfirmationURL }}` est présent dans le template

   **B. Auth URL Configuration**:
   - **Site URL**: `https://eazybetcoin.netlify.app` ou votre domaine
   - **Redirect URLs**: DOIT contenir:
     ```
     https://eazybetcoin.netlify.app/auth/callback
     https://eazybetcoin.netlify.app/*
     ```
     Si vous testez en local, ajoutez aussi:
     ```
     http://localhost:5000/auth/callback
     http://localhost:5000/*
     ```

   **C. Email Auth**:
   - **Enable email confirmations**: Cochez ou décochez selon votre choix
     - Si **coché**: L'utilisateur DOIT confirmer son email avant de se connecter
     - Si **décoché**: L'utilisateur peut se connecter immédiatement
   - **Secure email change**: Recommandé ON

3. **Aller dans**: Settings → API
   - Copier `NEXT_PUBLIC_SUPABASE_URL`
   - Copier `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - Vérifier que ces valeurs sont dans `.env`

4. **Vérifier les Logs**:
   - Aller dans: Logs → Auth Logs
   - Chercher des erreurs récentes après une tentative d'inscription
   - Messages d'erreur courants:
     - "Rate limit exceeded" → Trop de tentatives, attendre 1h
     - "Email not configured" → Provider email désactivé
     - "Invalid redirect URL" → URL callback non autorisée

---

### Étape 3: Vérifier Trigger et RLS

#### Vérifier le Trigger:

Exécuter dans SQL Editor:

```sql
-- Vérifier que le trigger existe
SELECT
  trigger_name,
  event_manipulation,
  action_timing,
  action_statement
FROM information_schema.triggers
WHERE event_object_table = 'users'
  AND event_object_schema = 'auth';
```

**Résultat attendu**:
- `trigger_name`: `on_auth_user_created`
- `event_manipulation`: `INSERT`
- `action_timing`: `AFTER`
- `action_statement`: `EXECUTE FUNCTION handle_new_user()`

#### Vérifier les Policies RLS:

```sql
-- Vérifier les policies sur profiles
SELECT
  policyname,
  cmd,
  roles,
  qual
FROM pg_policies
WHERE tablename = 'profiles';
```

**Résultat attendu**:
- Policy INSERT pour `authenticated` avec `auth.uid() = id`
- Policy SELECT pour `public` (pour leaderboard)
- Policy UPDATE pour `authenticated` avec `auth.uid() = id`

#### Tester le Trigger Manuellement:

```sql
-- Créer un user test pour voir si le trigger marche
-- ATTENTION: Ceci crée un user factice dans auth.users
-- À utiliser UNIQUEMENT pour debug, puis supprimer le user

-- 1. Insérer un user test
INSERT INTO auth.users (
  id,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_user_meta_data,
  created_at,
  updated_at
) VALUES (
  gen_random_uuid(),
  'test-trigger@example.com',
  crypt('testpassword123', gen_salt('bf')),
  now(),
  '{"username": "test_trigger_user"}'::jsonb,
  now(),
  now()
);

-- 2. Vérifier que le profil a été créé
SELECT * FROM profiles
WHERE username = 'test_trigger_user';

-- 3. Nettoyer (supprimer le user de test)
DELETE FROM auth.users WHERE email = 'test-trigger@example.com';
```

---

### Étape 4: Vérifier l'Email

#### Si Confirmation Email Activée:

1. **Vérifier dans Supabase Dashboard**:
   - Aller dans: Authentication → Users
   - Chercher l'email de test
   - Statut doit être "Waiting for verification" ou "Confirmed"

2. **Vérifier les Logs Email**:
   - Aller dans: Logs → Edge Functions
   - Chercher des erreurs d'envoi d'email

3. **Tester l'email manuellement**:
   - Utiliser un vrai email (Gmail, etc.)
   - Vérifier spam/courrier indésirable
   - Attendre jusqu'à 5 minutes

#### Si Pas d'Email Reçu:

**Causes possibles**:
1. **Email provider désactivé** → Activer dans Auth → Providers
2. **SMTP non configuré** → Utiliser le SMTP par défaut de Supabase (déjà actif)
3. **Rate limit** → Attendre 1 heure
4. **Email bloqué** → Vérifier spam ou utiliser autre email

---

## Tests de Validation

### Test 1: Inscription Nouveau Compte

```
✅ Aller sur /auth
✅ Remplir: email, password, username
✅ Cliquer "S'inscrire"
✅ Observer console: logs [signUp] apparaissent
✅ Si confirmation requise: message "Vérifiez votre email"
✅ Si auto-confirmé: redirection vers / (accueil)
```

### Test 2: Vérifier User Créé

```sql
-- Dans Supabase SQL Editor
SELECT
  id,
  email,
  email_confirmed_at,
  created_at,
  raw_user_meta_data->>'username' as username
FROM auth.users
ORDER BY created_at DESC
LIMIT 5;
```

**Résultat attendu**: Le dernier user créé apparaît

### Test 3: Vérifier Profil Créé

```sql
SELECT
  id,
  username,
  tokens,
  diamonds,
  created_at
FROM profiles
ORDER BY created_at DESC
LIMIT 5;
```

**Résultat attendu**: Le profil correspondant existe avec tokens=1000, diamonds=10

### Test 4: Confirmation Email (si activée)

```
✅ Recevoir l'email de confirmation
✅ Cliquer sur le lien dans l'email
✅ Redirection vers /auth/callback
✅ Puis redirection vers /auth?confirmed=true
✅ Message "Email confirmé ! Vous pouvez maintenant vous connecter."
✅ Se connecter avec email/password
✅ Redirection vers / (accueil)
✅ Profil chargé correctement
```

---

## Solutions aux Problèmes Courants

### Problème: "No user in response data"

**Causes**:
1. Email provider désactivé
2. Rate limit atteint
3. Redirect URL invalide

**Solutions**:
- Vérifier Auth → Providers → Email activé
- Attendre 1h si rate limit
- Ajouter URL callback dans Redirect URLs

### Problème: User créé mais pas de profil

**Causes**:
1. Trigger échoue silencieusement
2. RLS bloque l'insertion

**Solutions**:
- ✅ **Déjà corrigé**: Le fallback crée le profil automatiquement
- Vérifier les logs dans console: doit afficher "Fallback profile created"

### Problème: Email de confirmation non reçu

**Causes**:
1. Provider email désactivé
2. Template email manquant
3. SMTP non configuré
4. Email dans spam

**Solutions**:
- Activer provider email dans Supabase
- Vérifier template "Confirm signup" existe
- Vérifier dossier spam
- Utiliser un autre email (Gmail recommandé pour test)

### Problème: "Invalid redirect URL"

**Cause**: URL callback non dans la liste autorisée

**Solution**:
```
Aller dans: Authentication → URL Configuration
Ajouter dans "Redirect URLs":
  https://eazybetcoin.netlify.app/auth/callback
  https://eazybetcoin.netlify.app/*
```

---

## Variables d'Environnement Requises

Vérifier dans `.env`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...
NEXT_PUBLIC_APP_URL=https://eazybetcoin.netlify.app
```

**Important**: `NEXT_PUBLIC_APP_URL` est utilisé pour construire l'URL callback.

---

## Résumé des Corrections Apportées

✅ **Logs détaillés** ajoutés dans `signUp()` pour debugging
✅ **Fallback de création de profil** si trigger échoue
✅ **emailRedirectTo** ajouté dans Context Auth et API Route
✅ **Route callback** créée pour gérer confirmation email
✅ **Gestion d'erreurs** améliorée avec messages clairs
✅ **Trigger robuste** avec logs et gestion d'erreurs

---

## Prochaines Étapes

1. **Tester en local** avec logs console
2. **Identifier l'erreur exacte** dans les logs
3. **Vérifier config Supabase** si pas de user créé
4. **Tester avec email réel** pour voir confirmation
5. **Rapporter l'erreur exacte** trouvée dans les logs console

Le système est maintenant **beaucoup plus robuste** avec :
- Logs complets pour diagnostiquer
- Fallback automatique si trigger échoue
- Gestion d'erreurs claire
- Support confirmation email complet
