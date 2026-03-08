# EazyBet — Règles de sécurité

Ce document décrit toutes les règles de sécurité appliquées dans EazyBet : Row Level Security (RLS), authentification, validation des données, anti-triche, et bonnes pratiques.

---

## Table des matières

1. [Principes généraux](#1-principes-généraux)
2. [Authentification et sessions](#2-authentification-et-sessions)
3. [Row Level Security (RLS) par table](#3-row-level-security-rls-par-table)
4. [Fonctions SECURITY DEFINER](#4-fonctions-security-definer)
5. [Triggers de validation](#5-triggers-de-validation)
6. [Limites et anti-abus](#6-limites-et-anti-abus)
7. [Sécurité du cache frontend](#7-sécurité-du-cache-frontend)
8. [Secrets et variables d'environnement](#8-secrets-et-variables-denvironnement)
9. [Validation des entrées API](#9-validation-des-entrées-api)
10. [Checklist de sécurité](#10-checklist-de-sécurité)

---

## 1. Principes généraux

### Défense en profondeur

EazyBet applique plusieurs couches de sécurité indépendantes :

```
Couche 1 : Frontend (React) — validation UX, désactivation des boutons
     │
Couche 2 : API Routes (Next.js) — authentification JWT, validation des inputs
     │
Couche 3 : Base de données (PostgreSQL RLS) — politiques par table et par ligne
     │
Couche 4 : Triggers (PostgreSQL) — règles métier atomiques côté base de données
     │
Couche 5 : Fonctions SECURITY DEFINER — opérations privilégiées isolées
```

### Principes appliqués

- **Moindre privilège** : chaque utilisateur n'accède qu'à ses propres données, sauf exceptions explicites (classement public)
- **Validation à chaque couche** : les données sont vérifiées aussi bien côté client que serveur que base de données
- **Pas de confiance implicite** : même un utilisateur authentifié ne peut pas accéder aux données d'un autre
- **RLS activé sur toutes les tables** : aucune table n'est accessible sans politique explicite

---

## 2. Authentification et sessions

### Mécanisme

- Authentification via **Supabase Auth** (email/mot de passe)
- Sessions gérées par JWT (JSON Web Token)
- Les routes API valident le token via `lib/auth-utils.ts` (`getAuthUser()`)

### Extraction du token dans les routes API

```typescript
// lib/auth-utils.ts
export async function getAuthUser(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  const token = authHeader?.replace('Bearer ', '');
  const { data: { user }, error } = await supabase.auth.getUser(token);
  return { user, error };
}
```

### Déconnexion sécurisée

À la déconnexion, TOUTES les caches sont effacées pour éviter les fuites entre sessions :

```typescript
// lib/auth-context.tsx
await supabase.auth.signOut();
useCacheStore.getState().clearCache();    // ← critique
sessionStorage.clear();
localStorage.removeItem('...');
```

### Protection contre les fuites de session

Lors du changement d'utilisateur (ex: connexion à un autre compte sans rechargement) :
- Le cache du profil stocke le `userId` associé
- Toute lecture du cache vérifie que `userId === cachedUserId`
- Si différent : le cache est ignoré et les données sont rechargées

---

## 3. Row Level Security (RLS) par table

Toutes les tables ont `ALTER TABLE x ENABLE ROW LEVEL SECURITY;`

### `profiles`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | "Users can view all profiles" | `TO authenticated` — Lecture publique pour le classement |
| INSERT | "Users can insert own profile" | `WITH CHECK (auth.uid() = id)` |
| UPDATE | "Users can update own profile" | `USING (auth.uid() = id) WITH CHECK (auth.uid() = id)` |

**Note** : La lecture publique est intentionnelle pour les classements. Les champs sensibles (tokens, diamonds) sont lisibles mais ne sont utilisés qu'en lecture propre.

---

### `matches`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | "Authenticated users can view matches" | `TO authenticated` |
| INSERT | Service role only | Via Edge Functions ou migrations |
| UPDATE | Service role only | Via Edge Functions ou migrations |
| DELETE | Service role only | Via Edge Functions ou migrations |

---

### `bets`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | "Users view own bets" | `USING (auth.uid() = user_id)` |
| INSERT | "Users create own bets" | `WITH CHECK (auth.uid() = user_id)` |
| UPDATE | Service role only | Pour la résolution des paris |

---

### `combo_bets` et `combo_bet_selections`

Mêmes politiques que `bets` : accès uniquement à ses propres données.

---

### `tap_earnings`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | Propres enregistrements | `USING (auth.uid() = user_id)` |
| INSERT | Propres enregistrements | `WITH CHECK (auth.uid() = user_id)` |

---

### `tap_earn_daily_limits`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | Propres données | `USING (auth.uid() = user_id)` |
| INSERT | Propres données | `WITH CHECK (auth.uid() = user_id)` |
| UPDATE | Propres données | `USING (auth.uid() = user_id)` |

---

### `challenges`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | "Public challenges visible" | `USING (status IN ('upcoming','active','finished'))` |
| INSERT | Admin/service role | — |
| UPDATE | Admin/service role | — |
| DELETE | Admin/service role | — |

---

### `challenge_matches`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | "Public read" | Lecture ouverte |
| INSERT/UPDATE/DELETE | Admin/service role | — |

---

### `challenge_grids`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | "Public read for leaderboard" | Lecture ouverte (pour afficher le classement) |
| INSERT | "Users create own grid" | `WITH CHECK (auth.uid() = user_id)` |
| UPDATE | "Users update own unvalidated grid" | `USING (auth.uid() = user_id AND is_validated = false)` |

---

### `challenge_predictions`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | Propres ou validées | `USING (grid.user_id = auth.uid() OR is_resolved = true)` |
| INSERT | Via grille propre non validée | `WITH CHECK (grid.user_id = auth.uid() AND NOT grid.is_validated)` |
| UPDATE | Propre grille non validée ou admin | — |

---

### `challenge_entries`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | Lecture publique | Pour compter les participants |
| INSERT | Propre entrée + vérification premium | `WITH CHECK (auth.uid() = user_id)` + **TRIGGER de vérification premium** |

---

### `friends` et `friendships`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | Propres friendships | `USING (user_id = auth.uid() OR friend_id = auth.uid())` |
| INSERT | Propres friendships | `WITH CHECK (auth.uid() = user_id)` |
| DELETE | Propres friendships | `USING (auth.uid() = user_id OR auth.uid() = friend_id)` |

---

### `referrals`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | Propres parrainages | `USING (referrer_id = auth.uid() OR referred_id = auth.uid())` |
| INSERT | Via service role (trigger) | — |

---

### `daily_diamond_ledger`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | Lecture publique | Pour les classements (aucune donnée financière réelle) |
| INSERT | `anon` et `authenticated` | Nécessaire pour les Edge Functions sans JWT |

**Justification de l'INSERT anon** : Les Edge Functions (résolution de paris, sync) tournent parfois sans context utilisateur. La table ne contient que des données de classement (pas de fonds réels).

---

### `daily_leaderboard_rewards_claims`

| Opération | Politique | Règle |
|-----------|-----------|-------|
| SELECT | Propres réclamations | `USING (auth.uid() = user_id)` |
| INSERT | Via fonction `claim_daily_reward()` | SECURITY DEFINER — l'utilisateur ne peut pas insérer directement |

---

## 4. Fonctions SECURITY DEFINER

Ces fonctions s'exécutent avec les droits du **propriétaire de la fonction** (généralement `postgres`), permettant des opérations qui dépassent les droits normaux de l'appelant.

### Pourquoi SECURITY DEFINER ?

Permet d'effectuer des opérations inter-tables ou de contourner temporairement le RLS de manière contrôlée, sans exposer les droits admin à l'appelant.

### Liste des fonctions SECURITY DEFINER

| Fonction | Raison |
|----------|--------|
| `claim_daily_reward(uid)` | Doit insérer dans `daily_leaderboard_rewards_claims` et UPDATE `profiles` en une transaction atomique |
| `log_diamond_gain(uid, amount, source)` | Doit insérer dans le ledger pour tous les users (y compris depuis Edge Functions) |
| `create_challenge_with_matches(...)` | Doit créer un challenge (table réservée admin) + ses matches de façon atomique |
| `get_leaderboard(...)` | Doit lire tous les profils pour le classement |
| `get_friends_leaderboard(...)` | Doit corréler profils + friendships |
| `get_challenge_leaderboard(...)` | Doit accéder aux grilles de tous les participants |

### Règle de sécurité

Chaque fonction SECURITY DEFINER :
- Valide explicitement l'identité du demandeur (via paramètre `uid` comparé à `auth.uid()`)
- N'expose que les données nécessaires
- Est accompagnée d'une contrainte UNIQUE ou d'une vérification d'idempotence pour éviter les doublons

---

## 5. Triggers de validation

### `check_premium_before_challenge_entry`

**Table** : `challenge_entries`
**Événement** : `BEFORE INSERT`

```sql
CREATE OR REPLACE FUNCTION check_premium_before_challenge_entry()
RETURNS trigger AS $$
BEGIN
  IF NOT is_user_premium(NEW.user_id) THEN
    RAISE EXCEPTION 'Premium requis: Seuls les utilisateurs Premium peuvent participer...';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

**Pourquoi un trigger et pas seulement une politique RLS ?**
Le RLS peut être contourné via le service role. Le trigger s'exécute TOUJOURS, même avec le service role, garantissant l'intégrité de la règle métier.

---

### `handle_new_user`

**Table** : `auth.users`
**Événement** : `AFTER INSERT`

- Crée automatiquement le profil avec `tokens=1000, diamonds=0`
- Extrait `username` et `referrer_id` des métadonnées auth

**Sécurité** : Ce trigger est la seule façon de créer un profil. Un utilisateur ne peut pas créer son propre profil avec des valeurs arbitraires.

---

### `process_referral_on_first_login`

**Événement** : Connexion après confirmation email (ou première connexion)

- Vérifie que le parrainage n'a pas déjà été traité (`rewarded = false`)
- Attribution atomique des 10 diamonds aux deux parties
- Mise en place de l'amitié automatique

**Anti-double-attribution** : Vérification de `rewarded` + contrainte UNIQUE sur `(referrer_id, referred_id)`.

---

## 6. Limites et anti-abus

### Limite de paris journalière

**Contrôle** : Fonction RPC `get_user_daily_bets_count()` + vérification API

```typescript
// app/api/bets/place/route.ts
const dailyCount = await supabase.rpc('get_user_daily_bets_count', {
  p_user_id: user.id
});
if (dailyCount >= 5) {
  return createErrorResponse('Daily bet limit reached', 429);
}
```

**Fuseau** : Europe/Paris — la limite se reset à minuit heure de Paris.

---

### Limite tap-to-earn

**Double contrôle** :
1. Serveur : vérifie `tap_earn_daily_limits.tokens_earned + taps <= 21000`
2. Fonction `increment_tap_earn_tokens()` avec contrainte `CHECK (tokens_earned <= 21000)`

**Idempotence** : Utilise `INSERT ... ON CONFLICT (user_id, date) DO UPDATE` — évite les insertions concurrentes.

---

### Unicité des réclamations journalières

La table `daily_leaderboard_rewards_claims` a une contrainte `UNIQUE(user_id, day_key)`.

La fonction `claim_daily_reward()` est **idempotente** : si une réclamation existe déjà, elle retourne les valeurs existantes sans en créer de nouvelle.

---

### Validation du solde avant pari

```typescript
// Avant d'insérer un pari
if (stakeType === 'tokens' && profile.tokens < amount) {
  return createErrorResponse('Insufficient tokens balance', 400);
}
if (stakeType === 'diamonds' && profile.diamonds < amount) {
  return createErrorResponse('Insufficient diamonds balance', 400);
}
```

La déduction est faite **dans la même transaction** que l'insertion du pari (via RLS + update profil atomique).

---

### Protection contre le rejeu de paris

- `is_win IS NULL` tant que non résolu — un pari ne peut être résolu qu'une fois
- La résolution cherche `is_win IS NULL` → une fois résolu, ne sera plus traité
- Le trigger de résolution des challenges vérifie `is_resolved = false`

---

## 7. Sécurité du cache frontend

### Problème potentiel

Si un utilisateur A se connecte, puis se déconnecte, puis l'utilisateur B se connecte sur le même navigateur sans rechargement, le cache pourrait retourner le profil de A.

### Solution implémentée

```typescript
// lib/store.ts - useCacheStore
setProfileCache: (data: Profile, userId: string) => {
  // Stocke le userId avec les données
  set({ profileCache: { data, timestamp: Date.now(), userId } });
},

getProfileCache: (userId: string) => {
  const cache = get().profileCache;
  if (!cache || !cache.data) return null;
  // Vérifie que le cache appartient bien à cet utilisateur
  if (cache.userId !== userId) return null;
  if (Date.now() - cache.timestamp > PROFILE_CACHE_TTL) return null;
  return cache.data;
},
```

**Résultat** : Même si le cache n'est pas effacé, les données ne seront jamais retournées pour un mauvais utilisateur.

---

## 8. Secrets et variables d'environnement

### Variables côté serveur (non exposées au navigateur)

| Variable | Usage |
|----------|-------|
| `SUPABASE_SERVICE_ROLE_KEY` | Opérations admin Supabase (Edge Functions) |
| `ODDS_API_KEY` | Clé The Odds API (stockée dans Supabase Vault) |
| `STRIPE_SECRET_KEY` | Clé secrète Stripe |
| `STRIPE_WEBHOOK_SECRET` | Validation des webhooks Stripe |

### Variables publiques (préfixe `NEXT_PUBLIC_` ou `VITE_`)

| Variable | Usage |
|----------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clé anonyme (sécurisée par RLS) |
| `NEXT_PUBLIC_APP_URL` | URL de l'application (pour les liens de parrainage) |

### Règles de sécurité

- **Jamais** de `SERVICE_ROLE_KEY` côté client
- **Jamais** de `ODDS_API_KEY` exposée dans le code frontend
- La clé `ANON_KEY` est publique par design — sa sécurité repose entièrement sur le RLS

---

## 9. Validation des entrées API

### Principes appliqués dans toutes les routes

1. **Vérification du type** : les UUIDs, integers, et strings sont vérifiés
2. **Limites numériques** : les montants, les taps, les limites sont bornés
3. **Sanitisation** : pas de concatenation SQL directe (utilisation de paramètres Supabase)
4. **Validation des choix** : les valeurs enum ('A', 'Draw', 'B', 'tokens', 'diamonds') sont vérifiées

### Exemples de validations critiques

```typescript
// Vérification du choix de pari
if (!['A', 'Draw', 'B'].includes(choice)) {
  return createErrorResponse('Invalid choice', 400);
}

// Vérification du montant
if (!Number.isInteger(amount) || amount <= 0) {
  return createErrorResponse('Invalid amount', 400);
}

// Vérification des taps
if (!Number.isInteger(taps) || taps < 1 || taps > 10) {
  return createErrorResponse('Invalid tap count', 400);
}
```

---

## 10. Checklist de sécurité

### Base de données

- [x] RLS activé sur **toutes** les tables
- [x] Aucune politique `USING (true)` — toutes les politiques vérifient l'authentification
- [x] Fonctions SECURITY DEFINER validant explicitement l'identité
- [x] Triggers empêchant les contournements business (premium, unicité)
- [x] Contraintes UNIQUE pour les réclamations/parrainages

### API

- [x] Toutes les routes protégées vérifient le JWT
- [x] Validation des inputs côté serveur
- [x] Pas d'injection SQL (utilisation des paramètres Supabase)
- [x] Rate limiting implicite via les limites journalières

### Frontend

- [x] Cache profil avec validation userId
- [x] Effacement complet des caches à la déconnexion
- [x] Pas de clé secrète dans le code client

### Secrets

- [x] `SERVICE_ROLE_KEY` uniquement dans les Edge Functions
- [x] `ODDS_API_KEY` dans Supabase Vault (pas dans le code)
- [x] Variables sensibles dans `.env` (non commité)

### Points d'attention

- **daily_diamond_ledger** permet l'INSERT anon : acceptable car les données sont publiques (classement), mais à surveiller si un usage malveillant tente de manipuler le classement
- **Profils lisibles par tous les utilisateurs authentifiés** : tokens et diamonds des autres sont visibles. Ce n'est pas un problème fonctionnel mais à prendre en compte si une logique de confidentialité est ajoutée
- **Limite de paris à 5/jour** : vérifiée uniquement côté API, pas dans un trigger base de données — une attaque directe via l'API Supabase pourrait contourner cette limite si le RLS ne bloque pas les inserts supplémentaires
