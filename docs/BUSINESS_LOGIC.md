# EazyBet — Logique Métier

Ce document décrit toutes les règles métier de l'application EazyBet : paris sportifs virtuels, gains, récompenses journalières, challenges, et systèmes de fidélisation.

---

## Table des matières

1. [Monnaies du jeu](#1-monnaies-du-jeu)
2. [Système de paris](#2-système-de-paris)
3. [Tap-to-Earn](#3-tap-to-earn)
4. [Récompenses journalières](#4-récompenses-journalières)
5. [Challenges hebdomadaires](#5-challenges-hebdomadaires)
6. [Classement global et système de saisons](#6-classement-global-et-système-de-saisons)
7. [Classement journalier](#7-classement-journalier)
8. [Système de parrainage](#8-système-de-parrainage)
9. [Système amis](#9-système-amis)
10. [Premium](#10-premium)
11. [Limites journalières récapitulatif](#11-limites-journalières-récapitulatif)

---

## 1. Monnaies du jeu

EazyBet utilise deux monnaies virtuelles distinctes :

| Monnaie | Symbole | Rôle |
|---------|---------|------|
| **Tokens** | Jetons | Monnaie principale — gagnée par tap, paris, récompenses |
| **Diamonds** | Diamants | Monnaie premium — gagnée par victoires de paris, parrainages |

### Soldes initiaux à la création du compte

- Tokens : **1 000**
- Diamonds : **0**

### Comment gagner des tokens

- Tap-to-Earn (jusqu'à 21 000/jour)
- Récompenses journalières selon classement (100 à 2 000 tokens)
- Gains de paris en tokens (mise × cote)

### Comment gagner des diamonds

- Gain de paris en tokens : **1% du profit** en diamonds bonus
- Gain de paris en diamonds : mise × cote en diamonds
- Parrainage : **+10 diamonds** pour les deux parties
- Victoire sur le classement journalier (indirectement via `daily_diamond_ledger`)

---

## 2. Système de paris

### 2.1 Types de paris

| Type | Description |
|------|-------------|
| **Simple** | Un seul match, un seul pronostic |
| **Combiné** | Plusieurs matchs, toutes les sélections doivent être correctes |

### 2.2 Règles de mise en jeu

- La mise est **déduite immédiatement** du solde lors du placement
- Un pari est résolu uniquement quand le match passe au statut `finished`
- Choix possibles : `A` (victoire équipe domicile), `Draw` (nul), `B` (victoire équipe extérieure)
- Le match doit être en statut `upcoming` pour accepter des paris

### 2.3 Monnaie de pari

Deux modes :

**Mode Tokens** (`stakeType: 'tokens'`)
- Mise déduite de `profiles.tokens`
- Gain = `floor(mise × cote)` en tokens
- Bonus = `floor(profit × 0.01)` en diamonds (1% du profit)
- Exemple : mise 100 tokens, cote 2.5 → gain 250 tokens + 1 diamond bonus (1% de 150)

**Mode Diamonds** (`stakeType: 'diamonds'`)
- Mise déduite de `profiles.diamonds`
- Gain = `floor(mise × cote)` en diamonds
- Pas de bonus tokens

### 2.4 Limite journalière de paris

- **Maximum : 5 paris par jour** (reset à minuit, heure de Paris)
- Contrôlé par la fonction RPC `get_user_daily_bets_count()`
- Fuseau horaire : `Europe/Paris`
- Les paris combinés comptent pour 1 seul pari dans la limite

### 2.5 Résolution des paris

Déclenchée automatiquement ou manuellement via `/api/bets/resolve` :

1. Récupère tous les matchs avec `status = 'finished'` et un `result`
2. Pour chaque pari non résolu (`is_win IS NULL`) :
   - Compare `bet.choice` à `match.result`
   - Si victoire : calcule le payout, crédite le profil, incrémente `won_bets`
   - Si défaite : marque `is_win = false`, aucun crédit
3. Pour les paris combinés : ne paye que si **toutes** les sélections sont correctes

### 2.6 Enregistrement des gains de diamonds

À chaque gain de diamonds (pari, parrainage…), la fonction `log_diamond_gain()` insère une ligne dans `daily_diamond_ledger`. Cette table est la base du classement journalier.

---

## 3. Tap-to-Earn

### 3.1 Fonctionnement

L'utilisateur appuie sur un bouton pour gagner des tokens. Chaque appui = 1 token.

### 3.2 Limites

| Paramètre | Valeur |
|-----------|--------|
| Tokens par tap | 1 |
| Taille de lot max | 10 taps par requête |
| Limite douce (client) | 100 taps/jour |
| **Limite dure (serveur)** | **21 000 tokens/jour** |

- La limite dure est vérifiée côté serveur via la table `tap_earn_daily_limits`
- Retourne HTTP `429` si la limite est atteinte
- Reset quotidien basé sur la date (fuseau `Europe/Paris`)

### 3.3 Stockage

- Table `tap_earnings` : log horodaté de chaque gain
- Table `tap_earn_daily_limits` : compteur journalier par utilisateur (user_id, date)
- Contrainte : `tokens_earned` entre 0 et 21 000 sur la table `tap_earn_daily_limits`

---

## 4. Récompenses journalières

### 4.1 Principe

Chaque jour, l'utilisateur peut réclamer une récompense en tokens basée sur son **classement de la veille** dans le classement journalier des diamants.

### 4.2 Tiers de récompense

| Rang | Récompense |
|------|-----------|
| #1 | **2 000 tokens** |
| #2 — #3 | **1 200 tokens** |
| #4 — #10 | **600 tokens** |
| #11 — #50 | **250 tokens** |
| #51 — #100 | **100 tokens** |
| #101+ | Non éligible |

### 4.3 Règles

- Une seule réclamation par utilisateur par jour (contrainte unique sur `user_id, day_key`)
- Le rang est calculé depuis la table `daily_diamond_ledger` (agrégation de la veille)
- La réclamation crédite `profiles.tokens` et enregistre dans `daily_leaderboard_rewards_claims`
- Fuseau horaire : `Europe/Paris` — "hier" = date calendrier précédente en heure parisienne

### 4.4 Statuts possibles

- `claimable` — récompense disponible
- `already_claimed` — déjà réclamée aujourd'hui
- `not_eligible` — rang > 100 ou aucune activité la veille

---

## 5. Challenges hebdomadaires

### 5.1 Principe

Chaque semaine (lundi–dimanche, heure de Paris), un challenge de pronostics est créé automatiquement. Les utilisateurs prédisent les scores exacts de matchs réels récupérés via The Odds API.

### 5.2 Accès

- **Réservé aux utilisateurs Premium** (vérification via trigger base de données)
- Aucune mise en tokens — uniquement des points

### 5.3 Système de points

| Pronostic | Calcul |
|-----------|--------|
| Score exact | `(100 × cote) + 150 points` |
| Bon résultat (sans score exact) | `100 × cote points` |
| Mauvais pronostic | `0 point` |

La cote est capturée au moment du pronostic (`odds_snapshot`).

### 5.4 Ligues supportées

- Ligue 1 (`soccer_france_ligue_one`)
- Premier League (`soccer_epl`)
- La Liga (`soccer_spain_la_liga`)
- Serie A (`soccer_italy_serie_a`)
- Bundesliga (`soccer_germany_bundesliga`)
- Champions League (`soccer_uefa_champs_league`)

### 5.5 Création automatique

1. Vérification d'un challenge actif dans la semaine en cours
2. Si aucun : appel à The Odds API (timeout 8s par ligue)
3. Filtrage : matchs dans la plage de la semaine, après l'heure actuelle
4. Création atomique via `create_challenge_with_matches()` (SECURITY DEFINER)

### 5.6 Résolution

- Déclenchée automatiquement quand les matchs passent à `finished`
- Trigger `auto_resolve_challenge_predictions` calcule les points
- Les prédictions `is_resolved = false` sont évaluées par la fonction `calculate_challenge_points()`

---

## 6. Classement global et système de saisons

### 6.1 Score

- Basé sur `profiles.leaderboard_score` (bigint cumulatif)
- Alimenté par les diamonds gagnés sur les paris
- Classement : `ORDER BY leaderboard_score DESC, username ASC`

### 6.2 Types de classement

- **Global** : tous les utilisateurs via `get_leaderboard(limit, offset)`
- **Amis** : uniquement les amis acceptés via `get_friends_leaderboard(user_id, limit, offset)`
- **Rang personnel** : via `get_user_rank(user_id)`

### 6.3 Système de saisons

Le classement global par diamants fonctionne par **saisons mensuelles**. Chaque saison possède :

- Une **date de début** (automatique, immédiate après la fin de la saison précédente)
- Une **date de fin** (le 1er du mois suivant à 00h00, heure de Paris)
- Un **classement des joueurs** basé sur les diamants accumulés durant la saison

| Saison | Début | Fin |
|--------|-------|-----|
| Saison 1 | Lancement | 1 avril 2026 00h00 (Europe/Paris) |
| Saison 2 | 1 avril 2026 00h00 | 1 mai 2026 00h00 |
| Saison N | 1er du mois | 1er du mois suivant 00h00 |

### 6.4 Fin de saison — processus

À la fin du compte à rebours d'une saison :

1. **Distribution des récompenses** selon le classement final de la saison
2. **Reset global des diamants** : `profiles.diamonds` remis à 0 pour tous les joueurs
3. **Nouvelle saison** : démarre immédiatement, le classement repart de zéro

### 6.5 Ce que le reset NE touche PAS

Le reset des diamants en fin de saison **ne modifie pas** :

- Les statistiques utilisateur (`total_bets`, `won_bets`, etc.)
- L'historique des paris (`bets`, `combo_bets`)
- Les tokens des joueurs
- Le statut premium
- Les données de parrainage et d'amitié
- L'historique du classement journalier (`daily_diamond_ledger`)

Seul le solde de diamants (`profiles.diamonds`) utilisé pour le classement saisonnier est remis à zéro.

### 6.6 Objectif économique des saisons

- **Eviter l'inflation** : les diamants ne s'accumulent pas indéfiniment
- **Equité** : permet aux nouveaux joueurs de rivaliser à chaque nouvelle saison
- **Engagement** : crée des cycles de compétition réguliers et prévisibles
- **Progression** : maintient un système de progression saisonnier motivant

---

## 7. Classement journalier

### 7.1 Source

Table `daily_diamond_ledger` — chaque gain de diamonds est enregistré avec :
- `user_id`
- `amount` (nombre de diamonds gagnés)
- `source` : `bet_win`, `combo_win`, `referral`, `admin_adjust`
- `day_key` : date calendrier (Europe/Paris)

### 7.2 Calcul du rang

Agrégation `SUM(amount)` par utilisateur pour un `day_key` donné.

### 7.3 Accès

- Via `get_daily_leaderboard(p_day_key, p_limit)`
- Vues pré-calculées : `daily_diamond_leaderboard_today`, `daily_diamond_leaderboard_yesterday`

---

## 8. Système de parrainage

### 8.1 Lien de parrainage

Format : `{APP_URL}/auth?ref={referrer_user_id}`

### 8.2 Récompenses

- Parrain : **+10 diamonds**
- Parrainé : **+10 diamonds**
- Les deux deviennent automatiquement amis
- Les diamonds sont loggés dans `daily_diamond_ledger` (source: `referral`)

### 8.3 Processus

1. Parrainé s'inscrit via le lien (paramètre `ref` en URL)
2. `referrer_id` stocké dans les métadonnées auth à l'inscription
3. Après création du profil : `POST /api/referrals` crée l'entrée
4. Trigger base de données déclenche les récompenses automatiquement
5. Tentatives : 5 essais (attente 1s entre chaque) pour trouver le profil du nouveau

### 8.4 Contraintes

- Un utilisateur ne peut être parrainé qu'une seule fois (`referred_id` unique dans `referrals`)
- Aucune limite de parrainages pour le parrain

---

## 9. Système amis

### 9.1 Tables

Deux tables coexistent (héritage historique) :
- `friends` : relation directe, non bidirectionnelle (legacy)
- `friendships` : bidirectionnelle avec statut `pending` / `accepted`

### 9.2 Flux d'ajout

1. Utilisateur A envoie une demande → `friendships` avec `status = 'pending'`
2. Utilisateur B accepte → `status = 'accepted'`

### 9.3 Utilités

- Affichage dans le classement amis
- Créé automatiquement lors d'un parrainage
- Recherche d'utilisateurs : ILIKE insensible à la casse, limite 20 résultats

---

## 10. Premium

### 10.1 Activation

- `profiles.is_premium = true` : premium permanent
- `profiles.premium_until > now()` : premium temporaire (date d'expiration)
- Fonction : `is_user_premium(uid)` — retourne `true` si l'une des deux conditions est remplie

### 10.2 Avantages

- Accès aux challenges hebdomadaires
- Vérification multi-couche : frontend + trigger base de données

### 10.3 Blocage non-premium

Trigger `check_premium_before_challenge_entry()` sur la table `challenge_entries` :
- Si `NOT is_user_premium(auth.uid())` → exception levée
- Message : "Premium requis : Seuls les utilisateurs Premium peuvent participer…"

---

## 11. Limites journalières récapitulatif

| Fonctionnalité | Limite | Contrôle | Fuseau |
|----------------|--------|----------|--------|
| Paris par jour | **5** | RPC `get_user_daily_bets_count()` | Europe/Paris |
| Tokens tap-to-earn | **21 000 tokens/jour** | Serveur + table `tap_earn_daily_limits` | Europe/Paris |
| Taps par jour (UI) | 100 | Client-side | — |
| Récompense journalière | 1 réclamation/jour | Contrainte unique `(user_id, day_key)` | Europe/Paris |
| Parrainage par inscrit | 1 seul | Contrainte unique sur `referred_id` | — |
| Challenges premium | Illimité | Statut premium requis | — |
