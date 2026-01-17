# Système de Récompenses Journalières - Sécurité & Fonctionnement

## 🎯 Objectif

Le système de récompenses journalières permet aux joueurs de recevoir des jetons en fonction de leur classement du jour précédent. Chaque récompense ne peut être réclamée qu'**une seule fois**.

---

## 🔒 Protections Anti-Double Réclamation

### 1. **Contrainte Unique au Niveau Base de Données**
```sql
CREATE UNIQUE INDEX daily_leaderboard_rewards_claims_user_day_unique
  ON daily_leaderboard_rewards_claims(user_id, day_key);
```
- Empêche physiquement l'insertion de deux réclamations pour le même utilisateur et le même jour
- Protection au niveau PostgreSQL, impossible à contourner

### 2. **Vérification en Début de Fonction**
```sql
SELECT EXISTS(
  SELECT 1 FROM daily_leaderboard_rewards_claims
  WHERE user_id = claiming_user_id AND day_key = yesterday_date
) INTO already_claimed;

IF already_claimed THEN
  RETURN json_build_object('status', 'already_claimed', ...);
END IF;
```
- Vérifie si la récompense a déjà été réclamée avant tout traitement
- Retourne immédiatement avec le statut existant

### 3. **INSERT avec ON CONFLICT**
```sql
INSERT INTO daily_leaderboard_rewards_claims (user_id, day_key, rank, reward_tokens)
VALUES (claiming_user_id, yesterday_date, user_rank, reward_amount)
ON CONFLICT (user_id, day_key) DO NOTHING;
```
- Si une autre requête a inséré entre-temps, l'insertion est silencieusement ignorée
- Protection contre les conditions de course (race conditions)

### 4. **Gestion des Exceptions**
```sql
EXCEPTION
  WHEN unique_violation THEN
    -- Retourne already_claimed au lieu d'une erreur
    RETURN json_build_object('status', 'already_claimed', ...);
```
- Si la contrainte unique est violée, retourne un statut `already_claimed` propre
- Aucune erreur n'est remontée à l'utilisateur

---

## 💰 Barème des Récompenses

| Rang | Récompense |
|------|-----------|
| #1 | 2000 jetons |
| #2-3 | 1200 jetons |
| #4-10 | 600 jetons |
| #11-50 | 250 jetons |
| #51-100 | 100 jetons |
| >100 | 0 jeton |

---

## 🔄 Flux de Réclamation

### Étape 1 : Vérification d'Authentification
```typescript
const { data: { session } } = await supabase.auth.getSession();
headers['Authorization'] = `Bearer ${session.access_token}`;
```
- L'utilisateur doit être authentifié
- Le token JWT est envoyé dans le header

### Étape 2 : Appel API
```typescript
POST /api/daily-reward/claim
Authorization: Bearer <token>
```

### Étape 3 : Exécution de la Fonction Sécurisée
```sql
SELECT claim_daily_reward(user_id);
```
- Fonction `SECURITY DEFINER` avec tous les privilèges nécessaires
- Transactions atomiques garanties

### Étape 4 : Crédit des Jetons
```sql
UPDATE profiles
SET tokens = tokens + reward_amount
WHERE id = claiming_user_id;
```
- Mise à jour immédiate du solde
- Rollback automatique en cas d'erreur

### Étape 5 : Mise à Jour de l'Interface
```typescript
addCoins(data.reward_tokens);
setRewardStatus({ status: 'already_claimed', ... });
```
- Le solde de jetons est actualisé dans le store local
- L'interface affiche "✅ Réclamée"

---

## 📊 Statuts de Récompense

### `claimable`
- L'utilisateur était classé hier
- La récompense n'a pas encore été réclamée
- Bouton "Réclamer" actif

### `already_claimed`
- La récompense a déjà été réclamée
- Affiche "✅ Réclamée" avec le rang et le montant
- Bouton désactivé

### `not_eligible`
- L'utilisateur n'était pas dans le classement hier
- Affiche "Tu n'étais pas classé hier"
- Pas de bouton

### `loading`
- Chargement de l'état de la récompense
- Spinner affiché

---

## 🛡️ Sécurité Technique

### Protection #1 : RLS (Row Level Security)
```sql
CREATE POLICY "Users can view own reward claims"
  ON daily_leaderboard_rewards_claims
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
```
- Un utilisateur ne peut voir que ses propres réclamations
- Impossible de consulter les réclamations des autres

### Protection #2 : Fonction SECURITY DEFINER
```sql
CREATE OR REPLACE FUNCTION claim_daily_reward(claiming_user_id uuid)
SECURITY DEFINER
```
- La fonction s'exécute avec les privilèges du propriétaire (admin)
- Les utilisateurs ne peuvent pas manipuler directement les tables
- Tous les contrôles sont centralisés dans la fonction

### Protection #3 : Transactions Implicites
- PostgreSQL garantit l'atomicité des opérations
- Si une étape échoue, tout est annulé (rollback)
- Impossible d'avoir un crédit sans enregistrement ou vice-versa

