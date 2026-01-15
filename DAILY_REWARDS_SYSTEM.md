# Système de Récompenses Journalières

## Vue d'ensemble

Le système de récompenses journalières permet aux joueurs de gagner des jetons en fonction de leur classement dans le leaderboard journalier de la veille. Les récompenses sont réclamables une seule fois par jour.

## Architecture

### Base de données

#### Table `daily_leaderboard_rewards_claims`

Cette table enregistre toutes les réclamations de récompenses.

**Colonnes :**
- `id` (uuid) - Identifiant unique
- `user_id` (uuid) - Référence vers l'utilisateur
- `day_key` (date) - Date du classement récompensé (J-1)
- `rank` (integer) - Rang de l'utilisateur ce jour-là
- `reward_tokens` (integer) - Nombre de jetons attribués
- `claimed_at` (timestamptz) - Date et heure de la réclamation

**Contraintes :**
- Unique (user_id, day_key) - Empêche les doubles réclamations

**Index :**
- Sur `day_key` pour les requêtes par date
- Sur `(user_id, day_key)` pour les vérifications de réclamation

### Fonctions SQL

#### `credit_tokens(user_id, amount, reason)`

Fonction sécurisée (SECURITY DEFINER) qui crédite des jetons à un utilisateur.

**Paramètres :**
- `target_user_id` (uuid) - ID de l'utilisateur
- `amount` (integer) - Nombre de jetons à créditer
- `reason` (text) - Raison du crédit (par défaut 'daily_reward')

**Retour :** boolean (succès/échec)

#### `claim_daily_reward(claiming_user_id)`

Fonction principale qui gère la réclamation de récompense.

**Processus :**
1. Calcule la date d'hier en timezone Europe/Paris
2. Vérifie si la récompense a déjà été réclamée
3. Récupère le rang de l'utilisateur dans le classement d'hier
4. Détermine le montant de la récompense selon le rang
5. Enregistre la réclamation et crédite les jetons (transaction atomique)

**Retour :** JSON avec le statut et les détails

## Paliers de récompenses

Basé sur le rang dans le classement journalier d'hier :

| Rang | Récompense |
|------|-----------|
| #1 | 2000 jetons |
| #2-3 | 1200 jetons |
| #4-10 | 600 jetons |
| #11-50 | 250 jetons |
| #51-100 | 100 jetons |
| >100 | 0 jeton |

## API Endpoints

### POST `/api/daily-reward/claim`

Réclame la récompense journalière de l'utilisateur.

**Authentification :** Requise

**Réponse :**
```json
{
  "status": "claimed" | "already_claimed" | "not_eligible" | "error",
  "rank": 5,
  "reward_tokens": 600,
  "new_token_balance": 12600,
  "day_key": "2026-01-14"
}
```

### GET `/api/daily-reward/status`

Vérifie le statut de la récompense sans la réclamer.

**Authentification :** Requise

**Réponse :**
```json
{
  "status": "claimable" | "already_claimed" | "not_eligible",
  "rank": 5,
  "reward_tokens": 600,
  "day_key": "2026-01-14",
  "diamonds_won": 150
}
```

## Interface utilisateur

### Dans la modale Daily Leaderboard

La section de récompenses s'affiche dans l'onglet "Aujourd'hui" et montre :

**États possibles :**

1. **Récompense réclamable** (status: 'claimable')
   - Bordure verte
   - Bouton "Réclamer" actif
   - Affiche le rang d'hier et le montant de la récompense

2. **Récompense déjà réclamée** (status: 'already_claimed')
   - Bordure bleue
   - Icône de validation
   - Texte "Réclamée"

3. **Non éligible** (status: 'not_eligible')
   - Bordure grise
   - Message explicatif
   - Texte "Non éligible"

### Notifications

Utilise `sonner` pour afficher des toasts :
- Succès : "Récompense réclamée ! +XXX jetons"
- Info : "Récompense déjà réclamée"
- Erreur : Messages d'erreur appropriés

## Sécurité

### Protection contre les doubles réclamations

1. **Contrainte unique en base de données** : (user_id, day_key)
2. **Vérification côté fonction SQL** : Vérifie l'existence avant insertion
3. **Transaction atomique** : La réclamation et le crédit sont dans la même transaction

### Row Level Security (RLS)

- Les utilisateurs peuvent lire uniquement leurs propres réclamations
- L'insertion se fait uniquement via les fonctions sécurisées (SECURITY DEFINER)

### Timezone

Toutes les opérations utilisent la timezone **Europe/Paris** pour garantir la cohérence :
- Calcul de "hier" : `(now() AT TIME ZONE 'Europe/Paris' - interval '1 day')::date`
- Reset quotidien : À minuit heure de Paris

## Flux utilisateur

1. L'utilisateur ouvre la modale du classement journalier
2. Le système charge automatiquement le statut de la récompense
3. Si éligible, l'utilisateur voit le bouton "Réclamer"
4. Au clic, l'API traite la réclamation
5. Un toast confirme la récompense
6. Le statut passe à "Réclamée"
7. Les jetons sont ajoutés au solde de l'utilisateur

## Maintenance

### Nettoyage des anciennes données

Il est recommandé de nettoyer périodiquement les anciennes réclamations (>30 jours) :

```sql
DELETE FROM daily_leaderboard_rewards_claims
WHERE day_key < CURRENT_DATE - INTERVAL '30 days';
```

### Monitoring

Points à surveiller :
- Nombre de réclamations par jour
- Distribution des rangs récompensés
- Montant total de jetons distribués
- Erreurs lors des réclamations

## Tests

### Test manuel

1. Créer des entrées dans `daily_leaderboard_entries` pour hier
2. Ouvrir la modale du classement journalier
3. Vérifier que la récompense s'affiche correctement
4. Cliquer sur "Réclamer"
5. Vérifier que les jetons sont crédités
6. Vérifier qu'une seconde réclamation est impossible

### Requêtes SQL de test

```sql
-- Vérifier les réclamations d'un utilisateur
SELECT * FROM daily_leaderboard_rewards_claims
WHERE user_id = 'USER_ID'
ORDER BY day_key DESC;

-- Statistiques des récompenses d'un jour
SELECT
  COUNT(*) as total_claims,
  SUM(reward_tokens) as total_tokens_distributed,
  AVG(rank) as avg_rank
FROM daily_leaderboard_rewards_claims
WHERE day_key = '2026-01-14';

-- Top réclamants
SELECT
  p.username,
  COUNT(*) as claims_count,
  SUM(dlrc.reward_tokens) as total_tokens
FROM daily_leaderboard_rewards_claims dlrc
JOIN profiles p ON p.user_id = dlrc.user_id
GROUP BY p.username
ORDER BY total_tokens DESC
LIMIT 10;
```

## Notes importantes

- Les récompenses sont **uniquement en jetons**, pas en diamants
- Le classement global n'est **pas affecté** par ce système
- Une récompense ne peut être réclamée **qu'une seule fois par jour**
- Le système utilise le classement de **la veille** (J-1)
- La timezone **Europe/Paris** est utilisée pour tous les calculs de dates
