# EazyBet — Modèle Économique Complet

Référence exhaustive de toutes les devises, flux d'entrée/sortie, formules de calcul et équilibres de l'économie EazyBet. Ce document est la source de vérité pour tout changement touchant les tokens, les diamonds, le premium ou les récompenses.

---

## Table des matières

1. [Vue d'ensemble des devises](#1-vue-densemble-des-devises)
2. [Sources de tokens](#2-sources-de-tokens)
3. [Sources de diamonds](#3-sources-de-diamonds)
4. [Dépenses de tokens](#4-dépenses-de-tokens)
5. [Dépenses de diamonds](#5-dépenses-de-diamonds)
6. [Formules de calcul des gains (paris)](#6-formules-de-calcul-des-gains-paris)
7. [Système de paris combinés](#7-système-de-paris-combinés)
8. [Classement journalier (Daily Leaderboard)](#8-classement-journalier-daily-leaderboard)
9. [Classement global (Global Leaderboard)](#9-classement-global-global-leaderboard)
10. [Système de parrainage](#10-système-de-parrainage)
11. [Système Premium (Stripe)](#11-système-premium-stripe)
12. [Challenges hebdomadaires (Premium)](#12-challenges-hebdomadaires-premium)
13. [Tap-to-Earn](#13-tap-to-earn)
14. [Soldes de départ (Nouvel utilisateur)](#14-soldes-de-départ-nouvel-utilisateur)
15. [Schéma de circulation des devises](#15-schéma-de-circulation-des-devises)
16. [Risques d'inflation identifiés](#16-risques-dinflation-identifiés)
17. [Tableau de bord des paramètres économiques](#17-tableau-de-bord-des-paramètres-économiques)

---

## 1. Vue d'ensemble des devises

EazyBet utilise **deux devises internes** et **un statut premium** (monnaie réelle via Stripe) :

| Devise | Symbole | Rôle | Stocké dans |
|--------|---------|------|-------------|
| **Tokens** | `🪙` | Monnaie principale de jeu. Misée sur les paris. Gagnée en jouant. | `profiles.tokens` |
| **Diamonds** | `💎` | Monnaie de prestige. Gagnée en gagnant des paris tokens. Classement journalier. | `profiles.diamonds` |
| **Premium** | `⭐` | Statut acheté en euros (Stripe). Débloque les Challenges. | `profiles.is_premium` + `profiles.premium_until` |

### Isolation des systèmes

```
Tokens ─────────────────── Jeu principal (paris, tap-to-earn)
Diamonds ────────────────── Prestige + Classement journalier
Premium (€) ─────────────── Accès aux Challenges hebdomadaires
Challenge Points ─────────── Système interne aux Challenges, pas de conversion
```

Les Challenges sont **totalement isolés** de l'économie principale : ils utilisent un système de POINTS propre qui n'interagit jamais avec les tokens ou diamonds en circulation.

---

## 2. Sources de tokens

### 2.1 Solde initial

```
Nouvel utilisateur → +1 000 tokens (trigger handle_new_user)
```
Source : trigger `handle_new_user` sur `auth.users` AFTER INSERT

---

### 2.2 Gain de pari tokens (simple)

```
Pari token gagné → tokens_rewarded = floor(tokens_staked × odds)
```
Le montant total remboursé inclut la mise. Exemple : mise 100 tokens sur cote 2.5 → gain = 250 tokens (net = +150 tokens).

Source : `lib/bet-resolution.ts:27` / `supabase/functions/resolve-bets`

---

### 2.3 Récompense classement journalier

Chaque jour à minuit (heure Paris), le classement de la veille est figé. Les utilisateurs classés top 100 peuvent réclamer des tokens :

| Rang | Récompense tokens |
|------|-------------------|
| 1 | **2 000 tokens** |
| 2 – 3 | **1 200 tokens** |
| 4 – 10 | **600 tokens** |
| 11 – 50 | **250 tokens** |
| 51 – 100 | **100 tokens** |
| 101+ | 0 tokens |

**Protection anti-double claim :** `UNIQUE (user_id, day_key)` sur `daily_leaderboard_rewards_claims`

Source : `app/api/daily-reward/status/route.ts:186-196` / RPC `claim_daily_reward()`

---

### 2.4 Tap-to-Earn

```
1 tap = 1 token
Limite : 100 taps/jour
Fenêtre : réinitialisation à minuit UTC (attention : pas Paris timezone ici)
```

Source : `app/api/user/tap-earn/route.ts:5-7`

> **Note :** La constante `DAILY_TOKEN_LIMIT = 21 000` est un plafond de sécurité théorique jamais atteint en pratique. Le vrai plafond est `MAX_TAPS_PER_DAY = 100` tokens/jour.

---

### 2.5 Parrainage (récompense filleul uniquement ?)

Le trigger `process_referral_rewards` crédite des diamonds (pas de tokens) aux deux parties. Voir section 3.3.

---

## 3. Sources de diamonds

### 3.1 Bonus diamonds sur pari tokens gagné

```
profit_tokens = tokens_rewarded - tokens_staked
diamonds_bonus = floor(profit_tokens × 0.01)
```

Exemples :
| Mise | Cote | Gain tokens | Profit tokens | Bonus diamonds |
|------|------|-------------|---------------|----------------|
| 100 | 1.50 | 150 | 50 | 0 |
| 100 | 2.00 | 200 | 100 | 1 |
| 100 | 3.50 | 350 | 250 | 2 |
| 1000 | 2.00 | 2000 | 1000 | 10 |
| 1000 | 5.00 | 5000 | 4000 | 40 |

> **Observation :** Le taux 0.01 est très faible. Pour gagner 1 diamond par pari, il faut un profit d'au moins 100 tokens. Ce taux régule naturellement l'inflation de diamonds.

Source : `lib/bet-resolution.ts:28-29`

---

### 3.2 Gain de pari diamonds (simple)

```
Pari diamond gagné → diamonds_rewarded = floor(diamonds_staked × odds)
```

Seuls les diamonds misés sont concernés — aucun bonus tokens n'est généré par un pari diamonds.

Source : `lib/bet-resolution.ts:23-24`

---

### 3.3 Parrainage

```
Parrain (referrer)  → +10 diamonds
Filleul (referred)  → +10 diamonds
```

Le trigger `trigger_log_referral_diamonds` détecte une variation exacte de +10 diamonds sur le profil et l'inscrit dans `daily_diamond_ledger` avec la source `'referral'`. Ce mécanisme de détection est fragile (voir section 16).

Source : Migration `20260114182900`, trigger `trigger_log_referral_diamonds`

---

## 4. Dépenses de tokens

| Action | Coût tokens | Conditions |
|--------|-------------|------------|
| Placer un pari simple (tokens) | Montant de la mise | Match status = 'upcoming', solde suffisant, < 5 paris/jour |
| Placer un pari combiné (tokens) | Montant de la mise | Idem |
| Pari perdu | Mise définitivement perdue | Aucun remboursement |

**Limite journalière :** 5 paris par jour (combinés + simples confondus), calculée en timezone Europe/Paris via `get_user_daily_bets_count()`.

---

## 5. Dépenses de diamonds

| Action | Coût diamonds | Conditions |
|--------|---------------|------------|
| Placer un pari simple (diamonds) | Montant de la mise | Match status = 'upcoming', solde suffisant, comptabilisé dans la limite de 5 paris/jour |
| Placer un pari combiné (diamonds) | Montant de la mise | Idem |
| Pari diamond perdu | Mise définitivement perdue | Aucun remboursement |

> Les paris diamonds n'alimentent **pas** le `daily_diamond_ledger` (seuls les gains en tokens générant un bonus diamonds y sont inscrits). Un pari diamonds gagné n'est donc pas tracé dans le classement journalier.

---

## 6. Formules de calcul des gains (paris simples)

### Paris tokens

```
is_win = (choice == match.result)

Si gagné :
  tokens_rewarded = floor(tokens_staked × odds)
  profit          = tokens_rewarded - tokens_staked
  diamonds_bonus  = floor(profit × 0.01)

  profiles.tokens   += tokens_rewarded
  profiles.diamonds += diamonds_bonus
  profiles.won_bets += 1

Si perdu :
  (aucune modification du solde)
```

### Paris diamonds

```
Si gagné :
  diamonds_rewarded = floor(diamonds_staked × odds)

  profiles.diamonds += diamonds_rewarded
  profiles.won_bets += 1

Si perdu :
  (aucune modification du solde)
```

### Cotes disponibles

Les cotes proviennent de **The Odds API** (synchronisation automatique via Edge Function `sync-matches`).
Format : cotes décimales européennes (ex : 1.80, 3.40, 2.10).

---

## 7. Système de paris combinés

Un pari combiné sélectionne N matchs. La cote globale est le **produit des cotes individuelles**.

### Calcul du gain potentiel

Le gain potentiel (`potential_win`) est calculé au moment de la création du combo et stocké en DB :

```
combined_odds = odds_match1 × odds_match2 × ... × odds_matchN

Pour paris tokens :
  potential_win      = floor(tokens_staked × combined_odds)
  potential_diamonds = floor((potential_win - tokens_staked) × 0.01)

Pour paris diamonds :
  potential_win = floor(diamonds_staked × combined_odds)
```

### Condition de résolution

```
Le combo est résolu seulement quand TOUS les matchs sont 'finished'.
Le combo est gagné seulement si TOUTES les sélections sont correctes.
Un seul choix erroné = combo perdu (même si tous les autres matchs sont gagnés).
```

Source : `lib/bet-resolution.ts:125-131`

---

## 8. Classement journalier (Daily Leaderboard)

### Architecture

```
daily_diamond_ledger (table d'événements)
  → row par gain de diamonds
  → day_key = date en timezone Europe/Paris
  → sources : 'bet_win', 'combo_win', 'referral', 'admin_adjust'

get_daily_leaderboard(day_key) → agrège SUM(amount) par utilisateur
daily_diamond_leaderboard_today (view) → classement temps réel aujourd'hui
daily_diamond_leaderboard_yesterday (view) → classement figé d'hier
```

### Cycle de vie quotidien

```
Minuit Paris
    │
    ▼ "hier" est figé
    │
00:00 → Les gains diamonds de J-1 ne changeront plus
    │
    ├── Utilisateurs top 100 voient leur récompense disponible
    ├── GET /api/daily-reward/status → calcule le rang et la récompense
    └── POST /api/daily-reward/claim → RPC claim_daily_reward() (idempotent)
         │
         └── INSERT daily_leaderboard_rewards_claims (UNIQUE user_id + day_key)
             UPDATE profiles SET tokens += reward_amount
```

### Ce qui alimente le classement journalier

| Source | Déclencheur |
|--------|-------------|
| Victoire pari tokens (bonus diamonds) | Edge Function `resolve-bets` appelle `log_diamond_gain()` |
| Victoire pari diamonds | Edge Function `resolve-bets` appelle `log_diamond_gain()` |
| Parrainage | Trigger `trigger_log_referral_diamonds` (détection +10 diamonds) |
| Ajustement admin | Appel manuel à `log_diamond_gain()` |

**Ce qui n'alimente PAS le classement journalier :**
- Défaites (aucun diamonds crédité)
- Rewards classement journalier (tokens uniquement, pas de diamonds)
- Tap-to-Earn (tokens uniquement)

---

## 9. Classement global (Global Leaderboard) et saisons

### Critère de tri

```
profiles.leaderboard_score
```

Ce score est mis à jour lors des gains de diamonds.

### Fonctions

- `get_leaderboard(limit)` — top N global
- `get_friends_leaderboard(user_id, limit)` — top N parmi les amis
- `get_user_friends_rank(user_id)` — rang de l'utilisateur parmi ses amis

### Système de saisons mensuelles

Le classement global fonctionne par **saisons mensuelles**. A la fin de chaque saison :

```
1. Distribution des récompenses selon le classement final
2. Reset global : profiles.diamonds → 0 pour TOUS les joueurs
3. Nouvelle saison : le classement repart de zéro immédiatement
```

| Saison | Début | Fin |
|--------|-------|-----|
| Saison 1 | Lancement | 1 avril 2026 00h00 (Europe/Paris) |
| Saison N | 1er du mois | 1er du mois suivant 00h00 (Europe/Paris) |

### Ce que le reset de saison NE touche PAS

| Donnee | Impactee par le reset ? |
|--------|------------------------|
| `profiles.diamonds` | OUI — remis a 0 |
| `profiles.tokens` | NON |
| `profiles.total_bets` / `won_bets` | NON |
| `bets` / `combo_bets` (historique) | NON |
| `daily_diamond_ledger` (historique) | NON |
| Statut premium | NON |
| Amis / parrainages | NON |

### Impact economique des saisons

Le reset saisonnier est le **mecanisme anti-inflation principal** pour les diamonds :

- Les diamonds ne s'accumulent pas indefiniment dans le systeme
- Les joueurs anciens ne conservent pas un avantage cumulatif permanent
- Chaque saison offre une chance egale a tous les joueurs
- Cree un cycle de competition regulier (mensuel) qui maintient l'engagement

> **Note importante :** Le `leaderboard_score` cumulatif pourrait etre conserve comme historique global, mais le classement affiche dans l'application se base sur les diamonds actuels de la saison en cours.

---

## 10. Système de parrainage

### Flux complet

```
1. Utilisateur A partage son lien : /auth?ref=USER_A_ID
2. Utilisateur B s'inscrit via ce lien
3. Auth context détecte le paramètre ?ref= et appelle POST /api/referrals
4. API vérifie : A ≠ B, B n'est pas déjà parrainé, A existe, B existe (jusqu'à 5 retries)
5. INSERT referrals {referrer_id: A, referred_id: B, rewarded: false}
6. Trigger process_referral_rewards :
     UPDATE profiles SET diamonds += 10 WHERE id = A  (+10 💎 au parrain)
     UPDATE profiles SET diamonds += 10 WHERE id = B  (+10 💎 au filleul)
     INSERT friendships {user_id: A, friend_id: B}    (amitié automatique)
     INSERT friendships {user_id: B, friend_id: A}
```

### Limites

- Un utilisateur ne peut avoir qu'**un seul parrain** (unicité sur `referred_id`)
- Auto-parrainage impossible (`referrerId !== referredId`)
- Récompense : flat 10 diamonds pour chaque partie (pas d'échelle selon le nombre de filleuls)

---

## 11. Système Premium (Stripe)

### Modèles de paiement

Le système supporte deux modes Stripe :

| Mode | Type | Déclencheur |
|------|------|-------------|
| `subscription` | Abonnement récurrent | Stripe webhook `customer.subscription.*` |
| `payment` | Paiement unique | Stripe webhook `checkout.session.completed` |

### État premium dans la DB

```
profiles.is_premium (boolean)
profiles.premium_until (timestamptz)

Logique is_premium_active(user_id) :
  RETURN (is_premium = true AND premium_until IS NULL)   ← Premium à vie
      OR (premium_until IS NOT NULL AND premium_until > now())  ← Premium actif
```

### Tables Stripe

| Table | Contenu |
|-------|---------|
| `stripe_customers` | Mapping user_id ↔ Stripe customer_id |
| `stripe_subscriptions` | Statut de l'abonnement (not_started, active, cancelled, ...) |
| `stripe_orders` | Historique des paiements one-time |

### Ce que débloque le Premium

- Participation aux **Challenges hebdomadaires** (seul vrai gate premium)
- Gate implémenté côté DB : trigger `check_premium_before_challenge_entry` (BEFORE INSERT sur `challenge_entries`)

### Ce que le Premium ne change PAS

- Limite de 5 paris/jour : identique premium et non-premium
- Tap-to-Earn : identique premium et non-premium
- Classement journalier : identique premium et non-premium
- Solde de départ : identique premium et non-premium

---

## 12. Challenges hebdomadaires (Premium)

### Système de points (économie parallèle)

Les Challenges utilisent un système de POINTS totalement isolé. Les points ne se convertissent pas en tokens ou diamonds.

```
Prédiction incorrecte      → 0 points
Résultat correct           → round(100 × odds_du_côté_prédit)
Score exact                → round(100 × odds) + 150 (bonus)
```

Exemples :
| Prédiction | Réalité | Cote | Points |
|------------|---------|------|--------|
| Victoire A (score quelconque) | Victoire A | 1.80 | 180 pts |
| Score exact 2-1 (victoire A) | Score exact 2-1 | 1.80 | 330 pts (180 + 150) |
| Nul (score quelconque) | Nul | 3.20 | 320 pts |
| Victoire A | Nul | - | 0 pts |

### Tables du système Challenge

| Table | Rôle |
|-------|------|
| `challenges` | Définition du challenge (dates, prize pool, règles) |
| `challenge_matches` | Matchs sélectionnés pour ce challenge |
| `challenge_entries` | Inscription d'un utilisateur (gate premium ici) |
| `challenge_grids` | Grille de l'utilisateur (scores prédits) |
| `challenge_predictions` | Prédiction individuelle par match (score home/away) |

### Flux de résolution

```
1. Match status devient 'finished' (trigger ou admin)
2. Trigger auto_resolve_challenge_predictions se déclenche
3. Pour chaque prédiction liée à ce match :
     calculate_challenge_prediction_points() → met à jour points_earned
     challenge_grids.total_points += points_earned
4. Classement du challenge basé sur total_points
```

### Prize pool

Le `prize_pool` est défini à la création du challenge (en tokens). La distribution est stockée dans `prize_distribution` (JSONB). La distribution réelle des récompenses n'est pas automatisée dans le code actuel — elle est gérée manuellement par l'admin.

---

## 13. Tap-to-Earn

```
TOKENS_PER_TAP   = 1 token / tap
MAX_TAPS_PER_DAY = 100 taps / jour
DAILY_TOKEN_LIMIT = 21 000 tokens (plafond théorique de sécurité, jamais atteint)
```

### Mécanisme

- L'utilisateur appuie sur le bouton Tap dans l'UI
- L'UI envoie les taps en batch (1 à 10 taps par requête)
- Le serveur vérifie le total `tap_earnings` pour la journée (depuis minuit UTC)
- `tap_earnings` est enregistré dans la table éponyme avec `tokens_earned` et `created_at`
- `profiles.tokens` est mis à jour directement

> **Incohérence timezone :** La limite de paris utilise la timezone **Europe/Paris** (via RPC). La limite de Tap-to-Earn utilise **UTC** (`today.setHours(0,0,0,0)` côté serveur Node.js sans timezone). Un utilisateur parisien voit donc une fenêtre de tap décalée de 1h à 2h par rapport à sa fenêtre de paris.

Source : `app/api/user/tap-earn/route.ts:22-24`

---

## 14. Soldes de départ (Nouvel utilisateur)

```sql
-- trigger handle_new_user (AFTER INSERT ON auth.users)
INSERT INTO profiles (
  id, username, tokens, diamonds, total_bets, won_bets,
  role, has_seen_tutorial, is_premium
) VALUES (
  NEW.id,
  coalesce(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
  1000,    ← tokens de départ
  0,       ← diamonds de départ (migration 20260112202001)
  0, 0, 'user', false, false
)
```

| Devise | Solde initial |
|--------|---------------|
| Tokens | **1 000** |
| Diamonds | **0** |
| Premium | `false` |

---

## 15. Schéma de circulation des devises

```mermaid
flowchart TD
    subgraph ENTREES["ENTRÉES DE TOKENS"]
        T1["Inscription\n+1 000 tokens"]
        T2["Victoire pari tokens\nfloor(mise × cote)"]
        T3["Tap-to-Earn\n+1 token/tap\n(max 100/jour)"]
        T4["Classement journalier J-1\n+100 à +2 000 tokens"]
    end

    subgraph SORTIES_T["SORTIES DE TOKENS"]
        ST1["Mise pari tokens\n−montant misé"]
        ST2["Pari tokens perdu\n−mise définitive"]
    end

    subgraph ENTREES_D["ENTRÉES DE DIAMONDS"]
        D1["Victoire pari tokens\nfloor(profit × 0.01)"]
        D2["Victoire pari diamonds\nfloor(mise × cote)"]
        D3["Parrainage\n+10 💎 (parrain)\n+10 💎 (filleul)"]
    end

    subgraph SORTIES_D["SORTIES DE DIAMONDS"]
        SD1["Mise pari diamonds\n−montant misé"]
        SD2["Pari diamonds perdu\n−mise définitive"]
    end

    subgraph LEADERBOARD["CLASSEMENT JOURNALIER"]
        LB["daily_diamond_ledger\nSomme diamonds gagnés/jour"]
        LB_R["Rang 1→100 → Tokens J+1"]
    end

    subgraph PREMIUM["PREMIUM (€ réels)"]
        STR["Stripe Payment/Subscription"]
        PREM["profiles.is_premium = true\nprofiles.premium_until"]
    end

    subgraph CHALLENGE["CHALLENGES (Points isolés)"]
        CP["Points = round(100×odds)\n+150 si score exact"]
        CPRIZ["Prize pool tokens\n(distribution manuelle)"]
    end

    T1 --> WALLET_T["profiles.tokens"]
    T2 --> WALLET_T
    T3 --> WALLET_T
    T4 --> WALLET_T
    WALLET_T --> ST1
    ST1 --> ST2
    ST2 -.->|"pari gagné"| T2

    D1 --> WALLET_D["profiles.diamonds"]
    D2 --> WALLET_D
    D3 --> WALLET_D
    WALLET_D --> SD1
    SD1 --> SD2
    SD2 -.->|"pari gagné"| D2

    D1 --> LB
    D2 --> LB
    D3 --> LB
    LB --> LB_R
    LB_R --> WALLET_T

    STR --> PREM
    PREM -->|"débloque"| CHALLENGE
    CHALLENGE --> CP
    CP --> CPRIZ
    CPRIZ -.->|"distribution manuelle"| WALLET_T
```

---

## 16. Risques d'inflation identifiés

### Mitigation principale — Saisons mensuelles

Le systeme de saisons mensuelles constitue le mecanisme anti-inflation le plus important pour les diamonds. En remettant a zero le solde de diamonds de tous les joueurs a chaque fin de saison, le systeme :

- Empeche l'accumulation infinie de diamonds
- Garantit que chaque saison est une competition equitable
- Reduit l'avantage des joueurs anciens sur les nouveaux arrivants
- Cree une pression naturelle pour depenser les diamonds avant la fin de saison (via les paris diamonds)

### Risque 1 — Détection de parrainage fragile (medium)

Le trigger `trigger_log_referral_diamonds` détecte un parrainage en cherchant une variation de **exactement +10 diamonds** sur le profil. Si un admin crédite manuellement +10 diamonds à un utilisateur pour une autre raison, cela sera enregistré comme un parrainage dans le classement journalier.

```sql
-- Problème : détection par valeur, pas par source
IF v_delta = 10 THEN
  PERFORM log_diamond_gain(NEW.id, v_delta, 'referral');
END IF;
```

**Mitigation :** Toujours utiliser `log_diamond_gain()` directement avec la source correcte plutôt que de modifier `profiles.diamonds` directement.

---

### Risque 2 — Paris diamonds non tracés dans le classement journalier (low)

Un utilisateur qui mise et gagne en diamonds ne génère pas d'entrée dans `daily_diamond_ledger` directement. Seul le bonus diamonds des paris tokens (profit × 0.01) est tracé. Cela signifie que :

- Un utilisateur qui joue exclusivement en diamonds aura moins de visibilité dans le classement journalier qu'un utilisateur qui joue en tokens
- Les gros paris diamonds gagnants n'alimentent pas le classement

---

### Risque 3 — Inflation par Tap-to-Earn si limite déplacée (high)

`MAX_TAPS_PER_DAY = 100` génère 100 tokens/jour par utilisateur, soit **36 500 tokens/an**. Si cette valeur est augmentée, l'inflation de tokens peut rapidement déprécier les gains de paris.

**Référence :** Le Rank 1 du classement journalier distribue 2 000 tokens. Avec 100 taps/jour, un utilisateur récupère la valeur d'une récompense Rank 1 tous les **20 jours** sans jouer.

---

### Risque 4 — Timezone Tap vs Paris (low)

La réinitialisation des taps se fait en UTC (`setHours(0,0,0,0)` sans timezone) alors que la limite de paris se fait en heure Paris. En été (UTC+2), un utilisateur peut techniquement tapper pendant 2h de 22h00 à 00h00 heure Paris qui sont dans deux jours UTC différents, mais dans le même jour Paris.

---

### Risque 5 — Prize pool Challenge non automatisé (medium)

La colonne `prize_pool` des challenges est un affichage informatif. La distribution réelle des tokens aux gagnants n'est pas automatisée dans le code. Si un admin oublie de distribuer manuellement les récompenses, les joueurs ne reçoivent rien malgré le prize pool affiché.

---

## 17. Tableau de bord des paramètres économiques

| Paramètre | Valeur | Fichier | Ligne | Impact si modifié |
|-----------|--------|---------|-------|-------------------|
| Tokens de départ | 1 000 | trigger `handle_new_user` | DB | Inflation si augmenté |
| Diamonds de départ | 0 | trigger `handle_new_user` | DB | Inflation si augmenté |
| Limite paris/jour | 5 | `bets/place/route.ts` | 55 | Inflation massive si augmenté |
| Taux bonus diamonds | 0.01 (1%) | `bet-resolution.ts` | 29 | Inflation diamonds si augmenté |
| Tokens/tap | 1 | `tap-earn/route.ts` | 5 | Inflation tokens |
| Max taps/jour | 100 | `tap-earn/route.ts` | 6 | Inflation tokens |
| Récompense Rank 1 | 2 000 tokens | `daily-reward/status` | 187 | Attractivité classement |
| Récompense Rank 2-3 | 1 200 tokens | `daily-reward/status` | 189 | Attractivité classement |
| Récompense Rank 4-10 | 600 tokens | `daily-reward/status` | 191 | Attractivité classement |
| Récompense Rank 11-50 | 250 tokens | `daily-reward/status` | 193 | Attractivité classement |
| Récompense Rank 51-100 | 100 tokens | `daily-reward/status` | 195 | Attractivité classement |
| Points résultat exact | +150 bonus | DB function | Migration `20260108144321` | Équilibre challenges |
| Parrainage | +10 diamonds chaque | trigger `process_referral_rewards` | DB | Inflation diamonds |
