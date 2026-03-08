# EazyBet — Architecture Technique

Ce document décrit l'architecture globale de l'application EazyBet, les interactions entre modules, les choix technologiques et le flux de données.

---

## Table des matières

1. [Stack technique](#1-stack-technique)
2. [Structure des dossiers](#2-structure-des-dossiers)
3. [Architecture globale](#3-architecture-globale)
4. [Couche Frontend](#4-couche-frontend)
5. [Couche API (Next.js Route Handlers)](#5-couche-api-nextjs-route-handlers)
6. [Couche base de données (Supabase)](#6-couche-base-de-données-supabase)
7. [Edge Functions Supabase](#7-edge-functions-supabase)
8. [Gestion d'état (Zustand)](#8-gestion-détat-zustand)
9. [Système de cache](#9-système-de-cache)
10. [Authentification](#10-authentification)
11. [Interactions entre modules](#11-interactions-entre-modules)
12. [Intégrations externes](#12-intégrations-externes)

---

## 1. Stack technique

| Couche | Technologie | Version |
|--------|-------------|---------|
| Framework | Next.js | 13.5.1 |
| Langage | TypeScript | 5.2.2 |
| UI | React | 18.2.0 |
| Style | Tailwind CSS | 3.3.3 |
| Composants | shadcn/ui + Radix UI | — |
| Animations | Framer Motion | 12.x |
| Icônes | Lucide React | 0.446.0 |
| Base de données | Supabase (PostgreSQL) | — |
| Auth | Supabase Auth | — |
| Edge Functions | Supabase Deno | — |
| État global | Zustand | 5.x |
| Paiements | Stripe | — |
| Déploiement | Replit / Netlify | — |

---

## 2. Structure des dossiers

```
project/
├── app/                        # Pages Next.js App Router
│   ├── page.tsx               # Page principale (matchs + paris)
│   ├── layout.tsx             # Layout racine
│   ├── globals.css            # Styles globaux
│   ├── admin/                 # Page administration
│   ├── airdrop/               # Page Airdrop/token
│   ├── auth/                  # Authentification + reset password
│   ├── challenges/            # Liste challenges + [id] challenge detail
│   ├── classement/            # Classements global et journalier
│   ├── profil/                # Profil utilisateur + édition
│   └── api/                   # Route Handlers API REST
│       ├── auth/              # login, register, logout, forgot-password, update-password
│       ├── bets/              # place, resolve, results, cleanup
│       ├── challenges/        # weekly
│       ├── daily-leaderboard/ # GET classement journalier
│       ├── daily-reward/      # claim, status
│       ├── friends/           # GET/POST/DELETE amis + requests
│       ├── leaderboard/       # GET classement global
│       ├── matches/           # GET matchs + add-demo + resolve + sync-real + test-odds-api
│       ├── referrals/         # GET/POST parrainages
│       └── user/              # profile, update-profile, tap-earn, complete-tutorial, reset
│
├── components/                # Composants React réutilisables
│   ├── ui/                    # Composants shadcn/ui (boutons, modals, etc.)
│   ├── app-layout.tsx         # Layout principal avec navigation
│   ├── header.tsx             # En-tête avec soldes
│   ├── bottom-nav.tsx         # Navigation mobile
│   ├── match-card.tsx         # Carte de match avec sélection de pari
│   ├── bet-slip.tsx           # Récapitulatif des mises
│   ├── challenge-*.tsx        # Composants challenges
│   ├── daily-leaderboard-*.tsx # Composants classement journalier
│   └── ...
│
├── lib/                       # Logique métier et utilitaires
│   ├── store.ts               # Zustand stores (état global)
│   ├── auth-context.tsx       # Contexte authentification React
│   ├── auth-utils.ts          # Helpers auth pour les routes API
│   ├── bet-resolution.ts      # Moteur de résolution des paris
│   ├── challenge-utils.ts     # Utilitaires challenges (dates, temps)
│   ├── match-utils.ts         # Formatage des données matchs
│   ├── match-simulator.ts     # Simulation de résultats (démo)
│   ├── supabase-client.ts     # Client Supabase côté client
│   ├── supabase-server.ts     # Client Supabase côté serveur
│   ├── cloudinary.ts          # Intégration Cloudinary (images)
│   ├── team-images-static.ts  # Mapping badges d'équipes
│   ├── team-backgrounds.ts    # Backgrounds d'équipes
│   ├── timezone-utils.ts      # Utilitaires timezone
│   └── utils.ts               # Fonctions utilitaires générales
│
├── lib/challenges/            # Module challenges
│   ├── config.ts              # Config ligues supportées
│   └── weeklyChallenge.ts     # Logique création challenge hebdo
│
├── supabase/
│   ├── functions/             # Edge Functions Deno
│   │   ├── resolve-bets/      # Résolution automatique des paris
│   │   ├── sync-matches/      # Sync matchs depuis Odds API
│   │   ├── stripe-checkout/   # Session de paiement Stripe
│   │   └── stripe-webhook/    # Webhook Stripe (premium)
│   └── migrations/            # Migrations SQL (130+ fichiers)
│
├── scripts/                   # Scripts de test et seeding
├── public/                    # Assets statiques (images, logos)
└── docs/                      # Documentation (ce dossier)
```

---

## 3. Architecture globale

```
┌─────────────────────────────────────────────────────────┐
│                    NAVIGATEUR                           │
│                                                         │
│  ┌─────────────┐    ┌──────────────┐    ┌───────────┐  │
│  │  Pages      │    │  Composants  │    │  Zustand  │  │
│  │  Next.js    │◄──►│  React       │◄──►│  Stores   │  │
│  └─────────────┘    └──────────────┘    └───────────┘  │
│          │                   │                          │
│          ▼                   ▼                          │
│  ┌─────────────────────────────────┐                   │
│  │     lib/auth-context.tsx        │                   │
│  │     (Session + Profil)          │                   │
│  └─────────────────────────────────┘                   │
└──────────────────────┬──────────────────────────────────┘
                       │ HTTP / Fetch
                       ▼
┌──────────────────────────────────────────────────────────┐
│               NEXT.JS (Server)                          │
│                                                         │
│  ┌────────────────────────────────────────────────────┐ │
│  │              Route Handlers (app/api/**)           │ │
│  │  auth/ · bets/ · challenges/ · leaderboard/       │ │
│  │  daily-reward/ · friends/ · referrals/ · user/    │ │
│  └──────────────────────┬─────────────────────────────┘ │
└─────────────────────────┼────────────────────────────────┘
                          │ supabase-js
                          ▼
┌──────────────────────────────────────────────────────────┐
│                    SUPABASE                             │
│                                                         │
│  ┌───────────┐  ┌──────────────┐  ┌──────────────────┐ │
│  │   Auth    │  │  PostgreSQL  │  │  Edge Functions  │ │
│  │  (JWT)    │  │  + RLS       │  │  (Deno)          │ │
│  └───────────┘  └──────────────┘  └──────────────────┘ │
│                        │                    │           │
│                 ┌──────┴──────┐    ┌────────┴───────┐  │
│                 │  Migrations │    │  pg_cron       │  │
│                 │  (SQL)      │    │  (auto-resolve)│  │
│                 └─────────────┘    └────────────────┘  │
└──────────────────────────────────────────────────────────┘
                          │
                          ▼
┌──────────────────────────────────────┐
│         SERVICES EXTERNES            │
│  The Odds API (cotes en temps réel)  │
│  Stripe (paiements premium)          │
│  Cloudinary (images équipes)         │
└──────────────────────────────────────┘
```

---

## 4. Couche Frontend

### Pages principales

| Route | Page | Rôle |
|-------|------|------|
| `/` | `app/page.tsx` | Matchs du jour + slip de pari |
| `/airdrop` | `app/airdrop/page.tsx` | Tap-to-Earn + info token EZBC |
| `/classement` | `app/classement/page.tsx` | Classements global + journalier + amis |
| `/challenges` | `app/challenges/page.tsx` | Challenge hebdomadaire courant |
| `/challenges/[id]` | `app/challenges/[id]/page.tsx` | Détail d'un challenge |
| `/profil` | `app/profil/page.tsx` | Profil + statistiques + paris |
| `/profil/edit` | `app/profil/edit/page.tsx` | Modification du profil |
| `/auth` | `app/auth/page.tsx` | Connexion + inscription |
| `/auth/reset-password` | Réinitialisation du mot de passe |
| `/admin` | `app/admin/page.tsx` | Panel d'administration (rôle admin) |

### Composants clés

| Composant | Rôle |
|-----------|------|
| `app-layout.tsx` | Wrapper avec header, bottom nav, sidebar bet slip |
| `match-card.tsx` | Affichage d'un match avec boutons de sélection des cotes |
| `bet-slip.tsx` | Récapitulatif des sélections + bouton miser |
| `challenge-daily-popup.tsx` | Popup de claim de récompense journalière |
| `daily-leaderboard-modal.tsx` | Modal classement journalier |
| `tap-to-earn-modal.tsx` | Interface tap-to-earn |
| `win-notification-modal.tsx` | Notification de gain |
| `header-coins.tsx` / `header-tickets.tsx` | Affichage soldes en temps réel |

---

## 5. Couche API (Next.js Route Handlers)

Tous les endpoints sont des **Route Handlers** Next.js App Router (`app/api/**/route.ts`).

### Authentification des requêtes

Le helper `lib/auth-utils.ts` extrait et valide le JWT depuis :
- Header `Authorization: Bearer <token>`

Les routes protégées retournent `401` si le token est absent ou invalide.

### Pattern standard d'une route

```typescript
export async function POST(request: NextRequest) {
  const { user, response } = await requireAuth(request);
  if (response) return response; // 401

  const body = await request.json();
  // ... logique métier
  return createSuccessResponse({ data });
}
```

### Clients Supabase

- `lib/supabase-client.ts` : client côté navigateur (singleton)
- `lib/supabase-server.ts` : client côté serveur (avec service role pour les routes admin)

---

## 6. Couche base de données (Supabase)

### PostgreSQL avec RLS

Toutes les tables ont **Row Level Security activé**. Les politiques contrôlent qui peut lire/écrire chaque ligne.

### Migrations

Les migrations SQL sont dans `supabase/migrations/` et appliquées dans l'ordre chronologique. Chaque fichier contient un commentaire descriptif en début de fichier.

### Fonctions RPC importantes

| Fonction | Rôle |
|----------|------|
| `get_leaderboard(limit, offset)` | Classement global paginé |
| `get_friends_leaderboard(uid, limit, offset)` | Classement amis |
| `get_user_rank(uid)` | Rang d'un utilisateur |
| `get_daily_leaderboard(day_key, limit)` | Classement journalier |
| `claim_daily_reward(uid)` | Réclamer la récompense journalière |
| `get_user_daily_bets_count(uid, date)` | Nombre de paris du jour |
| `create_challenge_with_matches(...)` | Création atomique d'un challenge |
| `log_diamond_gain(uid, amount, source)` | Enregistrer un gain de diamond |
| `is_user_premium(uid)` | Vérifier le statut premium |
| `get_tap_earn_status(uid)` | Statut tap-to-earn du jour |
| `increment_tap_earn_tokens(uid, tokens)` | Incrémenter le compteur tap |

### Triggers automatiques

| Trigger | Table | Rôle |
|---------|-------|------|
| `handle_new_user` | `auth.users` | Crée le profil à l'inscription |
| `process_referral_on_first_login` | `auth.users` | Attribue les récompenses parrainage |
| `check_premium_before_challenge_entry` | `challenge_entries` | Bloque les non-premium |
| `auto_resolve_challenge_predictions` | `matches` | Résout les prédictions quand un match se termine |
| `auto_expire_premium` | `profiles` | Désactive le premium expiré |

### pg_cron (tâches planifiées)

- Résolution automatique des paris toutes les X minutes
- Nettoyage des vieux matchs/paris

---

## 7. Edge Functions Supabase

Fonctions serverless Deno déployées sur Supabase.

| Fonction | Déclencheur | Rôle |
|----------|-------------|------|
| `sync-matches` | Planifiée (cron) | Synchronise les matchs depuis The Odds API |
| `resolve-bets` | Planifiée (cron) | Résout les paris des matchs terminés |
| `stripe-checkout` | Appel client | Crée une session de paiement Stripe |
| `stripe-webhook` | Webhook Stripe | Met à jour le statut premium après paiement |

Toutes les Edge Functions :
- Incluent les en-têtes CORS complets
- Wrappent leur logique dans un bloc `try/catch`
- Utilisent `SUPABASE_SERVICE_ROLE_KEY` pour les opérations privilégiées

---

## 8. Gestion d'état (Zustand)

Stores définis dans `lib/store.ts` :

| Store | Persistance | Rôle |
|-------|-------------|------|
| `useUserStore` | localStorage | Soldes tokens/diamonds/tickets |
| `useBetStore` | Mémoire | Sélections en cours (bet slip) |
| `useUserBetsStore` | localStorage | Historique des paris placés |
| `useMatchStatusStore` | Mémoire | Cache des statuts de matchs |
| `useCacheStore` | Mémoire | Cache API avec TTL |
| `useBetSlipUIStore` | Mémoire | État UI du bet slip |
| `useNavigationStore` | Mémoire | Onglet/sport actif |
| `useBadgeStore` | Mémoire | Notifications de nouveaux résultats |
| `useTutorialStore` | Mémoire | Affichage du tutoriel |

---

## 9. Système de cache

Le `useCacheStore` gère un cache en mémoire avec TTL :

| Données | TTL | Note sécurité |
|---------|-----|---------------|
| Matchs | 5 minutes | — |
| Paris | 3 minutes | — |
| Profil | 2 minutes | Valide le `userId` pour éviter les fuites |
| Nombre paris/jour | 3 minutes | — |

**Invalidation** :
- Expiration automatique par TTL
- Nettoyage forcé à la déconnexion (`useCacheStore.clearCache()`)
- Bypass forcé via `refreshProfile()` avec `forceRefresh=true`

**Sécurité** : Le cache du profil stocke le `userId` associé. Au moment de lire le cache, le `userId` demandé est comparé à celui stocké — empêche les fuites entre sessions.

---

## 10. Authentification

### Flux de connexion

```
Client                    Auth Context              Supabase
  │                           │                        │
  ├──signIn(email, pwd)───────►│                        │
  │                           ├──signInWithPassword────►│
  │                           │◄───────session──────────┤
  │                           ├──fetchProfile(uid)──────►│
  │                           │◄───────profil───────────┤
  │◄──user + profile──────────┤                        │
```

### Flux d'inscription

```
Client                    Auth Context              Supabase
  │                           │                        │
  ├──signUp(email, pwd, user, ref?)──►│               │
  │                           ├──check username────────►│
  │                           ├──auth.signUp(metadata)─►│
  │                           │  (inclut: username, referrer_id)
  │                           │                        │──► trigger handle_new_user
  │                           │                        │    (crée profiles row)
  │                           ├──wait 1s──────────────►│
  │                           ├──fetchProfile(uid)──────►│
  │◄──user + profile──────────┤                        │
  │                           │── POST /api/referrals ──►│ (si ref fourni)
```

### Déconnexion (sécurisée)

1. `supabase.auth.signOut()`
2. `useCacheStore.getState().clearCache()` — efface tous les caches
3. Supprime les données de `sessionStorage` et `localStorage`
4. `user` et `profile` mis à `null`

---

## 11. Interactions entre modules

### Placement d'un pari → Classement journalier

```
POST /api/bets/place
  │
  ├── Valide auth (JWT)
  ├── Vérifie limite quotidienne (5 paris)
  ├── Vérifie solde suffisant
  ├── INSERT bets (is_win=NULL)
  ├── UPDATE profiles (déduction solde)
  └── Retourne bet_id + nouveau solde

          ... Match se termine ...

POST /api/bets/resolve  (ou cron Edge Function)
  │
  ├── UPDATE matches (status='finished', result='A'|'Draw'|'B')
  ├── lib/bet-resolution.resolveMatchBets(matchId, result)
  │   ├── Pour chaque pari gagnant :
  │   │   ├── UPDATE profiles (+tokens/diamonds, +won_bets)
  │   │   ├── UPDATE bets (is_win=true, tokens_won, diamonds_won)
  │   │   └── log_diamond_gain(uid, amount, 'bet_win')  ──► daily_diamond_ledger
  │   └── Pour chaque pari perdant :
  │       └── UPDATE bets (is_win=false)
  └── resolveAffectedComboBets(matchId)
```

### Classement journalier → Récompense journalière

```
daily_diamond_ledger (accumulation pendant la journée J-1)
  │
  ▼
GET /api/daily-reward/status
  ├── Calcule "hier" (Europe/Paris)
  ├── Agrège daily_diamond_ledger par user pour J-1
  ├── Calcule le rang de l'utilisateur
  └── Retourne status + rank + reward_amount

POST /api/daily-reward/claim
  ├── Appelle RPC claim_daily_reward(uid)
  │   ├── Vérifie non déjà réclamé
  │   ├── Calcule rang final J-1
  │   ├── UPDATE profiles (+tokens)
  │   └── INSERT daily_leaderboard_rewards_claims
  └── Retourne rank + reward_tokens
```

### Inscription + Parrainage

```
signUp(email, pwd, username, referrerId)
  │
  ├── Supabase auth.signUp()
  │   └── trigger handle_new_user → INSERT profiles (tokens=1000, diamonds=0)
  │
  └── POST /api/referrals { referrerId, referredId }
      ├── Retry x5 (nouveau profil peut ne pas être visible immédiatement)
      ├── INSERT referrals (referrer_id, referred_id)
      └── trigger process_referral_rewards
          ├── UPDATE profiles referrer (+10 diamonds)
          ├── UPDATE profiles referred (+10 diamonds)
          ├── log_diamond_gain(referrer, 10, 'referral')
          ├── log_diamond_gain(referred, 10, 'referral')
          └── INSERT friendships (accepted)
```

---

## 12. Intégrations externes

### The Odds API

- Endpoint : `https://api.the-odds-api.com/v4/sports/{league}/odds/`
- Paramètres : `regions=eu&markets=h2h&apiKey={ODDS_API_KEY}`
- Utilisé pour : récupérer les cotes réelles pour les challenges
- Timeout : 8 secondes par ligue
- Quota : limité (le dépassement retourne HTTP 401)
- Clé stockée dans les secrets Supabase (`ODDS_API_KEY`)

### Stripe

- Checkout : Edge Function `stripe-checkout` crée une session
- Webhook : Edge Function `stripe-webhook` écoute les événements `checkout.session.completed`
- Action : met à jour `profiles.is_premium` ou `profiles.premium_until`

### Cloudinary

- Utilisé pour : stockage des avatars utilisateurs
- Configuration dans `lib/cloudinary.ts`

### Supabase Storage

- Avatars utilisateurs
- Images d'équipes (cache dans `team_images_cache`)
