# EazyBet — Référence API

Ce document décrit tous les endpoints REST de l'application EazyBet (Next.js Route Handlers).

**Base URL** : `/api`

**Authentification** : La plupart des endpoints nécessitent un header `Authorization: Bearer <supabase_jwt_token>`.

---

## Table des matières

1. [Authentification](#1-authentification)
2. [Paris](#2-paris)
3. [Matchs](#3-matchs)
4. [Utilisateur](#4-utilisateur)
5. [Récompenses journalières](#5-récompenses-journalières)
6. [Classements](#6-classements)
7. [Amis](#7-amis)
8. [Parrainages](#8-parrainages)
9. [Challenges](#9-challenges)
10. [Succès (Achievements)](#10-succès-achievements)
11. [Codes d'erreur communs](#11-codes-derreur-communs)

---

## 1. Authentification

### `POST /api/auth/register`

Créer un nouveau compte.

**Auth requise** : Non

**Body** :
```json
{
  "email": "user@example.com",
  "password": "motdepasse123",
  "username": "MonPseudo",
  "referrerId": "uuid-du-parrain" // optionnel
}
```

**Réponse 200** :
```json
{
  "message": "Account created successfully",
  "user": { "id": "uuid", "email": "user@example.com" }
}
```

**Erreurs** :
- `400` — Username déjà pris, email invalide, mot de passe trop court
- `409` — Email déjà utilisé

---

### `POST /api/auth/login`

Se connecter avec email + mot de passe.

**Auth requise** : Non

**Body** :
```json
{
  "email": "user@example.com",
  "password": "motdepasse123"
}
```

**Réponse 200** :
```json
{
  "user": { "id": "uuid", "email": "user@example.com" },
  "session": { "access_token": "jwt...", "refresh_token": "..." }
}
```

---

### `POST /api/auth/logout`

Se déconnecter.

**Auth requise** : Oui

**Body** : vide

**Réponse 200** :
```json
{ "message": "Logged out successfully" }
```

---

### `POST /api/auth/forgot-password`

Envoyer un email de réinitialisation de mot de passe.

**Auth requise** : Non

**Body** :
```json
{ "email": "user@example.com" }
```

**Réponse 200** :
```json
{ "message": "Password reset email sent" }
```

---

### `POST /api/auth/update-password`

Changer le mot de passe (après avoir reçu le lien de reset).

**Auth requise** : Oui

**Body** :
```json
{ "password": "nouveau_mot_de_passe" }
```

**Réponse 200** :
```json
{ "message": "Password updated successfully" }
```

---

## 2. Paris

### `POST /api/bets/place`

Placer un pari simple ou combiné.

**Auth requise** : Oui

**Body (pari simple)** :
```json
{
  "match_id": "uuid-du-match",
  "amount": 100,
  "choice": "A",
  "stakeType": "tokens"
}
```

| Champ | Type | Requis | Valeurs |
|-------|------|--------|---------|
| `match_id` | uuid | Oui | ID du match |
| `amount` | integer | Oui | > 0 |
| `choice` | string | Oui | `"A"`, `"Draw"`, `"B"` |
| `stakeType` | string | Non | `"tokens"` (défaut), `"diamonds"` |

**Réponse 200** :
```json
{
  "bet": {
    "id": "uuid",
    "match_id": "uuid",
    "amount": 100,
    "choice": "A",
    "odds": 2.10,
    "potential_win": 210,
    "is_win": null
  },
  "new_balance": {
    "tokens": 900,
    "diamonds": 0
  }
}
```

**Erreurs** :
- `400` — Match non disponible (statut != 'upcoming'), solde insuffisant, montant invalide
- `429` — Limite journalière de 5 paris atteinte

---

### `GET /api/bets/place`

Récupérer les paris de l'utilisateur connecté.

**Auth requise** : Oui

**Query params** :
| Paramètre | Type | Description |
|-----------|------|-------------|
| `status` | string | `"active"` (is_win=null) ou `"history"` (is_win!=null) |

**Réponse 200** :
```json
{
  "bets": [
    {
      "id": "uuid",
      "match_id": "uuid",
      "amount": 100,
      "choice": "A",
      "odds": 2.10,
      "is_win": null,
      "bet_currency": "tokens",
      "created_at": "2026-03-08T...",
      "matches": {
        "team_a": "PSG",
        "team_b": "Lyon",
        "status": "upcoming",
        "match_date": "2026-03-10T..."
      }
    }
  ]
}
```

---

### `POST /api/bets/resolve`

Résoudre tous les paris des matchs terminés.

**Auth requise** : Oui

**Body** : vide

**Réponse 200** :
```json
{
  "resolved": 12,
  "message": "12 bets resolved"
}
```

---

### `GET /api/bets/results`

Récupérer les résultats récents.

**Auth requise** : Oui

**Réponse 200** :
```json
{
  "results": [
    {
      "bet_id": "uuid",
      "is_win": true,
      "tokens_rewarded": 210,
      "diamonds_rewarded": 1,
      "match": { ... }
    }
  ]
}
```

---

### `POST /api/bets/cleanup`

Nettoyer les paris orphelins (matchs supprimés).

**Auth requise** : Oui (admin recommandé)

**Réponse 200** :
```json
{ "cleaned": 3 }
```

---

## 3. Matchs

### `GET /api/matches`

Récupérer les matchs disponibles.

**Auth requise** : Oui

**Query params** :
| Paramètre | Type | Description |
|-----------|------|-------------|
| `status` | string | `"upcoming"`, `"live"`, `"finished"` |
| `sport` | string | Type de sport (ex: `"football"`) |
| `limit` | integer | Nombre de résultats (défaut: 50) |

**Réponse 200** :
```json
{
  "matches": [
    {
      "id": "uuid",
      "team_a": "PSG",
      "team_b": "Lyon",
      "league": "soccer_france_ligue_one",
      "odds_a": 1.75,
      "odds_draw": 3.40,
      "odds_b": 4.50,
      "status": "upcoming",
      "match_date": "2026-03-10T20:00:00Z",
      "team_a_badge": "https://...",
      "team_b_badge": "https://..."
    }
  ]
}
```

---

### `POST /api/matches/sync-real`

Synchroniser les matchs depuis The Odds API.

**Auth requise** : Oui (admin)

**Réponse 200** :
```json
{
  "synced": 24,
  "leagues": ["soccer_france_ligue_one", "soccer_epl"],
  "message": "24 matches synced"
}
```

---

### `POST /api/matches/resolve`

Forcer la résolution d'un match (admin).

**Auth requise** : Oui (admin)

**Body** :
```json
{
  "match_id": "uuid",
  "result": "A",
  "score_home": 2,
  "score_away": 1
}
```

---

### `POST /api/matches/add-demo`

Ajouter des matchs de démonstration.

**Auth requise** : Oui (admin)

**Réponse 200** :
```json
{ "added": 5, "message": "5 demo matches added" }
```

---

### `GET /api/matches/test-odds-api`

Tester la connexion à The Odds API et afficher le quota restant.

**Auth requise** : Oui (admin)

**Réponse 200** :
```json
{
  "status": "ok",
  "quota_used": 120,
  "quota_remaining": 380,
  "sample_match": { ... }
}
```

---

## 4. Utilisateur

### `GET /api/user/profile`

Récupérer le profil de l'utilisateur connecté.

**Auth requise** : Oui

**Réponse 200** :
```json
{
  "profile": {
    "id": "uuid",
    "username": "MonPseudo",
    "avatar_url": "https://...",
    "tokens": 1500,
    "diamonds": 25,
    "total_bets": 42,
    "won_bets": 18,
    "is_premium": false,
    "premium_until": null,
    "leaderboard_score": 240,
    "created_at": "2026-01-15T..."
  }
}
```

---

### `POST /api/user/update-profile`

Modifier le profil utilisateur.

**Auth requise** : Oui

**Body** :
```json
{
  "username": "NouveauPseudo",
  "avatar_url": "https://cloudinary.com/..."
}
```

**Erreurs** :
- `400` — Username déjà pris

---

### `POST /api/user/tap-earn`

Gagner des tokens par tap.

**Auth requise** : Oui

**Body** :
```json
{ "taps": 5 }
```

| Champ | Type | Contrainte |
|-------|------|------------|
| `taps` | integer | Entre 1 et 10 |

**Réponse 200** :
```json
{
  "tokens_earned": 5,
  "new_balance": 1505,
  "taps_used": 5,
  "remaining_taps": 95,
  "limitReached": false
}
```

**Erreur 429** (limite atteinte) :
```json
{
  "error": "Daily limit reached",
  "limitReached": true,
  "tokens_earned": 0
}
```

---

### `GET /api/user/tap-earn`

Vérifier le statut tap-to-earn du jour.

**Auth requise** : Oui

**Réponse 200** :
```json
{
  "taps_used": 47,
  "taps_remaining": 53,
  "total_tokens_earned_today": 47,
  "dailyLimit": 21000,
  "limitReached": false
}
```

---

### `POST /api/user/complete-tutorial`

Marquer le tutoriel comme vu.

**Auth requise** : Oui

**Réponse 200** :
```json
{ "message": "Tutorial marked as completed" }
```

---

### `POST /api/user/reset`

Réinitialiser le compte utilisateur (tokens, diamonds, paris).

**Auth requise** : Oui

**Réponse 200** :
```json
{ "message": "Account reset successfully" }
```

---

## 5. Récompenses journalières

### `GET /api/daily-reward/status`

Vérifier si une récompense journalière est disponible.

**Auth requise** : Oui (header `Authorization: Bearer <token>`)

**Réponse 200** :
```json
{
  "status": "claimable",
  "rank": 7,
  "reward_tokens": 600,
  "day": "2026-03-07",
  "already_claimed": false
}
```

Valeurs de `status` :
- `"claimable"` — Récompense disponible (rang ≤ 100)
- `"already_claimed"` — Déjà réclamée aujourd'hui
- `"not_eligible"` — Rang > 100 ou pas d'activité la veille

---

### `POST /api/daily-reward/claim`

Réclamer la récompense journalière.

**Auth requise** : Oui

**Body** : vide

**Réponse 200** :
```json
{
  "message": "Reward claimed successfully",
  "rank": 7,
  "reward_tokens": 600,
  "new_balance": 2100
}
```

**Erreurs** :
- `400` — Non éligible
- `409` — Déjà réclamée

---

## 6. Classements

### `GET /api/leaderboard`

Classement global ou classement amis.

**Auth requise** : Non (global) / Oui (amis)

**Query params** :
| Paramètre | Type | Défaut | Description |
|-----------|------|--------|-------------|
| `limit` | integer | 50 | Entre 1 et 500 |
| `offset` | integer | 0 | Pour la pagination |
| `userId` | uuid | — | Pour récupérer le rang personnel |
| `friendsOnly` | boolean | false | Afficher uniquement les amis |

**Réponse 200 (liste)** :
```json
{
  "leaderboard": [
    {
      "rank": 1,
      "user_id": "uuid",
      "username": "Champion",
      "avatar_url": "https://...",
      "leaderboard_score": 15420
    }
  ],
  "total": 1250,
  "userRank": 42
}
```

---

### `GET /api/daily-leaderboard`

Classement journalier des diamonds.

**Auth requise** : Non

**Query params** :
| Paramètre | Type | Défaut | Description |
|-----------|------|--------|-------------|
| `day` | date (YYYY-MM-DD) | aujourd'hui | Jour du classement |
| `limit` | integer | 50 | Maximum 100 |

**Réponse 200** :
```json
{
  "leaderboard": [
    {
      "rank": 1,
      "user_id": "uuid",
      "username": "DiamondKing",
      "avatar_url": "https://...",
      "total_diamonds_gained": 285
    }
  ],
  "day": "2026-03-07"
}
```

---

## 7. Amis

### `GET /api/friends`

Récupérer la liste d'amis ou rechercher des utilisateurs.

**Auth requise** : Oui

**Query params** :
| Paramètre | Type | Description |
|-----------|------|-------------|
| `userId` | uuid | Requis — ID de l'utilisateur |
| `search` | string | Optionnel — Recherche par username (ILIKE, max 20) |

**Réponse 200 (liste amis)** :
```json
{
  "friends": [
    {
      "id": "uuid",
      "username": "MonAmi",
      "avatar_url": "https://...",
      "leaderboard_score": 3200
    }
  ]
}
```

**Réponse 200 (recherche)** :
```json
{
  "users": [
    {
      "id": "uuid",
      "username": "NouvelAmi",
      "avatar_url": "https://..."
    }
  ]
}
```

---

### `POST /api/friends`

Envoyer une demande d'amitié.

**Auth requise** : Oui

**Body** :
```json
{
  "userId": "uuid-expéditeur",
  "targetUserId": "uuid-destinataire"
}
```

**Réponse 200** :
```json
{
  "friendship": {
    "id": "uuid",
    "user_id": "uuid",
    "friend_id": "uuid",
    "status": "pending"
  }
}
```

**Erreurs** :
- `409` — Amitié déjà existante (pending ou accepted)

---

### `DELETE /api/friends`

Supprimer un ami.

**Auth requise** : Oui

**Query params** :
| Paramètre | Type | Description |
|-----------|------|-------------|
| `userId` | uuid | Utilisateur courant |
| `friendId` | uuid | Ami à supprimer |

**Réponse 200** :
```json
{ "message": "Friend removed" }
```

---

### `GET /api/friends/requests`

Voir les demandes d'amitié en attente.

**Auth requise** : Oui

**Query params** : `userId`

**Réponse 200** :
```json
{
  "requests": [
    {
      "id": "uuid",
      "user_id": "uuid",
      "username": "QuiVeutEtreMonAmi",
      "avatar_url": "https://..."
    }
  ]
}
```

---

## 8. Parrainages

### `GET /api/referrals`

Récupérer les informations de parrainage.

**Auth requise** : Non (userId en query param)

**Query params** :
| Paramètre | Type | Description |
|-----------|------|-------------|
| `userId` | uuid | Requis |

**Réponse 200** :
```json
{
  "referralLink": "https://app.eazybet.com/auth?ref=uuid",
  "referralCount": 3,
  "referrals": [
    {
      "id": "uuid",
      "referred_id": "uuid",
      "username": "Parrainé",
      "created_at": "2026-02-10T..."
    }
  ],
  "referredBy": {
    "id": "uuid",
    "username": "MonParrain"
  }
}
```

---

### `POST /api/referrals`

Enregistrer un parrainage.

**Auth requise** : Non (déclenché automatiquement à l'inscription)

**Body** :
```json
{
  "referrerId": "uuid-du-parrain",
  "referredId": "uuid-du-parrainé"
}
```

**Réponse 200** :
```json
{
  "message": "Referral reward granted",
  "referral": { "id": "uuid", "rewarded": true }
}
```

**Note** : Jusqu'à 5 tentatives avec 1s d'attente entre chaque si le profil du parrainé n'est pas encore visible (délai de propagation auth).

---

## 9. Challenges

### `GET /api/challenges/weekly`

Récupérer le challenge hebdomadaire en cours.

**Auth requise** : Non (mais adapte les données si userId fourni)

**Réponse 200** :
```json
{
  "challenge": {
    "id": "uuid",
    "name": "Challenge Semaine du 03/03 au 09/03",
    "description": "...",
    "start_date": "2026-03-03T00:00:00Z",
    "end_date": "2026-03-09T23:59:59Z",
    "status": "active",
    "premium_required": true,
    "participants_count": 47,
    "challenge_matches": [
      {
        "id": "uuid",
        "order_position": 1,
        "matches": {
          "team_a": "PSG",
          "team_b": "Marseille",
          "odds_a": 1.80,
          "odds_draw": 3.50,
          "odds_b": 4.20,
          "match_date": "2026-03-05T..."
        }
      }
    ]
  },
  "debug": {
    "api_status": "success",
    "matches_found_count": 8,
    "challenge_created": false,
    "response_time_ms": 342
  }
}
```

---

## 10. Succès (Achievements)

### `GET /api/achievements`

Récupérer les succès débloqués.

**Auth requise** : Oui

**Query params** : `userId`

**Réponse 200** :
```json
{
  "achievements": [
    {
      "id": "uuid",
      "name": "Premier pari",
      "description": "Placer votre premier pari",
      "unlocked": true,
      "unlocked_at": "2026-01-20T..."
    }
  ]
}
```

---

### `POST /api/achievements/claim`

Réclamer la récompense d'un succès.

**Auth requise** : Oui

**Body** :
```json
{ "achievement_id": "uuid" }
```

**Réponse 200** :
```json
{
  "message": "Achievement reward claimed",
  "tokens_awarded": 500
}
```

---

## 11. Codes d'erreur communs

| Code HTTP | Signification |
|-----------|---------------|
| `400` | Requête invalide — paramètres manquants ou incorrects |
| `401` | Non authentifié — token manquant ou expiré |
| `403` | Accès refusé — permissions insuffisantes |
| `404` | Ressource non trouvée |
| `409` | Conflit — ressource déjà existante |
| `429` | Limite atteinte — quota journalier dépassé |
| `500` | Erreur serveur interne |

**Format d'erreur standard** :
```json
{
  "error": "Description de l'erreur",
  "code": "ERROR_CODE_OPTIONNEL"
}
```

**Format de succès standard** :
```json
{
  "data": { ... },
  "message": "Message optionnel"
}
```