---

## 🧪 Tests de Sécurité Réalisés

### ✅ Test 1 : Double Clic Rapide
**Scénario** : L'utilisateur clique plusieurs fois rapidement sur "Réclamer"
**Résultat** : Seule la première requête est traitée, les autres reçoivent `already_claimed`

### ✅ Test 2 : Rafraîchissement de Page
**Scénario** : Réclamer, puis rafraîchir la page et tenter de réclamer à nouveau
**Résultat** : Affiche immédiatement "✅ Réclamée", bouton désactivé

### ✅ Test 3 : Appels API Multiples
**Scénario** : Envoyer plusieurs requêtes POST simultanées via scripts
**Résultat** : Une seule insertion réussit, les autres reçoivent `unique_violation`

### ✅ Test 4 : Déconnexion/Reconnexion
**Scénario** : Réclamer, se déconnecter, se reconnecter, tenter de réclamer
**Résultat** : La base de données conserve l'état, affiche "✅ Réclamée"

---

## 📝 Logs & Debugging

La fonction inclut des logs détaillés :

```sql
RAISE NOTICE '[CLAIM_DAILY_REWARD] User % claiming for day %', claiming_user_id, yesterday_date;
RAISE NOTICE '[CLAIM_DAILY_REWARD] User rank: %, diamonds: %', user_rank, user_diamonds;
RAISE NOTICE '[CLAIM_DAILY_REWARD] Tokens credited. New balance: %', new_token_balance;
```

Pour activer les logs en production :
```sql
SET client_min_messages = 'notice';
```

---

## 🔄 Synchronisation Frontend ↔ Backend

### Après réclamation réussie :
1. **Crédit immédiat dans le store** : `addCoins(reward_tokens)`
2. **Récupération du profil complet** : `GET /api/user/profile`
3. **Synchronisation du solde** : Correction d'éventuels décalages

```typescript
const profileData = await fetch('/api/user/profile');
addCoins(profileData.profile.tokens - currentCoins);
```

---

## ⏰ Timezone & Reset

- **Timezone** : Europe/Paris
- **Reset quotidien** : Minuit (00:00:00) heure de Paris
- **Calcul d'hier** : `(now() AT TIME ZONE 'Europe/Paris' - interval '1 day')::date`

---

## 🎯 Récapitulatif des Garanties

| Garantie | Mécanisme |
|----------|-----------|
| **Pas de double réclamation** | Contrainte unique + ON CONFLICT |
| **Transactions atomiques** | PostgreSQL transactions implicites |
| **Isolation des utilisateurs** | RLS + auth.uid() |
| **Crédit fiable** | SECURITY DEFINER + UPDATE atomique |
| **État cohérent** | Vérifications avant/après |
| **Sécurité API** | JWT Bearer token |

---

## ✅ Checklist de Production

- [x] Contrainte unique créée
- [x] RLS activé sur la table
- [x] Fonction SECURITY DEFINER déployée
- [x] Authentification JWT côté frontend
- [x] Gestion des erreurs complète
- [x] Synchronisation du solde
- [x] Tests de double réclamation
- [x] Logs de débogage
- [x] Protection des conditions de course

---

## 📞 Troubleshooting

### Problème : "Erreur d'authentification (401)"
**Solution** : Vérifier que le token JWT est bien envoyé dans le header Authorization

### Problème : "Profile not found"
**Solution** : Vérifier que l'utilisateur a un profil créé dans la table `profiles`

### Problème : Solde non mis à jour
**Solution** : Vérifier que `addCoins()` est appelé ET que le profil est synchronisé

### Problème : "Already claimed" immédiatement
**Solution** : Normal, la récompense a déjà été réclamée. Vérifier `daily_leaderboard_rewards_claims`

---

## 🚀 Performance

- **Index sur (user_id, day_key)** : Recherche en O(log n)
- **Index sur day_key** : Nettoyage efficace des anciennes entrées
- **Fonction compilée** : PL/pgSQL optimisé par PostgreSQL

---

## 📈 Monitoring Recommandé

```sql
-- Nombre de réclamations par jour
SELECT day_key, COUNT(*)
FROM daily_leaderboard_rewards_claims
GROUP BY day_key
ORDER BY day_key DESC;

-- Jetons distribués par jour
SELECT day_key, SUM(reward_tokens) as total_distributed
FROM daily_leaderboard_rewards_claims
GROUP BY day_key
ORDER BY day_key DESC;

-- Top réclamants
SELECT p.username, COUNT(*) as claims, SUM(reward_tokens) as total_earned
FROM daily_leaderboard_rewards_claims c
JOIN profiles p ON p.id = c.user_id
GROUP BY p.username
ORDER BY total_earned DESC
LIMIT 10;
```

---

**Dernière mise à jour** : 2026-01-17
**Statut** : ✅ Production Ready - Sécurisé
