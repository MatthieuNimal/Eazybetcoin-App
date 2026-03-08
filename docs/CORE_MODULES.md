# EazyBet — Modules Critiques, Dépendances Dangereuses & Fonctions Intouchables

Ce document est un **guide de sécurité technique** pour tout développeur travaillant sur le projet EazyBet. Il recense les modules vitaux, les zones à haut risque et les fonctions backend qui ne doivent jamais être modifiées sans audit complet.

> **Convention :** `[CRITIQUE]` = perte de données ou d'argent si cassé. `[SECURITE]` = faille de sécurité si modifié. `[ECONOMIQUE]` = impact direct sur la logique monétaire.

---

## Table des matières

1. [Modules critiques](#1-modules-critiques)
2. [Dépendances dangereuses](#2-dépendances-dangereuses)
3. [Fonctions backend à ne jamais modifier](#3-fonctions-backend-à-ne-jamais-modifier)
4. [Triggers à ne jamais désactiver](#4-triggers-à-ne-jamais-désactiver)
5. [Contraintes de base de données à ne jamais supprimer](#5-contraintes-de-base-de-données-à-ne-jamais-supprimer)
6. [Variables d'environnement critiques](#6-variables-denvironnement-critiques)
7. [Règles absolues de développement](#7-règles-absolues-de-développement)
8. [Diagramme des dépendances critiques](#8-diagramme-des-dépendances-critiques)

---

## 1. Modules critiques

### TIER 1 — Intouchables (impact financier direct)

#### `lib/bet-resolution.ts` `[CRITIQUE]` `[ECONOMIQUE]`
**Rôle :** Calcule et distribue les gains de tous les paris (simples et combinés).

**Pourquoi critique :**
- Contient la formule de gain tokens : `Math.floor(tokens_staked × odds)`
- Contient le bonus diamonds : `Math.floor((tokensRewarded - tokens_staked) × 0.01)`
- Contient la formule paris diamonds : `Math.floor(diamonds_staked × odds)`
- Tout bug ici = crédits incorrects sur les soldes utilisateurs en production
- Appelé par `POST /api/bets/resolve` ET par l'Edge Function `resolve-bets`

**Règle :** Ne jamais modifier les formules de calcul sans test sur données réelles. Ne jamais inverser l'ordre UPDATE profiles → UPDATE bets (risque de double crédit si crash entre les deux).

**Points chauds :**
```
lib/bet-resolution.ts:24-31   Formule gains paris tokens + bonus diamonds
lib/bet-resolution.ts:23-24   Formule gains paris diamonds
lib/bet-resolution.ts:131     Condition "tous les matchs terminés" pour combo
lib/bet-resolution.ts:131     Condition "toutes les sélections gagnées" pour combo
```

---

#### `supabase/functions/resolve-bets/index.ts` `[CRITIQUE]` `[ECONOMIQUE]`
**Rôle :** Version Edge Function de la résolution des paris (cron automatique).

**Pourquoi critique :**
- Duplique la logique de `lib/bet-resolution.ts` pour le contexte Deno
- Appelle `rpc/credit_bet_winnings` (SECURITY DEFINER) pour créditer les gains
- Appelle `rpc/log_diamond_gain` pour alimenter le classement journalier
- Si ces deux appels RPC sont inversés ou l'un est supprimé → incohérence solde/classement

**Règle :** Toujours maintenir la synchronisation entre `bet-resolution.ts` et cette Edge Function. Tout changement dans l'un DOIT être répercuté dans l'autre.

---

#### `lib/auth-context.tsx` `[CRITIQUE]` `[SECURITE]`
**Rôle :** Fournit la session utilisateur et le profil à toute l'application via React Context.

**Pourquoi critique :**
- `fetchProfile(userId)` filtre TOUJOURS par `userId` — ne jamais retirer le `.eq('id', userId)`
- `signOut()` appelle `useCacheStore.getState().clearCache()` — si cette ligne est retirée, le profil d'un utilisateur peut fuiter dans la session de l'utilisateur suivant sur le même navigateur
- `updateTokensOptimistic()` met à jour l'UI immédiatement — utilisée pour éviter les rechargements de page coûteux

**Points chauds :**
```
lib/auth-context.tsx:44-47   Filtre .eq('id', userId) — NE JAMAIS RETIRER
lib/auth-context.tsx:188-192 signOut() + clearCache() — NE JAMAIS SUPPRIMER clearCache()
lib/auth-context.tsx:34-38   Validation cache par userId — NE JAMAIS RETIRER LA VÉRIF userId
lib/auth-context.tsx:109-118 onAuthStateChange en async IIFE — NE JAMAIS METTRE async direct
```

---

#### `lib/auth-utils.ts` `[SECURITE]`
**Rôle :** Middleware JWT pour toutes les routes API.

**Pourquoi critique :**
- `requireAuth(request)` est le seul garde-fou entre Internet et les données utilisateur
- Vérifie le JWT via `supabase.auth.getUser(token)` — validation côté serveur réelle
- TOUTES les routes API monétaires l'appellent en premier

**Règle :** Ne jamais bypasser `requireAuth` dans une route API qui touche des tokens, des diamonds ou des paris. Ne jamais remplacer par une validation côté client uniquement.

```
lib/auth-utils.ts:13   supabase.auth.getUser(token) — validation serveur réelle, pas décodage JWT local
```

---

### TIER 2 — Critiques (impact sur la cohérence des données)

#### `lib/store.ts` → `useCacheStore` `[SECURITE]`
**Rôle :** Cache en mémoire pour profils, paris actifs, historique, compteurs journaliers.

**Pourquoi critique :**
- `getProfileCache(userId)` vérifie que `entry.userId === userId` avant de retourner les données — empêche les fuites de profil entre sessions
- `clearCache()` doit être appelé à la déconnexion (fait dans `auth-context.tsx:190`)
- Le cache profil a un TTL de **2 minutes** — ne pas l'augmenter (stale data après achat premium)

**Points chauds :**
```
lib/store.ts:356-362   getProfileCache() — validation userId CRITIQUE
lib/store.ts:351-354   setProfileCache() — stocke userId avec les données
lib/store.ts:374-382   clearCache() — doit vider TOUT le cache à la déco
```

---

#### `app/api/bets/place/route.ts` `[CRITIQUE]` `[ECONOMIQUE]`
**Rôle :** Endpoint de placement de pari. Déduit le solde AVANT d'insérer le pari.

**Pourquoi critique :**
- Ordre des opérations : vérification limite → vérification solde → déduction solde → INSERT pari → rollback si INSERT échoue
- Si le rollback (ligne 121-127) est retiré, un pari qui échoue à l'insertion laisse le solde déduit sans pari créé
- La limite journalière (`DAILY_BET_LIMIT = 5`) est vérifiée via RPC PostgreSQL (Paris timezone) — ne pas remplacer par une logique JS côté serveur

**Points chauds :**
```
app/api/bets/place/route.ts:44-61   Vérification limite journalière via RPC (timezone Paris)
app/api/bets/place/route.ts:55      DAILY_BET_LIMIT = 5 — constante économique
app/api/bets/place/route.ts:85-92   Déduction solde AVANT insertion pari
app/api/bets/place/route.ts:119-128 Rollback automatique si INSERT pari échoue
```

---

#### `app/api/daily-reward/claim/route.ts` `[ECONOMIQUE]`
**Rôle :** Distribue les récompenses tokens du classement journalier.

**Pourquoi critique :**
- Délègue entièrement à la RPC `claim_daily_reward(claiming_user_id)` qui est idempotente (contrainte UNIQUE)
- Ne jamais implémenter la logique de distribution directement dans ce fichier — la protection contre la double réclamation est dans la DB

---

#### `lib/challenges/weeklyChallenge.ts` `[CRITIQUE]`
**Rôle :** Crée ou récupère le challenge hebdomadaire depuis The Odds API.

**Pourquoi critique :**
- Contient une double vérification anti race-condition (lignes 168-182) avant de créer un challenge
- Utilise `create_challenge_with_matches` (SECURITY DEFINER) pour créer atomiquement le challenge + ses matchs
- Si la double vérification est retirée, plusieurs challenges peuvent être créés simultanément pour la même semaine

```
lib/challenges/weeklyChallenge.ts:168-182  Double-check anti race condition — NE JAMAIS RETIRER
lib/challenges/weeklyChallenge.ts:194      RPC create_challenge_with_matches — NE JAMAIS REMPLACER par des inserts directs
```

---

#### `lib/supabase-client.ts` `[SECURITE]`
**Rôle :** Singleton Supabase (browser vs server), types TypeScript des tables.

**Pourquoi critique :**
- Le Proxy (lignes 54-65) garantit un seul client par environnement (évite les race conditions d'auth)
- `persistSession: false` côté serveur — ne jamais mettre `true` côté serveur (fuite de session entre requêtes)
- Les types `Profile`, `Match`, `Bet` sont les contrats de données de toute l'application

```
lib/supabase-client.ts:31   persistSession: false (server) — NE JAMAIS CHANGER EN true
lib/supabase-client.ts:54-65 Proxy singleton — NE JAMAIS CRÉER de createClient() direct ailleurs
```

---

## 2. Dépendances dangereuses

### Constantes économiques codées en dur

| Fichier | Ligne | Constante | Valeur | Impact si modifié |
|---------|-------|-----------|--------|-------------------|
| `app/api/bets/place/route.ts` | 55 | `DAILY_BET_LIMIT` | `5` | Limite le nombre de paris/jour. Augmenter = inflation massive de tokens |
| `app/api/user/tap-earn/route.ts` | 7 | `DAILY_TOKEN_LIMIT` | `21 000` | Limite les tokens gagnés par Tap-to-Earn. Augmenter = inflation |
| `app/api/user/tap-earn/route.ts` | 6 | `MAX_TAPS_PER_DAY` | `100` | Limite le nombre de taps/jour. Incohérent avec `DAILY_TOKEN_LIMIT` si modifié séparément |
| `app/api/user/tap-earn/route.ts` | 5 | `TOKENS_PER_TAP` | `1` | Tokens par tap. Augmenter = inflation |
| `lib/bet-resolution.ts` | 29 | Bonus diamonds | `profit × 0.01` | Taux de conversion profit → diamonds. Modifier = déséquilibre classement |

> **Attention :** `MAX_TAPS_PER_DAY = 100` et `DAILY_TOKEN_LIMIT = 21 000` sont **incohérents** (100 taps × 1 token = 100 tokens max, pas 21 000). La vraie limite effective est `MAX_TAPS_PER_DAY`. La constante `DAILY_TOKEN_LIMIT` est une limite de sécurité haute non atteinte en pratique.

---

### Couplages à risque (changement dans A casse B)

```mermaid
graph LR
    A["lib/bet-resolution.ts\nFormules de calcul"] -->|"dupliqué dans"| B["supabase/functions/resolve-bets\nMême logique en Deno"]
    C["profiles.leaderboard_score"] -->|"alimenté par"| D["UPDATE profiles SET leaderboard_score +=\n(dans plusieurs migrations)"]
    E["daily_diamond_ledger"] -->|"agrégé par"| F["get_daily_leaderboard()"]
    F -->|"consommé par"| G["claim_daily_reward()"]
    H["bets.is_win = NULL"] -->|"filtre dans"| I["resolve-bets Edge Fn\nrésolution automatique"]
    H -->|"filtre dans"| J["/api/bets/resolve\nrésolution manuelle"]
    K["auth-context.tsx\nsignOut()"] -->|"doit appeler"| L["useCacheStore.clearCache()"]
    M["challenge_entries\n(source de vérité participants)"] -->|"compté dans"| N["weeklyChallenge.ts:86\nparticipants_count"]
```

---

### Dépendances d'ordre d'exécution

Ces séquences d'opérations sont non-commutatives. Les inverser provoque des incohérences :

**Paris — Placement**
```
1. RPC get_user_daily_bets_count  ← DOIT être avant la déduction
2. SELECT profiles (solde)
3. UPDATE profiles (déduction)    ← DOIT être avant INSERT bet
4. INSERT bets
5. [Si erreur INSERT] → UPDATE profiles (remboursement)  ← NE JAMAIS SUPPRIMER
```

**Paris — Résolution (pour chaque pari gagné)**
```
1. Calculer tokensRewarded + diamondsRewarded
2. RPC credit_bet_winnings(...)   ← DOIT être avant log_diamond_gain
3. RPC log_diamond_gain(...)      ← DOIT être après credit (diamonds bien crédités)
4. UPDATE bets SET is_win=true    ← DOIT être en dernier (évite re-traitement si crash)
```

**Déconnexion**
```
1. supabase.auth.signOut()
2. useCacheStore.clearCache()     ← OBLIGATOIRE, NE JAMAIS SUPPRIMER
3. sessionStorage.clear()
4. localStorage.clear()           ← Attention: brutal, efface tout le localStorage
```

---

## 3. Fonctions backend à ne jamais modifier

### Fonctions RPC PostgreSQL (SECURITY DEFINER)

Ces fonctions s'exécutent avec les droits du propriétaire de la DB, contournant le RLS. Toute modification peut créer des vecteurs d'attaque.

---

#### `claim_daily_reward(claiming_user_id UUID)` `[CRITIQUE]` `[ECONOMIQUE]`
**Migration :** `20260117225100_fix_claim_daily_reward_idempotent.sql`

**Ce qu'elle fait :**
1. Lit le rang de l'utilisateur dans `daily_diamond_leaderboard_yesterday`
2. Calcule le montant de la récompense selon le tier (1→2000, 2-3→1200, 4-10→600, 11-50→250, 51-100→100)
3. `INSERT INTO daily_leaderboard_rewards_claims` avec contrainte `UNIQUE (user_id, day_key)` — idempotence garantie
4. `UPDATE profiles SET tokens += reward_amount`

**Pourquoi ne jamais modifier :**
- La contrainte `UNIQUE (user_id, day_key)` est la seule protection contre la double réclamation
- Si le calcul du tier change, des utilisateurs déjà dans le top 100 peuvent recevoir des montants différents rétroactivement
- L'idempotence (retourner les données existantes si déjà réclamé) est requise par le frontend

---

#### `log_diamond_gain(p_user_id UUID, p_amount INT, p_source TEXT)` `[CRITIQUE]`
**Migration :** `20260114182900_create_daily_leaderboard_system.sql`

**Ce qu'elle fait :**
- `INSERT INTO daily_diamond_ledger (user_id, amount, source, day_key)` avec `day_key = CURRENT_DATE AT TIME ZONE 'Europe/Paris'`
- Alimentation unique du classement journalier

**Pourquoi ne jamais modifier :**
- TOUTES les sources de diamonds (paris, parrainage) passent par cette fonction
- Changer le calcul de `day_key` invalide l'historique et rompt la correspondance J-1 pour les récompenses
- Si la timezone change, le classement journalier est décalé par rapport aux récompenses

**Appelée par :** `resolve-bets` Edge Function, `/api/referrals`, triggers DB

---

#### `credit_bet_winnings(p_user_id, p_tokens_to_add, p_diamonds_to_add, p_increment_won_bets)` `[CRITIQUE]` `[ECONOMIQUE]`
**Migration :** Créée dans les migrations de résolution des paris

**Ce qu'elle fait :**
- Crédite atomiquement tokens + diamonds + incrémente `won_bets`
- Opération atomique — pas de risque de crédit partiel

**Pourquoi ne jamais modifier :**
- Garantit l'atomicité du crédit (les 3 champs en une seule transaction)
- Appelée par la Edge Function `resolve-bets` avec le service role
- Toute modification de la signature casse la Edge Function immédiatement

---

#### `create_challenge_with_matches(p_name, p_description, p_sport, p_start_date, p_end_date, p_entry_price, p_prize_pool, p_prize_distribution, p_rules, p_status, p_max_participants, p_match_ids[])` `[CRITIQUE]`
**Migration :** `20260109171516_purple_term.sql` et suivantes

**Ce qu'elle fait :**
1. `INSERT INTO challenges` (...)
2. `INSERT INTO challenge_matches` pour chaque `match_id` dans `p_match_ids`
3. Retourne le challenge créé avec ses matchs

**Pourquoi ne jamais modifier :**
- SECURITY DEFINER permet l'insertion même depuis l'anon role (nécessaire car le challenge est créé sans utilisateur connecté)
- Garantit l'atomicité challenge + matchs (pas de challenge sans matchs)
- Appelée depuis `weeklyChallenge.ts` — tout changement de signature casse la création automatique

---

#### `get_user_daily_bets_count(p_user_id UUID, p_target_date DATE)` `[CRITIQUE]`
**Migration :** `20251214132510_add_daily_bet_limit_function.sql` + correctifs timezone

**Ce qu'elle fait :**
- Compte les paris de l'utilisateur pour une date donnée en **timezone Europe/Paris**
- Si `p_target_date` est NULL, utilise `CURRENT_DATE AT TIME ZONE 'Europe/Paris'`

**Pourquoi ne jamais modifier :**
- La timezone Paris est intentionnelle — tous les utilisateurs ont la même limite (reset à minuit heure française)
- Changer pour UTC décale la limite de 1-2h selon la saison (heure d'été/hiver)
- Si la logique de comptage change, un utilisateur pourrait placer plus de 5 paris

---

#### `get_leaderboard()` / `get_daily_leaderboard()` / `get_friends_leaderboard(p_user_id)` `[SECURITE]`
**Migrations :** `20251107011349`, `20260114182900`, `20251206003946` et suivantes

**Pourquoi ne jamais modifier :**
- `SECURITY DEFINER` — permettent de lire les données de classement sans exposer les profils complets
- Le filtrage des amis dans `get_friends_leaderboard` doit rester côté DB (pas côté client)
- Toute modification de la logique de score change les classements historiques

---

## 4. Triggers à ne jamais désactiver

| Trigger | Table | Événement | Impact si désactivé |
|---------|-------|-----------|---------------------|
| `handle_new_user` | `auth.users` | AFTER INSERT | Les nouveaux utilisateurs n'ont plus de profil → app cassée au login |
| `process_referral_rewards` | `referrals` | AFTER INSERT | Parrainage sans récompense + pas de création automatique d'amitié |
| `auto_resolve_challenge_predictions` | `matches` | AFTER UPDATE (status→'finished') | Les pronostics du challenge ne sont jamais résolus → points bloqués à 0 |
| `check_premium_before_challenge_entry` | `challenge_entries` | BEFORE INSERT | N'importe qui peut rejoindre un challenge premium sans payer |
| `enforce_daily_bet_limit` | `bets` | BEFORE INSERT | (désactivé temporairement en déc. 2025, réactivé) — si désactivé, aucune limite de paris |

---

## 5. Contraintes de base de données à ne jamais supprimer

| Table | Contrainte | Type | Impact si supprimée |
|-------|------------|------|---------------------|
| `daily_leaderboard_rewards_claims` | `UNIQUE (user_id, day_key)` | UNIQUE | Double réclamation de récompense possible |
| `friendships` | `UNIQUE (user_id, friend_id)` | UNIQUE | Doublons de friendship → bug classement amis |
| `referrals` | Clé étrangère `referred_id` | FK | Parrainage sans profil cible possible |
| `challenge_entries` | `UNIQUE (user_id, challenge_id)` | UNIQUE | Inscription multiple au même challenge |
| `bets` | FK `match_id` → `matches.id` | FK | Pari sans match lié → calcul de résultat impossible |
| `combo_bet_selections` | FK `combo_bet_id` | FK | Combo orphelin → jamais résolu |

---

## 6. Variables d'environnement critiques

| Variable | Usage | Impact si absente/incorrecte |
|----------|-------|------------------------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Connexion DB (client + serveur) | App complètement cassée |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Auth + RLS (clé publique) | App complètement cassée |
| `ODDS_API_KEY` | Synchronisation des matchs + challenges | Aucun nouveau match, aucun challenge créé |
| `STRIPE_SECRET_KEY` | Paiements premium (Edge Function) | Achat premium impossible |
| `STRIPE_WEBHOOK_SECRET` | Validation webhooks Stripe | Faux paiements possibles si absent |
| `CLOUDINARY_*` | Upload d'avatars | Photos de profil impossibles à uploader |

---

## 7. Règles absolues de développement

### Ne jamais faire

1. **Ne jamais modifier une formule de calcul de gain** (`bet-resolution.ts:24-31`) sans migration DB qui recalcule les anciens paris
2. **Ne jamais retirer le filtre `.eq('id', userId)`** dans `fetchProfile()` — risque de fuite de données entre utilisateurs
3. **Ne jamais oublier `clearCache()`** à la déconnexion — risque de fuite de profil entre sessions
4. **Ne jamais créer un `createClient()` direct** — utiliser uniquement le singleton `supabase` de `lib/supabase-client.ts`
5. **Ne jamais appeler `requireAuth()` en dehors du premier try/catch** d'une route API — les erreurs auth doivent toujours retourner un 401 propre
6. **Ne jamais faire `DROP TABLE`** sur une table contenant des données utilisateur — utiliser des migrations additive uniquement
7. **Ne jamais modifier `DAILY_BET_LIMIT`** sans analyse de l'impact économique complet (inflation de tokens)
8. **Ne jamais mettre `persistSession: true`** côté serveur dans `supabase-client.ts`
9. **Ne jamais retirer la double vérification** anti race condition dans `weeklyChallenge.ts:168`
10. **Ne jamais appeler `log_diamond_gain`** avec une valeur négative — pas de mécanisme de correction

### Toujours faire

1. Synchroniser `lib/bet-resolution.ts` ET `supabase/functions/resolve-bets/index.ts` si la logique de résolution change
2. Utiliser `maybeSingle()` (jamais `single()`) pour les requêtes qui peuvent retourner 0 résultat
3. Vérifier l'existence du profil avant toute opération financière
4. Tester les rollbacks : si le deuxième appel DB échoue, le premier doit être annulé
5. Utiliser les RPC SECURITY DEFINER pour toute opération cross-table impliquant des modifications de solde

---

## 8. Diagramme des dépendances critiques

```mermaid
graph TD
    subgraph CRITIQUE["NOYAU INTOUCHABLE"]
        direction LR
        BR["lib/bet-resolution.ts\n[TIER 1 CRITIQUE]"]
        AC["lib/auth-context.tsx\n[TIER 1 SECURITE]"]
        AU["lib/auth-utils.ts\n[TIER 1 SECURITE]"]
        SC["lib/supabase-client.ts\n[TIER 1 SECURITE]"]
    end

    subgraph RPC_SACRED["FONCTIONS RPC SACRÉES"]
        direction TB
        CDR["claim_daily_reward()\nUNIQUE garantit idempotence"]
        LDG["log_diamond_gain()\nSource unique classement"]
        CBW["credit_bet_winnings()\nAtomicité financière"]
        CCM["create_challenge_with_matches()\nAtomicité challenge"]
        GDC["get_user_daily_bets_count()\nTimezone Paris obligatoire"]
    end

    subgraph TRIGGERS_SACRED["TRIGGERS SACRÉS"]
        direction TB
        HNU["handle_new_user\nCréation profil obligatoire"]
        PRR["process_referral_rewards\nRécompenses + amitié auto"]
        ARP["auto_resolve_challenge_predictions\nScoring challenge"]
        CPB["check_premium_before_challenge_entry\nGate premium"]
    end

    subgraph CONSTANTES["CONSTANTES ÉCONOMIQUES"]
        direction TB
        DBL["DAILY_BET_LIMIT = 5\nbets/place/route.ts:55"]
        DTL["DAILY_TOKEN_LIMIT = 21 000\ntap-earn/route.ts:7"]
        BDB["Bonus diamonds = profit × 0.01\nbet-resolution.ts:29"]
    end

    BR -->|"appelle"| CBW
    BR -->|"appelle"| LDG
    AU -->|"protège"| BR
    AU -->|"protège toutes les routes"| CBW
    SC -->|"client singleton pour"| BR
    SC -->|"client singleton pour"| AC
    AC -->|"doit appeler"| SC
    AC -->|"clearCache() OBLIGATOIRE à"| signOut["signOut()"]

    CDR -->|"INSERT protégé par"| UNIQUE_CONSTRAINT["UNIQUE(user_id, day_key)"]
    LDG -->|"alimente"| CLASSEMENT["daily_diamond_ledger\n→ classement journalier"]
    CLASSEMENT -->|"consommé par"| CDR

    HNU -->|"AFTER INSERT auth.users"| PROFIL_CREATION["INSERT profiles\ntokens=1000"]
    PRR -->|"AFTER INSERT referrals"| CBW
    PRR -->|"AFTER INSERT referrals"| LDG

    DBL -->|"limite via RPC"| GDC
    BDB -->|"calcul dans"| BR
    BDB -->|"calcul dans (dupliqué)"| EDGE_FN["resolve-bets Edge Function"]

    style CRITIQUE fill:#8b0000,color:#fff
    style RPC_SACRED fill:#1a3a5c,color:#fff
    style TRIGGERS_SACRED fill:#1a5c1a,color:#fff
    style CONSTANTES fill:#5c4a00,color:#fff
```

---

## Résumé rapide

```
FICHIERS QUI NE DOIVENT JAMAIS CHANGER SEULS :
  lib/bet-resolution.ts ↔ supabase/functions/resolve-bets/ (toujours ensemble)
  lib/auth-context.tsx → clearCache() dans signOut() (jamais retirer)
  lib/supabase-client.ts → persistSession: false côté serveur (jamais changer)

RPC QUI NE DOIVENT JAMAIS ÊTRE MODIFIÉES :
  claim_daily_reward()         → idempotence via UNIQUE constraint
  log_diamond_gain()           → source unique du classement journalier
  credit_bet_winnings()        → atomicité financière
  create_challenge_with_matches() → atomicité challenge + matchs
  get_user_daily_bets_count()  → limite journalière en timezone Paris

TRIGGERS QUI NE DOIVENT JAMAIS ÊTRE DÉSACTIVÉS :
  handle_new_user              → création de profil obligatoire
  process_referral_rewards     → récompenses de parrainage
  check_premium_before_challenge_entry → gate premium du challenge

CONSTANTES ÉCONOMIQUES À NE JAMAIS CHANGER SANS ANALYSE :
  DAILY_BET_LIMIT = 5
  DAILY_TOKEN_LIMIT = 21 000
  Bonus diamonds = profit × 0.01
```
