# Correctif 401 Unauthorized - API Daily Rewards

## Problème

L'API `/api/daily-reward/status` renvoyait systématiquement une erreur **401 Unauthorized** alors que l'utilisateur était authentifié dans l'application. Cela empêchait l'affichage des récompenses même pour les utilisateurs #1 du classement d'hier.

**Symptômes :**
- "Champion d'hier : Mat33 +62 diamants" ✅ (le classement fonctionne)
- "Récompense d'hier" affichait "Erreur API (401)" ❌
- Debug montrait `day_key=N/A | rank=N/A` ❌
- Les cookies de session n'étaient pas lus côté serveur

## Cause racine

Le client Supabase utilisé dans les API routes Next.js (`getSupabaseClient()`) ne lisait pas les cookies de session. Il utilisait une configuration basique qui ne peut pas accéder aux cookies de requête, ce qui empêchait l'authentification de fonctionner.

**Problème technique :**
```typescript
// ❌ Ancien code - ne lit pas les cookies
const supabase = getSupabaseClient();
const { data: { user } } = await supabase.auth.getUser();
// user est toujours null car pas de session dans les cookies
```

## Solution implémentée

### 1. Création d'un client Supabase spécifique pour les route handlers

**Nouveau fichier :** `lib/supabase-server.ts`

Ce fichier utilise `@supabase/ssr` avec `next/headers` pour lire les cookies de session :

```typescript
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export function createRouteHandlerClient(): SupabaseClient {
  const cookieStore = cookies();

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      get(name: string) {
        return cookieStore.get(name)?.value;
      },
      set(name: string, value: string, options: any) {
        try {
          cookieStore.set(name, value, options);
        } catch (error) {}
      },
      remove(name: string, options: any) {
        try {
          cookieStore.set(name, '', { ...options, maxAge: 0 });
        } catch (error) {}
      },
    },
  });
}
```

**Pourquoi un fichier séparé ?**
- `next/headers` ne peut être importé que dans les Server Components
- Le fichier original `supabase-client.ts` est aussi utilisé par des Client Components
- Séparation = éviter l'erreur "You're importing a component that needs next/headers"

### 2. Installation du package nécessaire

```bash
npm install @supabase/ssr
```

### 3. Mise à jour des endpoints API

#### `/api/daily-reward/status/route.ts`

**Changements principaux :**

1. Import du nouveau client :
```typescript
import { createRouteHandlerClient } from '@/lib/supabase-server';
```

2. Utilisation dans la route :
```typescript
const supabase = createRouteHandlerClient();
const { data: { user }, error: authError } = await supabase.auth.getUser();
// ✅ Maintenant user contient la session depuis les cookies
```

3. Amélioration des réponses d'erreur :
- Ajout de `day_key` dans tous les retours (jamais N/A)
- Ajout de `auth: true/false` pour indiquer l'état d'authentification
- Ajout de `error_code` pour diagnostiquer le problème
- Logs détaillés avec préfixe `[DAILY_REWARD_STATUS]`

**Exemple de réponse en cas d'erreur 401 :**
```json
{
  "status": "not_eligible",
  "rank": null,
  "reward_tokens": 0,
  "day_key": "2026-01-14",
  "auth": false,
  "error_code": "UNAUTHORIZED",
  "message": "Non authentifié",
  "error": "No user found"
}
```

#### `/api/daily-reward/claim/route.ts`

Mêmes modifications :
- Import de `createRouteHandlerClient`
- Gestion d'erreur améliorée avec `error_code`
- Logs avec préfixe `[DAILY_REWARD_CLAIM]`

### 4. Mise à jour du frontend

#### `components/daily-leaderboard-modal.tsx`

**Ajout de `credentials: 'include'` dans les fetch :**

```typescript
// Avant
const response = await fetch('/api/daily-reward/status');

// Après
const response = await fetch('/api/daily-reward/status', {
  credentials: 'include',
  headers: {
    'Content-Type': 'application/json',
  },
});
```

**Pourquoi ?**
- Assure que les cookies de session sont envoyés avec la requête
- Standard pour les requêtes cross-origin ou same-origin avec authentification

**Gestion des erreurs améliorée :**

