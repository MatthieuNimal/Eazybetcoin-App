# Configuration de la confirmation d'email Supabase

## Problème résolu

La confirmation d'email provoquait une erreur car l'URL de callback n'était pas correctement configurée dans Supabase.

## Solution mise en place

1. **Page de callback créée** : `/app/auth/callback/route.ts`
   - Traite les tokens de confirmation d'email
   - Redirige vers la page de connexion avec un message de succès
   - Gère les erreurs éventuelles

2. **Page d'authentification mise à jour** : `/app/auth/page.tsx`
   - Affiche un message de succès après confirmation d'email
   - Gère les erreurs de confirmation

## Configuration requise dans Supabase

### Option 1 : Via le Dashboard Supabase (Recommandé)

1. Connecte-toi à ton [Dashboard Supabase](https://supabase.com/dashboard)

2. Sélectionne ton projet

3. Va dans **Authentication** → **URL Configuration**

4. Configure les URLs suivantes :

   **Site URL:**
   ```
   https://eazybetcoin.netlify.app
   ```

   **Redirect URLs (ajoute ces URLs):**
   ```
   https://eazybetcoin.netlify.app/auth/callback
   http://localhost:5000/auth/callback
   ```

5. Clique sur **Save**

### Option 2 : Via SQL (Alternative)

Si tu préfères configurer via SQL, exécute cette requête dans l'éditeur SQL de Supabase :

```sql
-- Configurer les URLs de redirection autorisées
UPDATE auth.config
SET redirect_urls = ARRAY[
  'https://eazybetcoin.netlify.app/auth/callback',
  'http://localhost:5000/auth/callback'
]::text[];
```

## Vérification

Pour vérifier que tout fonctionne :

1. **Inscris un nouveau compte**
   - Va sur `/auth`
   - Mode "Inscription"
   - Remplis le formulaire

2. **Vérifie ton email**
   - Tu recevras un email de confirmation
   - Clique sur le lien dans l'email

3. **Confirmation**
   - Tu seras redirigé vers `/auth/callback`
   - Puis vers `/auth` avec le message "✅ Email confirmé avec succès !"
   - Tu peux maintenant te connecter

## Template d'email (Optionnel)

Pour personnaliser l'email de confirmation :

1. Va dans **Authentication** → **Email Templates** dans Supabase
2. Sélectionne **Confirm signup**
3. Personnalise le contenu si souhaité
4. Assure-toi que l'URL de confirmation contient : `{{ .ConfirmationURL }}`

## Flux complet de confirmation

```
1. Utilisateur s'inscrit
   ↓
2. Supabase envoie un email avec lien de confirmation
   ↓
3. Utilisateur clique sur le lien
   ↓
4. Redirection vers /auth/callback avec code
   ↓
5. Échange du code contre une session
   ↓
6. Redirection vers /auth?confirmed=true
   ↓
7. Message de succès affiché
   ↓
8. Utilisateur peut se connecter
```

## Système de parrainage et confirmation d'email

**Important** : Avec la nouvelle logique de parrainage :

- Les récompenses de parrainage (10 💎 pour le filleul + 10 💎 pour le parrain) sont attribuées **uniquement à la première connexion réussie**
- Pas à l'inscription
- Pas à la confirmation d'email
- Seulement quand l'utilisateur se connecte pour la première fois après avoir confirmé son email

Ce système garantit que :
- Les récompenses ne sont données qu'aux utilisateurs qui ont vérifié leur email
- Impossible de créer de faux comptes pour farmer des récompenses
- Le système est idempotent (impossible de recevoir les récompenses deux fois)

## Dépannage

### Erreur "Email not confirmed"

Si tu vois cette erreur après avoir cliqué sur le lien de confirmation :
- Vérifie que les URLs de redirection sont bien configurées dans Supabase
- Vérifie qu'il n'y a pas de faute de frappe dans l'URL
- Essaie de te reconnecter après quelques minutes

### Le lien de confirmation ne fonctionne pas

- Vérifie que l'email n'est pas dans les spams
- Vérifie que le lien n'a pas expiré (valide 1 heure par défaut)
- Demande un nouveau lien de confirmation en réessayant de t'inscrire

### Redirection incorrecte

Si tu es redirigé vers la mauvaise page :
- Vérifie que `NEXT_PUBLIC_APP_URL` dans `.env` correspond bien à ton domaine de production
- Vérifie les URLs de redirection dans Supabase

## Pour le développement local

Si tu testes en local, assure-toi que :
- Le serveur tourne sur `http://localhost:5000`
- Les URLs de redirection incluent `http://localhost:5000/auth/callback`
- La variable `NEXT_PUBLIC_APP_URL` dans `.env` est mise à jour si nécessaire
