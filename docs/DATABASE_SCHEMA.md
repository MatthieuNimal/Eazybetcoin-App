# EazyBet — Schéma de la base de données

Ce document décrit toutes les tables, colonnes, relations, fonctions, triggers et politiques RLS de la base de données Supabase d'EazyBet.

---

## Table des matières

1. [Vue d'ensemble](#1-vue-densemble)
2. [Tables principales](#2-tables-principales)
3. [Tables de paris](#3-tables-de-paris)
4. [Tables de challenges](#4-tables-de-challenges)
5. [Tables sociales (amis, parrainage)](#5-tables-sociales-amis-parrainage)
6. [Tables de classement journalier et récompenses](#6-tables-de-classement-journalier-et-récompenses)
7. [Tables Tap-to-Earn](#7-tables-tap-to-earn)
8. [Tables de configuration](#8-tables-de-configuration)
9. [Fonctions RPC](#9-fonctions-rpc)
10. [Triggers](#10-triggers)
11. [Vues](#11-vues)
12. [Diagramme des relations](#12-diagramme-des-relations)

---

## 1. Vue d'ensemble

La base de données est hébergée sur Supabase (PostgreSQL). Toutes les tables ont **Row Level Security (RLS) activé**. Les migrations sont dans `supabase/migrations/` et s'appliquent dans l'ordre chronologique.

**Extensions utilisées** :
- `uuid-ossp` — génération d'UUID
- `pg_cron` — tâches planifiées
- `pgcrypto` — fonctions cryptographiques

---

## 2. Tables principales

### `profiles`

Extension de `auth.users`. Créée automatiquement par trigger à l'inscription.

| Colonne | Type | Défaut | Contrainte | Description |
|---------|------|--------|------------|-------------|
| `id` | uuid | — | PK, FK→auth.users | Identifiant (= auth user ID) |
| `username` | text | — | UNIQUE, NOT NULL | Nom d'utilisateur unique |
| `avatar_url` | text | NULL | — | URL de l'avatar |
| `tokens` | integer | 1000 | ≥0 | Solde en tokens |
| `diamonds` | integer | 0 | ≥0 | Solde en diamonds |
| `total_bets` | integer | 0 | — | Nombre total de paris placés |
| `won_bets` | integer | 0 | — | Nombre de paris gagnés |
| `role` | text | 'user' | CHECK IN ('user','admin') | Rôle utilisateur |
| `has_seen_tutorial` | boolean | false | — | Tutoriel vu |
| `referrer_id` | uuid | NULL | FK→profiles | Qui a parrainé cet utilisateur |
| `is_premium` | boolean | false | — | Statut premium permanent |
| `premium_until` | timestamptz | NULL | — | Expiration premium temporaire |
| `leaderboard_score` | bigint | 0 | — | Score cumulatif pour classement global |
| `language` | text | 'fr' | — | Langue préférée |
| `created_at` | timestamptz | now() | — | Date de création |
| `updated_at` | timestamptz | now() | — | Dernière modification |

**Index** : `diamonds DESC`, `username`, `(leaderboard_score DESC, username ASC)`

**RLS Policies** :
- SELECT : Tous les utilisateurs authentifiés peuvent voir tous les profils
- INSERT : Uniquement `auth.uid() = id`
- UPDATE : Uniquement `auth.uid() = id`

---

### `matches`

Matchs sportifs disponibles pour les paris.

| Colonne | Type | Défaut | Contrainte | Description |
|---------|------|--------|------------|-------------|
| `id` | uuid | gen_random_uuid() | PK | Identifiant |
| `team_a` | text | — | NOT NULL | Équipe domicile |
| `team_b` | text | — | NOT NULL | Équipe extérieure |
| `league` | text | — | NOT NULL | Ligue (ex: soccer_france_ligue_one) |
| `competition` | text | NULL | — | Nom de la compétition |
| `odds_a` | decimal(5,2) | — | >0, NOT NULL | Cote victoire équipe A |
| `odds_draw` | decimal(5,2) | — | >0, NOT NULL | Cote nul |
| `odds_b` | decimal(5,2) | — | >0, NOT NULL | Cote victoire équipe B |
| `status` | text | 'upcoming' | CHECK IN ('upcoming','live','finished') | Statut du match |
| `result` | text | NULL | CHECK IN ('A','Draw','B') | Résultat final |
| `match_date` | timestamptz | — | NOT NULL | Date et heure du match |
| `match_mode` | text | 'real' | CHECK IN ('real','demo') | Mode réel ou démo |
| `sport_type` | text | 'football' | — | Type de sport |
| `external_api_id` | text | NULL | UNIQUE | ID dans The Odds API |
| `score_home` | integer | NULL | — | Score équipe domicile |
| `score_away` | integer | NULL | — | Score équipe extérieure |
| `team_a_badge` | text | NULL | — | URL badge équipe A |
| `team_b_badge` | text | NULL | — | URL badge équipe B |
| `created_at` | timestamptz | now() | — | Date de création |
| `updated_at` | timestamptz | now() | — | Dernière modification |

**Index** : `status`, `match_date`, `external_api_id`

**RLS Policies** :
- SELECT : Utilisateurs authentifiés
- INSERT/UPDATE/DELETE : Service role uniquement (admin)

---

## 3. Tables de paris

### `bets`

Paris simples placés par les utilisateurs.

| Colonne | Type | Défaut | Contrainte | Description |
|---------|------|--------|------------|-------------|
| `id` | uuid | gen_random_uuid() | PK | Identifiant |
| `user_id` | uuid | — | FK→profiles, NOT NULL | Propriétaire du pari |
| `match_id` | uuid | — | FK→matches, NOT NULL | Match concerné |
| `amount` | integer | — | >0, NOT NULL | Montant misé |
| `choice` | text | — | CHECK IN ('A','Draw','B') | Pronostic choisi |
| `odds` | decimal(5,2) | — | >0, NOT NULL | Cote au moment du pari |
| `potential_win` | integer | 0 | — | Gain potentiel en tokens |
| `potential_diamonds` | integer | 0 | — | Gain potentiel en diamonds |
| `is_win` | boolean | NULL | — | NULL=en attente, true=gagné, false=perdu |
| `diamonds_won` | integer | 0 | — | Diamonds effectivement gagnés |
| `tokens_won` | integer | 0 | — | Tokens effectivement gagnés |
| `is_diamond_bet` | boolean | false | — | Pari en diamonds (vs tokens) |
| `bet_currency` | text | 'tokens' | CHECK IN ('tokens','diamonds') | Monnaie du pari |
| `tokens_staked` | integer | 0 | — | Tokens misés |
| `diamonds_staked` | integer | 0 | — | Diamonds misés |
| `tokens_rewarded` | integer | 0 | — | Tokens crédités lors de la résolution |
| `diamonds_rewarded` | integer | 0 | — | Diamonds crédités lors de la résolution |
| `created_at` | timestamptz | now() | — | Date du pari |
| `updated_at` | timestamptz | now() | — | Dernière modification |

**Index** : `user_id`, `match_id`, `is_win`, `created_at DESC`

**RLS Policies** :
- SELECT : Uniquement ses propres paris (`auth.uid() = user_id`)
- INSERT : Uniquement ses propres paris

---

### `combo_bets`

En-têtes des paris combinés.

| Colonne | Type | Défaut | Description |
|---------|------|--------|-------------|
| `id` | uuid | gen_random_uuid() | PK |
| `user_id` | uuid | — | FK→profiles |
| `total_odds` | decimal | — | Cote totale (produit des cotes) |
| `potential_win` | integer | — | Gain potentiel en tokens |
| `potential_diamonds` | integer | — | Gain potentiel en diamonds |
| `bet_currency` | text | 'tokens' | Monnaie du pari |
| `is_win` | boolean | NULL | Statut (NULL=en attente) |
| `tokens_won` | integer | 0 | Tokens gagnés |
| `diamonds_won` | integer | 0 | Diamonds gagnés |
| `created_at` | timestamptz | now() | — |
| `updated_at` | timestamptz | now() | — |

---

### `combo_bet_selections`

Sélections individuelles d'un pari combiné.

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | uuid | PK |
| `combo_bet_id` | uuid | FK→combo_bets |
| `match_id` | uuid | FK→matches |
| `choice` | text | 'A' / 'Draw' / 'B' |
| `odds` | decimal | Cote de la sélection |
| `created_at` | timestamptz | — |

---

### `tap_earnings`

Log historique des gains tap-to-earn.

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | uuid | PK |
| `user_id` | uuid | FK→profiles |
| `tokens_earned` | integer | >0 — Tokens gagnés lors de cet événement |
| `created_at` | timestamptz | Timestamp précis du gain |

**RLS** : SELECT/INSERT uniquement ses propres enregistrements

---

## 4. Tables de challenges

### `challenges`

Challenges hebdomadaires de pronostics.

| Colonne | Type | Défaut | Description |
|---------|------|--------|-------------|
| `id` | uuid | gen_random_uuid() | PK |
| `name` | text | — | Nom du challenge |
| `description` | text | — | Description |
| `sport` | text | 'football' | Sport concerné |
| `start_date` | timestamptz | — | Début du challenge |
| `end_date` | timestamptz | — | Fin du challenge |
| `entry_price` | integer | 0 | Prix d'entrée (tokens) |
| `prize_pool` | integer | 0 | Cagnotte totale |
| `prize_distribution` | jsonb | — | `{top1, top5, top10}` |
| `rules` | text | — | Règles du challenge |
| `status` | text | 'upcoming' | 'upcoming' / 'active' / 'finished' |
| `max_participants` | integer | NULL | Limite de participants |
| `premium_required` | boolean | false | Premium requis pour participer |
| `created_by` | uuid | — | FK→auth.users |
| `created_at` | timestamptz | now() | — |
| `updated_at` | timestamptz | now() | — |

**RLS** :
- SELECT : Lecture publique pour `status IN ('upcoming','active','finished')`
- INSERT/UPDATE/DELETE : Admin uniquement

---

### `challenge_matches`

Association entre un challenge et les matchs qui le composent.

| Colonne | Type | Contrainte | Description |
|---------|------|------------|-------------|
| `id` | uuid | PK | — |
| `challenge_id` | uuid | FK→challenges | — |
| `match_id` | uuid | FK→matches | — |
| `order_position` | integer | — | Ordre d'affichage |
| `created_at` | timestamptz | — | — |
| — | — | UNIQUE(challenge_id, match_id) | Pas de doublon |

---

### `challenge_grids`

Grille de pronostics d'un utilisateur pour un challenge.

| Colonne | Type | Défaut | Description |
|---------|------|--------|-------------|
| `id` | uuid | gen_random_uuid() | PK |
| `challenge_id` | uuid | — | FK→challenges |
| `user_id` | uuid | — | FK→profiles |
| `is_validated` | boolean | false | Grille soumise définitivement |
| `validated_at` | timestamptz | NULL | Date de validation |
| `total_points` | integer | 0 | Points accumulés |
| `created_at` | timestamptz | now() | — |
| `updated_at` | timestamptz | now() | — |
| — | — | UNIQUE(challenge_id, user_id) | Une grille par user par challenge |

**RLS** :
- SELECT : Public (pour le classement)
- INSERT : Propre grille uniquement
- UPDATE : Propre grille non validée, ou admin

---

### `challenge_predictions`

Prédiction individuelle de score pour un match d'un challenge.

| Colonne | Type | Défaut | Description |
|---------|------|--------|-------------|
| `id` | uuid | gen_random_uuid() | PK |
| `grid_id` | uuid | — | FK→challenge_grids |
| `challenge_match_id` | uuid | — | FK→challenge_matches |
| `predicted_home_score` | integer | — | Score domicile prédit |
| `predicted_away_score` | integer | — | Score extérieur prédit |
| `points_earned` | integer | 0 | Points attribués après résolution |
| `is_resolved` | boolean | false | Prédiction évaluée |
| `odds_snapshot` | numeric | NULL | Cote au moment de la prédiction |
| `created_at` | timestamptz | now() | — |
| `updated_at` | timestamptz | now() | — |
| — | — | UNIQUE(grid_id, challenge_match_id) | Une prédiction par match par grille |

---

### `challenge_entries`

Participants inscrits à un challenge (avec vérification premium).

| Colonne | Type | Contrainte | Description |
|---------|------|------------|-------------|
| `id` | uuid | PK | — |
| `user_id` | uuid | FK→profiles | — |
| `challenge_id` | uuid | FK→challenges | — |
| `entered_at` | timestamptz | NOT NULL | Date d'inscription |
| `created_at` | timestamptz | — | — |
| — | — | UNIQUE(user_id, challenge_id) | Inscription unique |

**Trigger** : `check_premium_before_challenge_entry` — bloque si non premium

---

## 5. Tables sociales (amis, parrainage)

### `friends` (legacy)

Relation directe non bidirectionnelle.

| Colonne | Type | Contrainte | Description |
|---------|------|------------|-------------|
| `id` | uuid | PK | — |
| `user_id` | uuid | FK→profiles | Utilisateur source |
| `friend_id` | uuid | FK→profiles | Ami ajouté |
| `created_at` | timestamptz | — | — |
| — | — | UNIQUE(user_id, friend_id) | Pas de doublon |

---

### `friendships`

Relation bidirectionnelle avec statut de demande.

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | uuid | PK |
| `user_id` | uuid | FK→profiles — Expéditeur |
| `friend_id` | uuid | FK→profiles — Destinataire |
| `status` | text | 'pending' / 'accepted' |
| `created_at` | timestamptz | — |

**Contrainte** : UNIQUE(user_id, friend_id)

**RLS** :
- SELECT : Voir ses propres friendships (`user_id = auth.uid()` OR `friend_id = auth.uid()`)
- INSERT/DELETE : Propres friendships

---

### `referrals`

Suivi des parrainages.

| Colonne | Type | Contrainte | Description |
|---------|------|------------|-------------|
| `id` | uuid | PK | — |
| `referrer_id` | uuid | FK→profiles | Parrain |
| `referred_id` | uuid | FK→profiles | Parrainé |
| `rewarded` | boolean | DEFAULT false | Récompense attribuée |
| `reward_claimed` | boolean | DEFAULT false | Récompense réclamée |
| `created_at` | timestamptz | — | — |
| — | — | UNIQUE(referrer_id, referred_id) | Parrainage unique |

---

## 6. Tables de classement journalier et récompenses

### `daily_diamond_ledger`

Registre de chaque gain de diamond (base du classement journalier).

| Colonne | Type | Contrainte | Description |
|---------|------|------------|-------------|
| `id` | uuid | PK | — |
| `user_id` | uuid | FK→auth.users | Propriétaire |
| `amount` | integer | >0, NOT NULL | Diamonds gagnés |
| `source` | text | CHECK IN ('bet_win','combo_win','referral','admin_adjust') | Origine du gain |
| `day_key` | date | NOT NULL | Date (Europe/Paris) |
| `created_at` | timestamptz | now() | — |

**Index** : `day_key`, `(day_key, user_id)`, `created_at`

**RLS** :
- SELECT : Public (lecture ouverte pour le classement)
- INSERT : `anon` et `authenticated` (nécessaire pour les Edge Functions)

---

### `daily_leaderboard_rewards_claims`

Historique des réclamations de récompenses journalières.

| Colonne | Type | Contrainte | Description |
|---------|------|------------|-------------|
| `id` | uuid | PK | — |
| `user_id` | uuid | FK→auth.users | Réclamant |
| `day_key` | date | NOT NULL | Jour de la récompense |
| `rank` | integer | NOT NULL | Rang obtenu ce jour |
| `reward_tokens` | integer | DEFAULT 0 | Tokens reçus |
| `claimed_at` | timestamptz | now() | Moment de la réclamation |
| — | — | UNIQUE(user_id, day_key) | Une seule réclamation par jour |

**RLS** :
- SELECT : Uniquement ses propres réclamations
- INSERT : Via la fonction `claim_daily_reward()` uniquement (SECURITY DEFINER)

---

## 7. Tables Tap-to-Earn

### `tap_earn_daily_limits`

Compteur quotidien de tokens gagnés par tap-to-earn.

| Colonne | Type | Contrainte | Description |
|---------|------|------------|-------------|
| `id` | uuid | PK | — |
| `user_id` | uuid | FK→profiles | Utilisateur |
| `date` | date | NOT NULL | Jour (Europe/Paris) |
| `tokens_earned` | integer | DEFAULT 0, ≥0, ≤21000 | Tokens accumulés ce jour |
| `last_tap_at` | timestamptz | — | Dernier tap |
| `created_at` | timestamptz | now() | — |
| `updated_at` | timestamptz | now() | — |
| — | — | UNIQUE(user_id, date) | Un enregistrement par utilisateur par jour |

---

## 8. Tables de configuration

### `system_config`

Configuration système (clés API, paramètres globaux).

| Colonne | Type | Description |
|---------|------|-------------|
| `key` | text | PK — Clé de configuration |
| `value` | text | Valeur |
| `created_at` | timestamptz | — |
| `updated_at` | timestamptz | — |

**Utilisation** : Stocke l'API key Odds API via Supabase Vault.

---

### `team_images_cache`

Cache des URLs d'images d'équipes.

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | uuid | PK |
| `team_name` | text | UNIQUE — Nom de l'équipe |
| `image_url` | text | URL de l'image |
| `created_at` | timestamptz | — |
| `updated_at` | timestamptz | — |

---

## 9. Fonctions RPC

Ces fonctions sont appelées depuis le frontend via `supabase.rpc('nom_fonction', params)`.

### Classements

```sql
get_leaderboard(limit_input integer, offset_input integer)
-- Retourne : rank, user_id, username, avatar_url, leaderboard_score
-- Ordre : leaderboard_score DESC, username ASC

get_friends_leaderboard(p_user_id uuid, p_limit integer, p_offset integer)
-- Retourne : même structure, filtré aux amis acceptés

get_user_rank(user_id_input uuid)
-- Retourne : rank integer

get_daily_leaderboard(p_day_key date, p_limit integer)
-- Source : daily_diamond_ledger agrégé
-- Retourne : rank, user_id, username, avatar_url, total_diamonds_gained

get_challenge_leaderboard(p_challenge_id uuid)
-- Retourne : rank, user_id, username, avatar_url, total_points
```

### Paris et compteurs

```sql
get_user_daily_bets_count(p_user_id uuid, p_target_date date DEFAULT NULL)
-- Retourne : integer (nombre de paris du jour)
-- Fuseau : Europe/Paris

get_user_friends_rank(p_user_id uuid)
-- Retourne : rang parmi les amis
```

### Récompenses

```sql
claim_daily_reward(claiming_user_id uuid)
-- Vérifie non réclamé, calcule rang J-1, crédite tokens
-- Idempotente : retourne le résultat existant si déjà réclamé
-- Retourne : status, rank, reward_tokens

log_diamond_gain(p_user_id uuid, p_amount integer, p_source text)
-- SECURITY DEFINER
-- Insère dans daily_diamond_ledger
-- Retourne : void
```

### Tap-to-Earn

```sql
get_tap_earn_status(p_user_id uuid)
-- Retourne : tokens_earned_today, daily_limit, remaining, limit_reached

increment_tap_earn_tokens(p_user_id uuid, p_tokens integer)
-- Upsert dans tap_earn_daily_limits
-- Retourne : new_total, was_limited
```

### Challenges

```sql
create_challenge_with_matches(
  p_name text,
  p_description text,
  p_start_date timestamptz,
  p_end_date timestamptz,
  p_match_ids uuid[],
  p_premium_required boolean
)
-- SECURITY DEFINER — crée atomiquement un challenge + ses challenge_matches
-- Retourne : challenge_id uuid

calculate_challenge_points(
  p_predicted_home integer,
  p_predicted_away integer,
  p_actual_home integer,
  p_actual_away integer,
  p_odds numeric
)
-- Calcule les points d'une prédiction
-- Score exact : (100 × odds) + 150
-- Bon résultat : 100 × odds
-- Mauvais : 0
```

### Utilitaires

```sql
is_user_premium(uid uuid)
-- Retourne : boolean
-- Vrai si is_premium=true OU premium_until > now()

get_seconds_until_daily_reset()
-- Retourne : seconds integer (secondes jusqu'à minuit Europe/Paris)
```

---

## 10. Triggers

| Trigger | Table | Événement | Rôle |
|---------|-------|-----------|------|
| `handle_new_user` | `auth.users` | AFTER INSERT | Crée automatiquement une ligne dans `profiles` avec tokens=1000 |
| `process_referral_on_first_login` | `auth.users` | AFTER UPDATE (email_confirmed) | Déclenche les récompenses de parrainage |
| `check_premium_before_challenge_entry` | `challenge_entries` | BEFORE INSERT | Lève une exception si l'utilisateur n'est pas premium |
| `auto_resolve_challenge_predictions` | `matches` | AFTER UPDATE | Quand `status` passe à 'finished', résout les prédictions du challenge |
| `auto_expire_premium` | `profiles` | BEFORE SELECT (via fonction) | Désactive le premium si `premium_until` est dépassé |
| `update_leaderboard_score` | `bets` | AFTER UPDATE (is_win) | Met à jour `profiles.leaderboard_score` lors d'une victoire |

---

## 11. Vues

```sql
-- Classement journalier d'aujourd'hui (temps réel)
daily_diamond_leaderboard_today
-- Source : daily_diamond_ledger WHERE day_key = CURRENT_DATE (Europe/Paris)
-- Colonnes : rank, user_id, username, avatar_url, total_diamonds_gained

-- Classement d'hier (pour les récompenses)
daily_diamond_leaderboard_yesterday
-- Source : daily_diamond_ledger WHERE day_key = CURRENT_DATE - 1 (Europe/Paris)
```

---

## 12. Diagramme des relations

```
auth.users
    │
    │ (trigger: handle_new_user)
    ▼
profiles ──────────────────────────────────────────────────┐
    │                                                       │
    ├──► bets                                              │
    │       └──► matches                                   │
    │                                                       │
    ├──► combo_bets                                        │
    │       └──► combo_bet_selections ──► matches          │
    │                                                       │
    ├──► tap_earnings                                      │
    ├──► tap_earn_daily_limits                             │
    │                                                       │
    ├──► challenge_grids                                   │
    │       └──► challenge_predictions                     │
    │               └──► challenge_matches ──► challenges  │
    │                                                       │
    ├──► challenge_entries ──► challenges                  │
    │                                                       │
    ├──► friends (legacy)                                  │
    ├──► friendships                                       │
    │                                                       │
    ├──► referrals (referrer_id)                           │
    ├──► referrals (referred_id) ──────────────────────────┘
    │
    ├──► daily_diamond_ledger (user_id → auth.users)
    └──► daily_leaderboard_rewards_claims (user_id → auth.users)
```
