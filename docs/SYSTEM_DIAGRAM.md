# EazyBet — Diagramme global du système

Ce document contient l'ensemble des diagrammes du système EazyBet : modules, flux de données, dépendances backend et logique économique. Les diagrammes utilisent la syntaxe **Mermaid** (rendue par GitHub, GitLab, Notion, Obsidian, etc.).

---

## Table des matières

1. [Architecture globale des modules](#1-architecture-globale-des-modules)
2. [Flux d'authentification et de session](#2-flux-dauthentification-et-de-session)
3. [Flux de placement et résolution d'un pari](#3-flux-de-placement-et-résolution-dun-pari)
4. [Flux du classement journalier et récompense](#4-flux-du-classement-journalier-et-récompense)
5. [Flux du challenge hebdomadaire](#5-flux-du-challenge-hebdomadaire)
6. [Flux du parrainage](#6-flux-du-parrainage)
7. [Logique économique — circulation des monnaies](#7-logique-économique--circulation-des-monnaies)
8. [Cycle de vie d'une saison](#8-cycle-de-vie-dune-saison)
9. [Dépendances backend (tables et fonctions)](#9-dépendances-backend-tables-et-fonctions)
10. [États d'un pari](#10-états-dun-pari)
11. [États d'un match](#11-états-dun-match)
12. [Arbre de décision — placement d'un pari](#12-arbre-de-décision--placement-dun-pari)
13. [Arbre de décision — réclamation de récompense journalière](#13-arbre-de-décision--réclamation-de-récompense-journalière)

---

## 1. Architecture globale des modules

```mermaid
graph TB
    subgraph FRONTEND["FRONTEND — Next.js / React"]
        direction TB
        Pages["Pages\n/ · /airdrop · /classement\n/challenges · /profil · /admin"]
        Components["Composants React\nmatch-card · bet-slip · tap-to-earn\nchallenge-* · daily-leaderboard-*"]
        AuthCtx["lib/auth-context.tsx\nSession + Profil utilisateur"]
        Stores["Zustand Stores\nuseUserStore · useBetStore\nuseCacheStore · useUserBetsStore"]
        Pages --> Components
        Components --> AuthCtx
        Components --> Stores
        AuthCtx --> Stores
    end

    subgraph API["API — Next.js Route Handlers (app/api/**)"]
        direction TB
        AuthAPI["Auth\n/login · /register · /logout\n/forgot-password · /update-password"]
        BetsAPI["Paris\n/bets/place · /bets/resolve\n/bets/results · /bets/cleanup"]
        UserAPI["Utilisateur\n/user/profile · /user/tap-earn\n/user/update-profile · /user/reset"]
        RewardAPI["Récompenses\n/daily-reward/claim · /daily-reward/status"]
        LeaderAPI["Classements\n/leaderboard · /daily-leaderboard"]
        SocialAPI["Social\n/friends · /friends/requests · /referrals"]
        ChallengeAPI["/challenges/weekly"]
        MatchAPI["/matches · /matches/sync-real\n/matches/resolve · /matches/add-demo"]
    end

    subgraph SUPABASE["SUPABASE — Backend"]
        direction TB
        subgraph DB["PostgreSQL + RLS"]
            profiles[(profiles)]
            matches[(matches)]
            bets[(bets)]
            combobets[(combo_bets)]
            challenges[(challenges)]
            ledger[(daily_diamond_ledger)]
            rewards[(daily_leaderboard_rewards_claims)]
            tap_limits[(tap_earn_daily_limits)]
            friendships[(friendships)]
            referrals[(referrals)]
        end
        subgraph RPC["Fonctions RPC"]
            rpc1["get_leaderboard\nget_daily_leaderboard\nget_friends_leaderboard"]
            rpc2["claim_daily_reward\nlog_diamond_gain\ncreate_challenge_with_matches"]
            rpc3["get_user_daily_bets_count\nis_user_premium\nincrement_tap_earn_tokens"]
        end
        subgraph EDGE["Edge Functions (Deno)"]
            ef1["sync-matches\n(cron — sync Odds API)"]
            ef2["resolve-bets\n(cron — résolution auto)"]
            ef3["stripe-checkout\nstripe-webhook"]
        end
        SupaAuth["Supabase Auth\n(JWT + sessions)"]
    end

    subgraph EXTERNAL["SERVICES EXTERNES"]
        OddsAPI["The Odds API\n(cotes en temps réel)"]
        Stripe["Stripe\n(paiements premium)"]
        Cloudinary["Cloudinary\n(avatars & images)"]
    end

    FRONTEND -->|"JWT Bearer"| API
    API -->|"supabase-js"| DB
    API -->|"RPC calls"| RPC
    FRONTEND -->|"supabase-js (anon key)"| SupaAuth
    FRONTEND -->|"supabase-js (anon key)"| DB
    EDGE -->|"service role key"| DB
    ef1 -->|"HTTP GET"| OddsAPI
    ChallengeAPI -->|"HTTP GET"| OddsAPI
    ef3 <-->|"Webhook / API"| Stripe
    UserAPI -->|"Upload"| Cloudinary
```

---

## 2. Flux d'authentification et de session

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant FE as Frontend (React)
    participant AC as auth-context.tsx
    participant SA as Supabase Auth
    participant DB as PostgreSQL (profiles)

    Note over U,DB: INSCRIPTION
    U->>FE: signUp(email, pwd, username, ref?)
    FE->>DB: SELECT profiles WHERE username=? (vérif unicité)
    DB-->>FE: OK (username disponible)
    FE->>SA: auth.signUp({ email, pwd, metadata: {username, referrer_id} })
    SA-->>FE: { user, session }
    SA->>DB: TRIGGER handle_new_user → INSERT profiles (tokens=1000, diamonds=0)
    FE->>FE: wait 1s (propagation auth)
    FE->>DB: SELECT profiles WHERE id=user.id
    DB-->>FE: profil créé
    FE->>AC: setUser + setProfile
    FE-->>+FE: POST /api/referrals (si ref fourni)

    Note over U,DB: CONNEXION
    U->>FE: signIn(email, pwd)
    FE->>SA: auth.signInWithPassword()
    SA-->>FE: { user, session: {access_token} }
    FE->>DB: SELECT profiles WHERE id=user.id
    DB-->>FE: profil complet
    FE->>AC: setUser + setProfile (avec cache userId)

    Note over U,DB: DÉCONNEXION (sécurisée)
    U->>FE: signOut()
    FE->>SA: auth.signOut()
    FE->>FE: clearCache() ← efface TOUS les caches
    FE->>FE: sessionStorage.clear()
    FE->>AC: setUser(null) + setProfile(null)
```

---

## 3. Flux de placement et résolution d'un pari

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant FE as Frontend
    participant API as POST /api/bets/place
    participant DB as PostgreSQL
    participant RES as POST /api/bets/resolve
    participant BRL as lib/bet-resolution.ts

    Note over U,BRL: PLACEMENT DU PARI
    U->>FE: Sélectionne match + cote + montant
    FE->>API: POST { match_id, amount, choice, stakeType }
    API->>API: Vérifie JWT (requireAuth)
    API->>DB: RPC get_user_daily_bets_count(uid)
    DB-->>API: count (doit être < 5)
    API->>DB: SELECT profiles WHERE id=uid (solde)
    DB-->>API: { tokens, diamonds }
    API->>API: Vérifie solde suffisant
    API->>DB: INSERT bets { ..., is_win=NULL }
    API->>DB: UPDATE profiles SET tokens=tokens-amount
    DB-->>API: { bet_id, new_balance }
    API-->>FE: { bet, new_balance }
    FE->>FE: Update Zustand stores (solde, bets)

    Note over U,BRL: RÉSOLUTION (après match terminé)
    RES->>BRL: resolveAllFinishedMatches()
    BRL->>DB: SELECT matches WHERE status='finished' AND result IS NOT NULL
    loop Pour chaque match terminé
        BRL->>DB: SELECT bets WHERE match_id=? AND is_win IS NULL
        loop Pour chaque pari en attente
            BRL->>BRL: compare bet.choice vs match.result
            alt Pari GAGNÉ
                BRL->>DB: UPDATE profiles SET tokens+=gain, diamonds+=bonus, won_bets+=1
                BRL->>DB: UPDATE bets SET is_win=true, tokens_rewarded=X, diamonds_rewarded=Y
                BRL->>DB: RPC log_diamond_gain(uid, diamonds, 'bet_win')
            else Pari PERDU
                BRL->>DB: UPDATE bets SET is_win=false
            end
        end
        BRL->>BRL: resolveAffectedComboBets(matchId)
    end
```

---

## 4. Flux du classement journalier et récompense

```mermaid
flowchart TD
    A["Pari gagné / Combo gagné / Parrainage"] -->|"diamonds gagnés"| B

    B["log_diamond_gain(uid, amount, source)\nSECURITY DEFINER"]
    B --> C[("daily_diamond_ledger\nuser_id · amount · source · day_key")]

    C --> D["Vue: daily_diamond_leaderboard_today\nAgrégation SUM(amount) par user\npour day_key = aujourd'hui"]

    C --> E["Vue: daily_diamond_leaderboard_yesterday\nAgrégation SUM(amount) par user\npour day_key = hier"]

    E --> F["GET /api/daily-reward/status\nCalcule rang de l'utilisateur pour J-1"]

    F --> G{Rang ≤ 100 ?}
    G -->|Non| H["status: not_eligible\nRécompense: 0 token"]
    G -->|Oui| I["Calcule montant selon tier"]

    I --> J{"Rang #1 → 2000 tokens\nRang #2-3 → 1200 tokens\nRang #4-10 → 600 tokens\nRang #11-50 → 250 tokens\nRang #51-100 → 100 tokens"}

    J --> K["POST /api/daily-reward/claim\nRPC claim_daily_reward(uid)"]

    K --> L{Déjà réclamé ?}
    L -->|Oui| M["Retourne données existantes\nIdempotent"]
    L -->|Non| N["UPDATE profiles SET tokens+=reward\nINSERT daily_leaderboard_rewards_claims\n(user_id, day_key) UNIQUE"]

    N --> O["Récompense créditée"]

    style C fill:#1a3a5c,color:#fff
    style J fill:#2d5a1b,color:#fff
    style N fill:#2d5a1b,color:#fff
```

---

## 5. Flux du challenge hebdomadaire

```mermaid
flowchart TD
    A["GET /api/challenges/weekly"] --> B["getWeeklyChallenge(supabase)\nlib/challenges/weeklyChallenge.ts"]

    B --> C{Challenge actif\ncette semaine ?}

    C -->|"Oui (trouvé en DB)"| D["Récupère challenge_matches\nCompte participants depuis challenge_entries"]
    D --> Z["Retourne challenge + participants_count"]

    C -->|"Non"| E["Appel The Odds API\npour chaque ligue supportée\n(timeout 8s/ligue)"]

    E --> F{API Key disponible\net quota non épuisé ?}

    F -->|Non| G["Retourne erreur API\n(pas de challenge créé)"]

    F -->|Oui| H["Filtre matchs :\n- dans la plage semaine en cours\n- après l'heure actuelle\n- marché h2h uniquement"]

    H --> I{Matchs trouvés ?}
    I -->|Non| G

    I -->|Oui| J["RPC create_challenge_with_matches(\n  name, start_date, end_date,\n  match_ids[], premium_required=true\n)\nSECURITY DEFINER"]

    J --> K["INSERT challenges\nINSERT challenge_matches (lié aux matches existants)"]
    K --> Z

    Z --> L["Frontend affiche :\n- Matchs du challenge\n- Countdown fin de semaine\n- Bouton rejoindre (si premium)"]

    L --> M{Utilisateur\npremium ?}
    M -->|Non| N["Bouton désactivé\nMessage 'Premium requis'"]
    M -->|Oui| O["INSERT challenge_entries\nTRIGGER check_premium_before_challenge_entry\n(double vérification DB)"]

    O --> P["Saisie des pronostics\n(score domicile + extérieur par match)\nINSERT challenge_predictions"]

    P --> Q["Match se termine → TRIGGER\nauto_resolve_challenge_predictions\ncalculate_challenge_points()"]

    Q --> R{"Score exact ?\n→ (100×cote)+150 pts\nBon résultat ?\n→ 100×cote pts\nMauvais ?\n→ 0 pt"}

    R --> S["UPDATE challenge_predictions.points_earned\nUPDATE challenge_grids.total_points"]

    style J fill:#1a3a5c,color:#fff
    style O fill:#1a3a5c,color:#fff
    style R fill:#2d5a1b,color:#fff
```

---

## 6. Flux du parrainage

```mermaid
sequenceDiagram
    actor A as Parrain (utilisateur A)
    actor B as Parrainé (nouvel utilisateur B)
    participant FE as Frontend
    participant API as /api/referrals
    participant DB as PostgreSQL
    participant TRG as Trigger DB

    A->>FE: Copie son lien de parrainage
    Note over A: {APP_URL}/auth?ref={userId_A}

    B->>FE: Visite le lien et s'inscrit
    FE->>FE: Stocke referrer_id=userId_A dans metadata
    FE->>DB: auth.signUp({ metadata: { referrer_id: userId_A } })
    DB->>DB: TRIGGER handle_new_user → INSERT profiles B
    Note over DB: profiles B: tokens=1000, diamonds=0

    FE->>API: POST /api/referrals { referrerId: A, referredId: B }
    Note over API: Retry x5 (1s entre chaque) si profil B pas encore visible
    API->>DB: Vérifie profiles A et B existent
    API->>DB: INSERT referrals { referrer_id: A, referred_id: B }

    DB->>TRG: TRIGGER process_referral_rewards
    TRG->>DB: UPDATE profiles A SET diamonds += 10
    TRG->>DB: UPDATE profiles B SET diamonds += 10
    TRG->>DB: log_diamond_gain(A, 10, 'referral')
    TRG->>DB: log_diamond_gain(B, 10, 'referral')
    TRG->>DB: INSERT friendships { user_id: A, friend_id: B, status: 'accepted' }

    DB-->>API: Referral créé + récompenses attribuées
    API-->>FE: { message: "Referral reward granted" }

    Note over DB: Impact classement journalier :\n+10 diamonds loggés dans daily_diamond_ledger\npour A et B
```

---

## 7. Logique économique — circulation des monnaies

```mermaid
flowchart LR
    subgraph SOURCES["SOURCES DE TOKENS"]
        direction TB
        S1["Solde initial\n+1 000 tokens\n(inscription)"]
        S2["Tap-to-Earn\nmax 21 000 tokens/jour\n1 token/tap"]
        S3["Récompenses journalières\n100 → 2 000 tokens/jour\n(selon rang classement)"]
        S4["Gains de paris en tokens\nmise × cote"]
    end

    subgraph SOURCES_D["SOURCES DE DIAMONDS"]
        direction TB
        D1["Solde initial\n0 diamond\n(inscription)"]
        D2["Bonus paris tokens\n1% du profit\n(ex: profit 150 tokens → 1 diamond)"]
        D3["Parrainage\n+10 diamonds\n(parrain ET parrainé)"]
        D4["Paris en diamonds\nmise × cote en diamonds"]
    end

    subgraph WALLET["PORTEFEUILLE UTILISATEUR"]
        direction TB
        T["TOKENS\n(monnaie principale)"]
        DI["DIAMONDS\n(monnaie premium)"]
    end

    subgraph USAGE_T["USAGE DES TOKENS"]
        direction TB
        U1["Mises de paris\n(déduit immédiatement)"]
    end

    subgraph USAGE_D["USAGE DES DIAMONDS"]
        direction TB
        U2["Mises de paris diamonds\n(déduit immédiatement)"]
        U3["Classement journalier\n(diamonds gagnés = score du jour)"]
        U4["Classement global\n(leaderboard_score cumulatif)"]
    end

    subgraph LEADERBOARD["CLASSEMENTS"]
        direction TB
        L1["Classement journalier\n(diamonds gagnés ce jour)\n→ récompense tokens J+1"]
        L2["Classement global\n(leaderboard_score cumulatif)\n→ prestige + statut"]
    end

    S1 --> T
    S2 --> T
    S3 --> T
    S4 --> T

    D1 --> DI
    D2 --> DI
    D3 --> DI
    D4 --> DI

    T --> U1
    U1 -->|"Si pari gagné"| T
    U1 -->|"Si pari gagné\n(bonus 1% profit)"| DI

    DI --> U2
    U2 -->|"Si pari gagné"| DI

    DI -->|"log_diamond_gain()"| U3
    DI -->|"leaderboard_score +="| U4

    U3 --> L1
    U4 --> L2

    L1 -->|"Tokens récompense\nle lendemain matin"| T

    style T fill:#b8860b,color:#fff
    style DI fill:#1a5276,color:#fff
    style L1 fill:#1a3a5c,color:#fff
    style L2 fill:#1a3a5c,color:#fff
```

---

## 8. Cycle de vie d'une saison

```mermaid
flowchart TD
    A["Debut de saison\n(1er du mois, 00h00 Paris)"] --> B["Tous les joueurs :\nprofiles.diamonds = 0\nClassement vierge"]

    B --> C["Joueurs accumulent\ndes diamonds\n(paris, parrainages, bonus)"]

    C --> D["Classement saisonnier\nen temps reel\n(ORDER BY diamonds DESC)"]

    D --> E["Countdown visible\ndans /classement\n(Timer Saison N)"]

    E --> F{"Fin de saison ?\n(1er du mois suivant\n00h00 Paris)"}

    F -->|Non| C

    F -->|Oui| G["Distribution des recompenses\nselon classement final"]

    G --> H["Reset global :\nprofiles.diamonds = 0\npour TOUS les joueurs"]

    H --> I["Saison N+1\ndemarre immediatement"]

    I --> A

    subgraph PRESERVE["Donnees PRESERVEES au reset"]
        P1["profiles.tokens"]
        P2["profiles.total_bets / won_bets"]
        P3["bets / combo_bets (historique)"]
        P4["daily_diamond_ledger (historique)"]
        P5["Statut premium / amis / parrainages"]
    end

    H -.->|"NE touche PAS"| PRESERVE

    style A fill:#1a5c1a,color:#fff
    style G fill:#b8860b,color:#fff
    style H fill:#8b0000,color:#fff
    style I fill:#1a5c1a,color:#fff
    style PRESERVE fill:#1a3a5c,color:#fff
```

---

## 9. Dépendances backend (tables et fonctions)

```mermaid
erDiagram
    profiles {
        uuid id PK
        text username
        integer tokens
        integer diamonds
        boolean is_premium
        timestamptz premium_until
        bigint leaderboard_score
    }

    matches {
        uuid id PK
        text team_a
        text team_b
        text status
        text result
        decimal odds_a
        decimal odds_draw
        decimal odds_b
    }

    bets {
        uuid id PK
        uuid user_id FK
        uuid match_id FK
        integer amount
        text choice
        boolean is_win
        text bet_currency
    }

    combo_bets {
        uuid id PK
        uuid user_id FK
        boolean is_win
        text bet_currency
    }

    combo_bet_selections {
        uuid id PK
        uuid combo_bet_id FK
        uuid match_id FK
        text choice
    }

    challenges {
        uuid id PK
        text status
        boolean premium_required
        timestamptz start_date
        timestamptz end_date
    }

    challenge_matches {
        uuid id PK
        uuid challenge_id FK
        uuid match_id FK
        integer order_position
    }

    challenge_grids {
        uuid id PK
        uuid challenge_id FK
        uuid user_id FK
        integer total_points
        boolean is_validated
    }

    challenge_predictions {
        uuid id PK
        uuid grid_id FK
        uuid challenge_match_id FK
        integer points_earned
        boolean is_resolved
    }

    challenge_entries {
        uuid id PK
        uuid user_id FK
        uuid challenge_id FK
    }

    daily_diamond_ledger {
        uuid id PK
        uuid user_id FK
        integer amount
        text source
        date day_key
    }

    daily_leaderboard_rewards_claims {
        uuid id PK
        uuid user_id FK
        date day_key
        integer rank
        integer reward_tokens
    }

    tap_earn_daily_limits {
        uuid id PK
        uuid user_id FK
        date date
        integer tokens_earned
    }

    friendships {
        uuid id PK
        uuid user_id FK
        uuid friend_id FK
        text status
    }

    referrals {
        uuid id PK
        uuid referrer_id FK
        uuid referred_id FK
        boolean rewarded
    }

    profiles ||--o{ bets : "place"
    profiles ||--o{ combo_bets : "place"
    profiles ||--o{ challenge_grids : "participe"
    profiles ||--o{ challenge_entries : "inscrit"
    profiles ||--o{ daily_diamond_ledger : "gagne"
    profiles ||--o{ daily_leaderboard_rewards_claims : "réclame"
    profiles ||--o{ tap_earn_daily_limits : "tape"
    profiles ||--o{ friendships : "ami"
    profiles ||--o{ referrals : "parraine"

    matches ||--o{ bets : "reçoit"
    matches ||--o{ combo_bet_selections : "reçoit"
    matches ||--o{ challenge_matches : "inclus dans"

    challenges ||--o{ challenge_matches : "contient"
    challenges ||--o{ challenge_grids : "reçoit"
    challenges ||--o{ challenge_entries : "reçoit"

    challenge_grids ||--o{ challenge_predictions : "contient"
    challenge_matches ||--o{ challenge_predictions : "reçoit"

    combo_bets ||--o{ combo_bet_selections : "contient"
```

---

## 10. États d'un pari

```mermaid
stateDiagram-v2
    [*] --> PENDING : POST /api/bets/place\n(match.status = 'upcoming')

    PENDING --> WON : bet.choice == match.result\n→ tokens/diamonds crédités\n→ log_diamond_gain() appelé
    PENDING --> LOST : bet.choice != match.result\n→ aucun crédit

    WON --> [*]
    LOST --> [*]

    note right of PENDING
        is_win = NULL
        Solde déjà déduit
        En attente de résolution
    end note

    note right of WON
        is_win = true
        tokens_rewarded = floor(mise × cote)
        diamonds_rewarded = floor(profit × 0.01)
        [si pari en diamonds: diamonds_rewarded = floor(mise × cote)]
    end note

    note right of LOST
        is_win = false
        Aucun remboursement
        Mise perdue
    end note
```

---

## 11. États d'un match

```mermaid
stateDiagram-v2
    [*] --> UPCOMING : Créé (API sync ou admin)

    UPCOMING --> LIVE : Début du match\n(mise à jour manuelle ou cron)
    UPCOMING --> FINISHED : Résolution directe (admin)

    LIVE --> FINISHED : Fin du match\n+ result = 'A' | 'Draw' | 'B'\n+ score_home / score_away

    FINISHED --> [*]

    note right of UPCOMING
        Paris acceptés
        Défaut à la création
    end note

    note right of LIVE
        Aucun nouveau pari accepté
        Paris existants en attente
    end note

    note right of FINISHED
        Déclenche resolve_bets
        Déclenche resolve challenge predictions
        Paris résolus définitivement
    end note
```

---

## 12. Arbre de décision — placement d'un pari

```mermaid
flowchart TD
    A["Utilisateur clique sur une cote"] --> B{Authentifié ?}
    B -->|Non| C["Redirect vers /auth"]
    B -->|Oui| D{Match en statut\n'upcoming' ?}
    D -->|Non| E["Erreur : Match non disponible"]
    D -->|Oui| F{Paris du jour < 5 ?}
    F -->|Non| G["Erreur 429 :\nLimite journalière atteinte\n(reset minuit Paris)"]
    F -->|Oui| H{Monnaie sélectionnée ?}

    H -->|"Tokens (défaut)"| I{tokens >= montant ?}
    H -->|"Diamonds"| J{diamonds >= montant ?}

    I -->|Non| K["Erreur : Solde insuffisant"]
    J -->|Non| K

    I -->|Oui| L["INSERT bets\nUPDATE profiles (tokens -= montant)\nis_win = NULL"]
    J -->|Oui| M["INSERT bets\nUPDATE profiles (diamonds -= montant)\nis_diamond_bet = true\nis_win = NULL"]

    L --> N["Retourne bet_id + nouveau solde"]
    M --> N

    N --> O["Frontend met à jour Zustand stores"]

    style C fill:#8b0000,color:#fff
    style E fill:#8b0000,color:#fff
    style G fill:#8b0000,color:#fff
    style K fill:#8b0000,color:#fff
    style N fill:#1a5c1a,color:#fff
```

---

## 13. Arbre de décision — réclamation de récompense journalière

```mermaid
flowchart TD
    A["Utilisateur ouvre le popup\nRécompense journalière"] --> B["GET /api/daily-reward/status\n(heure de Paris)"]

    B --> C["Calcule 'hier' en Europe/Paris"]
    C --> D["Agrège daily_diamond_ledger\npour day_key = hier\npar utilisateur"]
    D --> E["Détermine le rang de l'utilisateur"]

    E --> F{Rang ≤ 100 ?}
    F -->|Non| G["status: 'not_eligible'\nAucune récompense"]

    F -->|Oui| H{Déjà réclamé\naujourd'hui ?}
    H -->|Oui| I["status: 'already_claimed'\nAffiche la récompense déjà reçue"]

    H -->|Non| J["status: 'claimable'\nAffiche rang + montant"]

    J --> K["Utilisateur clique 'Réclamer'"]
    K --> L["POST /api/daily-reward/claim\nRPC claim_daily_reward(uid)"]

    L --> M{Contrainte UNIQUE\n(user_id, day_key) ?}
    M -->|"Conflit (déjà en DB)"| N["Retourne données existantes\n(idempotent)"]
    M -->|"Pas de conflit"| O["UPDATE profiles\nSET tokens += reward\nINSERT daily_leaderboard_rewards_claims"]

    O --> P["Tokens crédités\nAffichage confirmation"]

    subgraph TIERS["Tiers de récompense"]
        T1["#1 → 2 000 tokens"]
        T2["#2-3 → 1 200 tokens"]
        T3["#4-10 → 600 tokens"]
        T4["#11-50 → 250 tokens"]
        T5["#51-100 → 100 tokens"]
    end

    J -.->|"Calcul via"| TIERS

    style G fill:#8b0000,color:#fff
    style P fill:#1a5c1a,color:#fff
    style TIERS fill:#1a3a5c,color:#fff
```
