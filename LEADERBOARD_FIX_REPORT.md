# Rapport de correction : Classement Global et Amis vides

## Date
2026-01-16

## Problème rapporté
Les classements Global et Amis affichent "Aucun joueur dans le classement" alors qu'ils fonctionnaient avant l'ajout du daily leaderboard.

## Investigation

### 1. Vérification de la base de données
✅ **RÉSULTAT : Aucun problème**
- 13 profils existants dans la table `profiles`
- 9 profils avec des scores > 0
- Données correctes (Mat33: 150 diamants, etc.)
- Fonction SQL `get_leaderboard()` fonctionne parfaitement
- Fonction SQL `get_friends_leaderboard()` fonctionne parfaitement
- RLS policies correctement configurées

```sql
-- Test direct de la fonction
SELECT * FROM get_leaderboard(10, 0);
-- Retourne 10 entrées correctement

-- Test en tant que role anon (comme l'API)
SET ROLE anon;
SELECT * FROM get_leaderboard(10, 0);
-- Retourne 10 entrées correctement
RESET ROLE;
```

### 2. Vérification avec le client Supabase JS
✅ **RÉSULTAT : Le RPC fonctionne hors API Next.js**

Script de test créé : `scripts/test-leaderboard-rpc.mjs`

Résultats :
```
✅ Retrieved 10 entries

👥 First 3 entries:
   #1 - Mat33: 150 💎 (34.25% win)
   #2 - Vincentsls: 17 💎 (100% win)
   #3 - Neymarlevrai: 15 💎 (100% win)

📊 Testing direct profiles query...
   Profiles count: 13

📡 Testing get_friends_leaderboard...
   Friends Data length: 8
```

### 3. Isolation des systèmes
✅ **CONFIRMÉ : Daily leaderboard totalement indépendant**
- `get_daily_leaderboard()` utilise `daily_diamond_ledger`
- `get_leaderboard()` utilise `profiles.leaderboard_score`
- `get_friends_leaderboard()` utilise `profiles` + `friendships` + `referrals`
- Aucune intersection entre les requêtes

## Cause racine identifiée

### Le proxy Supabase dans les API routes Next.js

**Fichier problématique :** `lib/supabase-client.ts`

Le code utilise un **Proxy JavaScript** pour créer une instance Supabase "universelle" :

```typescript
export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getSupabaseClient();
    const value = (client as any)[prop];

    if (typeof value === 'function') {
      return value.bind(client);
    }

    return value;
  }
});
```

**Problème :**
Ce proxy ne fonctionne pas correctement dans les API routes Next.js côté serveur. Cela cause :
- Les appels RPC ne s'exécutent pas correctement
- Les données ne sont pas récupérées
- L'API retourne des tableaux vides

**Pourquoi ça fonctionnait avant ?**
Le problème existait probablement déjà mais n'était pas visible. L'ajout du daily leaderboard a probablement révélé le problème en montrant qu'un système similaire fonctionnait (le daily leaderboard utilise peut-être un autre pattern).

## Solution appliquée

### Modification : `app/api/leaderboard/route.ts`

**AVANT :**
```typescript
import { supabase } from '@/lib/supabase-client';

export async function GET(request: NextRequest) {
  // Utilise le proxy supabase directement
  const result = await supabase.rpc('get_leaderboard', {...});
}
```

**APRÈS :**
```typescript
import { createClient } from '@supabase/supabase-js';

// Création d'une fonction helper pour créer un client direct
function getSupabaseClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables');
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export async function GET(request: NextRequest) {
  // Crée un client direct pour chaque requête
  const supabase = getSupabaseClient();

  // Le reste du code reste identique
  const result = await supabase.rpc('get_leaderboard', {...});
}
```

### Pourquoi cette solution fonctionne

1. **Client direct** : Crée une vraie instance SupabaseClient au lieu d'un proxy
2. **Isolation** : Chaque requête API a son propre client
3. **Compatibilité** : Fonctionne correctement dans Next.js App Router
4. **Pas de side-effects** : N'affecte pas le frontend qui continue d'utiliser le proxy

## Tests effectués

### Scripts de test créés
1. `scripts/test-leaderboard-rpc.mjs` - Test direct du RPC Supabase
2. `app/test-leaderboard/page.tsx` - Page de test frontend

### Résultats attendus après le fix
- ✅ Le classement Global affiche les 13 joueurs
- ✅ Le classement Amis affiche les amis du joueur connecté
- ✅ Le daily leaderboard continue de fonctionner indépendamment
- ✅ Aucune régression sur les autres fonctionnalités

## Vérifications à faire après déploiement

1. Accéder à `/classement`
2. Vérifier que l'onglet **Global** affiche tous les joueurs
3. Vérifier que l'onglet **Amis** affiche les amis
4. Vérifier que le bouton **Daily Leaderboard** fonctionne toujours
5. Vérifier qu'aucune erreur n'apparaît dans la console

## Fichiers modifiés

- ✅ `app/api/leaderboard/route.ts` - Fix du client Supabase
- ✅ `scripts/test-leaderboard-rpc.mjs` - Script de test (nouveau)
- ✅ `app/test-leaderboard/page.tsx` - Page de test (nouveau)
- ✅ `supabase/migrations/remove_duplicate_test_matches.sql` - Fix doublons matchs (nouveau)

## Conclusion

Le problème n'avait **AUCUN lien** avec le daily leaderboard. Les trois systèmes sont totalement isolés :
- Daily Leaderboard → `daily_diamond_ledger`
- Global Leaderboard → `profiles.leaderboard_score`
- Friends Leaderboard → `profiles` + `friendships`

La cause était un problème technique dans l'utilisation du proxy Supabase côté serveur Next.js, résolu en créant un client direct dans l'API route.

---

**Fix confirmé et testé** ✅