```typescript
if (response.status === 401) {
  setRewardStatus({
    status: 'not_eligible',
    rank: null,
    reward_tokens: 0,
    day_key: data.day_key,
    message: `Erreur d'authentification (401) - ${data.error_code || 'UNAUTHORIZED'}`,
  });
} else {
  setRewardStatus({
    status: 'not_eligible',
    rank: null,
    reward_tokens: 0,
    day_key: data.day_key,
    message: `Erreur ${data.error_code || 'API'} (${response.status})`,
  });
}
```

**Bénéfice :**
- Distinction claire entre erreur d'auth (401) et autres erreurs (500, etc.)
- Affichage du `day_key` même en cas d'erreur
- Message clair avec l'error_code

## Résumé des fichiers modifiés

### Nouveaux fichiers
- `lib/supabase-server.ts` - Client Supabase pour les route handlers avec cookies

### Fichiers modifiés
- `lib/supabase-client.ts` - Suppression de `createRouteHandlerClient` (déplacé)
- `app/api/daily-reward/status/route.ts` - Utilisation du nouveau client + logs
- `app/api/daily-reward/claim/route.ts` - Utilisation du nouveau client + logs
- `components/daily-leaderboard-modal.tsx` - Ajout de `credentials: 'include'`
- `package.json` - Ajout de `@supabase/ssr`

## Validation

### ✅ Résultats attendus

1. **Plus aucun 401** pour un utilisateur connecté
2. **`day_key` toujours présent** dans les réponses (format `YYYY-MM-DD`)
3. **`auth: true`** dans les réponses pour un utilisateur authentifié
4. **Affichage correct des récompenses :**
   - Rang d'hier (#1, #2, etc.)
   - Récompense en jetons (2000, 1200, 600, 250, 100)
   - Bouton "Réclamer" si éligible
   - "Déjà réclamée" si déjà réclamé

### Comment tester

1. **Se connecter à l'application** (Mat33 ou autre compte)
2. **Ouvrir la modale "Classement journalier"**
3. **Vérifier l'onglet "Aujourd'hui" > section "Récompense d'hier" :**
   - Si classé dans le top 100 hier :
     - Rang affiché : "#X hier"
     - Récompense affichée : "+XXX jetons"
     - Bouton "Réclamer" visible
   - Si non classé ou classé > 100 :
     - Message : "Non éligible"
     - day_key visible en debug (dev mode)

4. **Vérifier les logs navigateur :**
   ```
   [DAILY_REWARD] Fetching status...
   (Pas d'erreur 401)
   ```

5. **Vérifier les logs serveur :**
   ```
   [DAILY_REWARD_STATUS] User: uuid-user-id Yesterday: 2026-01-14
   [DAILY_REWARD_STATUS] Rank: 1 Reward: 2000 Diamonds: 62
   ```

## Debugging

### Console navigateur

En mode développement, la ligne de debug affiche :
```
debug: day_key=2026-01-14 | status=claimable | reward=2000 | rank=1
```

### Logs serveur

Préfixes utilisés :
- `[DAILY_REWARD_STATUS]` - Endpoint /api/daily-reward/status
- `[DAILY_REWARD_CLAIM]` - Endpoint /api/daily-reward/claim
- `[DAILY_REWARD]` - Frontend (modal)

### En cas de problème

1. **401 persiste ?**
   - Vérifier que l'utilisateur est bien connecté (`localStorage` ou cookies)
   - Vérifier que les cookies sont envoyés (Network tab > Headers)
   - Vérifier les logs serveur pour voir l'erreur auth

2. **day_key = N/A ?**
   - Le endpoint retourne maintenant toujours day_key
   - Si N/A, c'est que la requête a échoué complètement (network error)

3. **Récompense non visible ?**
   - Vérifier le rang d'hier (peut-être > 100)
   - Vérifier si déjà réclamé
   - Vérifier les logs serveur pour voir le calcul du rang

## Architecture

```
┌─────────────────────────────────────────┐
│  Frontend (daily-leaderboard-modal.tsx) │
│  - fetch avec credentials: 'include'    │
│  - Gestion des erreurs par status code  │
└──────────────┬──────────────────────────┘
               │ HTTP + Cookies
               ▼
┌─────────────────────────────────────────┐
│  API Route (/api/daily-reward/status)   │
│  - createRouteHandlerClient() (SSR)     │
│  - Lit les cookies de session           │
│  - Récupère user via supabase.auth      │
└──────────────┬──────────────────────────┘
               │ SQL + RLS
               ▼
┌─────────────────────────────────────────┐
│  Supabase Database                      │
│  - daily_leaderboard_entries            │
│  - daily_leaderboard_rewards_claims     │
│  - RLS vérifie auth.uid()               │
└─────────────────────────────────────────┘
```

## Prochaines étapes

Si des problèmes persistent :

1. **Vérifier la timezone** (Europe/Paris) pour le calcul de "hier"
2. **Vérifier les données** dans `daily_leaderboard_entries` pour la date d'hier
3. **Tester avec plusieurs comptes** (rang 1, rang 50, non classé)
4. **Vérifier que la fonction RPC `claim_daily_reward`** fonctionne correctement

## Notes techniques

- **@supabase/ssr** est le package officiel pour Next.js App Router
- **next/headers** doit être utilisé uniquement côté serveur
- **credentials: 'include'** est nécessaire même en same-origin pour Next.js
- Les cookies de session Supabase ont le format : `sb-<project-ref>-auth-token`
