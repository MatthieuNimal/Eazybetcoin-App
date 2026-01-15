# Correctif du bug d'affichage des Récompenses Journalières

## Problème identifié

La section "Récompense d'hier" ne s'affichait pas dans la modale du classement journalier à cause d'une condition qui masquait le bloc pendant le chargement.

## Correctifs appliqués

### 1. Interface utilisateur (daily-leaderboard-modal.tsx)

**Problème :** Le bloc de récompenses était masqué si `rewardStatus.status !== 'loading'`, ce qui empêchait l'affichage si le statut restait bloqué sur 'loading'.

**Solution :**
- Le bloc de récompenses est maintenant **toujours visible** dans l'onglet "Aujourd'hui"
- Affichage d'un état de chargement avec spinner et texte "Chargement..."
- Gestion de tous les états possibles :
  - `loading` : Spinner animé + "Chargement..."
  - `claimable` : Rang + récompense + bouton "Réclamer" (vert)
  - `already_claimed` : Rang + récompense + badge "Réclamée" (bleu)
  - `not_eligible` : Message explicatif + "Non éligible" (gris)

**Debug en développement :**
- Ajout d'une ligne de debug visible uniquement en mode développement
- Format : `debug: day_key=YYYY-MM-DD | status=XXX | reward=XXX | rank=XXX`
- Permet de diagnostiquer rapidement les problèmes

### 2. Gestion des erreurs dans fetchRewardStatus

**Problème :** Les erreurs API n'étaient pas gérées, laissant le statut bloqué sur 'loading'.

**Solution :**
- Gestion des erreurs HTTP (status !== 200)
- Gestion des erreurs réseau (catch)
- Mise à jour systématique du state avec un message d'erreur approprié
- Logs détaillés dans la console pour le debugging

### 3. API /api/daily-reward/status

**Problème :** L'endpoint pouvait retourner des erreurs 500 sans structure JSON cohérente.

**Solution :**
- **Retour structuré dans tous les cas**, même en cas d'erreur
- Format de réponse standardisé :
  ```json
  {
    "status": "claimable" | "already_claimed" | "not_eligible",
    "rank": number | null,
    "reward_tokens": number,
    "day_key": "YYYY-MM-DD",
    "message": "Message descriptif",
    "error": "Détails technique (uniquement en cas d'erreur)"
  }
  ```

**Améliorations apportées :**

1. **Gestion des erreurs d'authentification :**
   - Retourne un JSON structuré avec status 401
   - Message : "Non authentifié"

2. **Gestion des erreurs de base de données :**
   - Erreur sur la vérification de claim
   - Erreur sur la récupération du leaderboard
   - Erreur sur le calcul du classement
   - Toutes retournent un JSON structuré avec le message d'erreur

3. **Logs détaillés :**
   - `[DAILY_REWARD_STATUS]` préfixe pour tous les logs
   - Log de l'utilisateur et de la date calculée
   - Log du statut de claim existant
   - Log du rang et de la récompense calculés
   - Log des erreurs avec contexte

4. **Gestion du cas "non éligible" :**
   - Message clair : "Aucune activité trouvée dans le classement d'hier"
   - Ou : "Classement hors des rangs récompensés" (rang > 100)

### 4. Timezone Europe/Paris

Le système utilise correctement la timezone Europe/Paris pour calculer "hier" :
```javascript
const parisDate = new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' });
const yesterday = new Date(parisDate);
yesterday.setDate(yesterday.getDate() - 1);
const yesterdayKey = yesterday.toISOString().split('T')[0];
```

## États d'affichage dans l'UI

### État "Chargement"
- Spinner animé
- Icône cadeau avec pulse
- Texte : "Chargement..."
- Fond gris neutre

### État "Réclamable"
- Fond dégradé vert
- Bordure verte
- Rang affiché en jaune : "#X hier"
- Récompense en vert : "+XXX jetons"
- Bouton vert "Réclamer"

### État "Déjà réclamée"
- Fond dégradé bleu
- Bordure bleue
- Rang affiché en jaune
- Récompense affichée
- Badge bleu avec check : "Réclamée"

### État "Non éligible"
- Fond gris neutre
- Bordure grise
- Message explicatif
- Texte "Non éligible" à droite

### État "Erreur"
- Identique à "Non éligible"
- Message d'erreur affiché
- Debug info visible en dev

## Tests recommandés

### 1. Test avec un utilisateur non classé hier
**Résultat attendu :**
- Affichage de "Récompense d'hier"
- Message : "Tu n'étais pas classé hier"
- Statut : "Non éligible"

### 2. Test avec un utilisateur classé dans le top 100 hier
**Résultat attendu :**
- Affichage du rang : "#X hier"
- Affichage de la récompense : "+XXX jetons"
- Bouton "Réclamer" actif
- Statut : "Réclamable"

### 3. Test après réclamation
**Résultat attendu :**
- Affichage du rang et de la récompense
- Badge "Réclamée" visible
- Statut : "Déjà réclamée"
- Impossible de réclamer à nouveau

### 4. Test avec erreur réseau
**Résultat attendu :**
- Affichage de "Récompense d'hier"
- Message : "Impossible de charger la récompense"
- Statut : "Non éligible"
- Debug visible en mode dev

## Debug en développement

Pour vérifier le bon fonctionnement, consulter :

1. **Console navigateur :**
   - Logs `[DAILY_REWARD]` côté front
   - Requêtes vers `/api/daily-reward/status`
   - Erreurs éventuelles

2. **Ligne de debug dans l'UI :**
   - Visible uniquement en NODE_ENV=development
   - Format : `debug: day_key=... | status=... | reward=... | rank=...`
   - Permet de vérifier la date calculée et le statut reçu

3. **Logs serveur :**
   - Logs `[DAILY_REWARD_STATUS]` dans les logs Next.js
   - Détails sur l'utilisateur, la date, le rang, les erreurs

## Commandes SQL utiles pour tester

```sql
-- Voir les récompenses réclamées aujourd'hui
SELECT
  dlrc.*,
  p.username
FROM daily_leaderboard_rewards_claims dlrc
JOIN profiles p ON p.user_id = dlrc.user_id
WHERE dlrc.day_key = (CURRENT_DATE - INTERVAL '1 day')
ORDER BY dlrc.rank;

-- Voir le classement d'hier
SELECT
  p.username,
  SUM(dle.diamonds_won) as total_diamonds,
  COUNT(*) as bets_count
FROM daily_leaderboard_entries dle
JOIN profiles p ON p.user_id = dle.user_id
WHERE dle.day_key = (CURRENT_DATE - INTERVAL '1 day')
GROUP BY p.username, dle.user_id
ORDER BY total_diamonds DESC
LIMIT 100;

-- Vérifier si un utilisateur a réclamé hier
SELECT * FROM daily_leaderboard_rewards_claims
WHERE user_id = 'USER_ID'
AND day_key = (CURRENT_DATE - INTERVAL '1 day');
```

## Résumé des garanties

✅ Le bloc de récompenses est **toujours visible** dans l'onglet "Aujourd'hui"
✅ Tous les états sont gérés : loading, claimable, claimed, not_eligible
✅ Les erreurs sont catchées et affichent un message clair
✅ L'API retourne toujours un JSON structuré
✅ Debug info disponible en développement
✅ Logs détaillés côté serveur
✅ Timezone Europe/Paris respectée
✅ Messages en français, clairs et explicites
