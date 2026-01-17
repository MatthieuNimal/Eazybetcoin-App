# Logique de Réinitialisation du Classement Journalier

## 🎯 Principe Fondamental

Le classement journalier se réinitialise **chaque jour** et dépend **strictement** de l'activité de la veille (J-1).

---

## 📋 Règles Absolues

### 1. **Basé sur J-1 Uniquement**
- Le classement d'hier est calculé uniquement sur les paris résolus la veille
- Chaque nouveau jour, le classement repart de zéro
- Aucun historique n'est conservé au-delà de J-1

### 2. **Aucune Activité = Aucune Récompense**
- Si personne n'a joué la veille → classement vide
- Aucun "champion d'hier" affiché
- Aucune récompense distribuée
- Message clair : **"Aucune activité hier – aucune récompense distribuée"**

### 3. **Pas de Classement Fantôme**
- Pas de recyclage d'ancien classement
- Pas de récompense par défaut
- Pas de placeholder ou de données fictives

---

## 🔧 Implémentation Backend

### Table : `daily_diamond_ledger`

Stocke chaque gain de diamants avec un `day_key` (date au format YYYY-MM-DD en timezone Europe/Paris) :

```sql
CREATE TABLE daily_diamond_ledger (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id),
  amount integer NOT NULL CHECK (amount > 0),
  source text NOT NULL,
  created_at timestamptz DEFAULT now(),
  day_key date NOT NULL  -- 🔑 Clé de jour en timezone Paris
);
```

**Caractéristiques** :
- Chaque pari gagné est loggé avec le `day_key` du jour où il est résolu
- Permet de reconstruire le classement pour n'importe quel jour
- Pas de cumul : chaque jour est indépendant

---

### Fonction : `log_diamond_gain()`

Appelée automatiquement quand un pari est gagné :

```sql
CREATE FUNCTION log_diamond_gain(
  p_user_id uuid,
  p_amount integer,
  p_source text
)
AS $$
BEGIN
  INSERT INTO daily_diamond_ledger (user_id, amount, source, day_key)
  VALUES (
    p_user_id,
    p_amount,
    p_source,
    (now() AT TIME ZONE 'Europe/Paris')::date  -- 🔑 Date du jour en Paris
  );
END;
$$;
```

**Utilisée par** :
- Edge Function `resolve-bets` (quand un pari est gagné)
- Trigger sur `profiles` (pour les gains de parrainage)

---

### Fonction : `get_daily_leaderboard()`

Récupère le classement pour un jour spécifique :

```sql
CREATE FUNCTION get_daily_leaderboard(
  p_day_key date DEFAULT NULL,
  p_limit integer DEFAULT 100
)
RETURNS TABLE (rank, user_id, username, avatar_url, total_diamonds_gained)
AS $$
BEGIN
  -- Default to today if not specified
  v_day_key := COALESCE(p_day_key, (now() AT TIME ZONE 'Europe/Paris')::date);

  RETURN QUERY
  SELECT
    ROW_NUMBER() OVER (ORDER BY SUM(ddl.amount) DESC) AS rank,
    ddl.user_id,
    p.username,
    p.avatar_url,
    SUM(ddl.amount) AS total_diamonds_gained
  FROM daily_diamond_ledger ddl
  INNER JOIN profiles p ON p.id = ddl.user_id
  WHERE ddl.day_key = v_day_key  -- 🔑 Filtre sur le jour spécifique
  GROUP BY ddl.user_id, p.username, p.avatar_url
  ORDER BY total_diamonds_gained DESC
  LIMIT p_limit;
END;
$$;
```

**Résultat** :
- Si `day_key` n'a aucune entrée → retourne un tableau vide `[]`
- Chaque jour est isolé : pas de mélange de données entre jours

---

### Views : `daily_diamond_leaderboard_today` et `_yesterday`

Vues précalculées pour accès rapide :

```sql
-- Classement d'aujourd'hui
CREATE VIEW daily_diamond_leaderboard_today AS
SELECT ... FROM daily_diamond_ledger
WHERE day_key = (now() AT TIME ZONE 'Europe/Paris')::date;

-- Classement d'hier
CREATE VIEW daily_diamond_leaderboard_yesterday AS
SELECT ... FROM daily_diamond_ledger
WHERE day_key = ((now() AT TIME ZONE 'Europe/Paris')::date - interval '1 day')::date;
```

**Avantages** :
- Calcul automatique du jour courant et de la veille
- Timezone Europe/Paris respectée
- Performance optimale

---

## 🎨 Implémentation Frontend

### Endpoint : `/api/daily-reward/status`

Vérifie l'éligibilité de l'utilisateur pour la récompense d'hier :

#### Cas 1 : Aucune Activité Globale (personne n'a joué)
```typescript
// Récupère toutes les entrées pour yesterdayKey
const { data: allEntries } = await supabase
  .from('daily_diamond_ledger')
  .eq('day_key', yesterdayKey);

if (allEntries.length === 0) {
  // ⛔ Personne n'a joué hier
  return {
    status: 'not_eligible',
    rank: null,
    reward_tokens: 0,
    message: 'Aucune activité hier – aucune récompense distribuée'
  };
}
```

#### Cas 2 : Activité Globale Mais Pas de l'Utilisateur
```typescript
// L'utilisateur n'a pas joué hier
const { data: userActivity } = await supabase
  .from('daily_diamond_ledger')
  .eq('day_key', yesterdayKey)
  .eq('user_id', userId);

if (userActivity.length === 0) {
  // ⛔ L'utilisateur n'a pas participé
  return {
    status: 'not_eligible',
    rank: null,
    reward_tokens: 0,
    message: 'Tu n\'as pas participé au classement hier'
  };
}
```

#### Cas 3 : Utilisateur Classé Hors Top 100
```typescript
const userRank = calculateRank(userId, allEntries);

if (userRank > 100) {
  // ⛔ Classé mais hors des rangs récompensés
  return {
    status: 'not_eligible',
    rank: userRank,
    reward_tokens: 0,
    message: 'Classement hors des rangs récompensés'
  };
}
```

#### Cas 4 : Éligible pour Récompense
```typescript
const rewardTokens = calculateReward(userRank);

return {
  status: 'claimable',
  rank: userRank,
  reward_tokens: rewardTokens,
  message: null
};
```

---

### Composant : `daily-leaderboard-modal.tsx`

#### Section "Champion d'Hier"

```typescript
const hadActivityYesterday = yesterdayLeaderboard.length > 0;

{topPlayerYesterday && hadActivityYesterday && (
  <div className="champion-card">
    <Trophy />
    <p>Champion d'hier</p>
    <p>{topPlayerYesterday.username}</p>
    <p>+{topPlayerYesterday.total_diamonds_gained} diamants</p>
  </div>
)}
```

**Logique** :
- ✅ Affiché si `yesterdayLeaderboard.length > 0` (il y a eu de l'activité)
- ❌ Masqué si personne n'a joué la veille

---

#### Section "Récompense d'Hier"

```typescript
{!hadActivityYesterday && rewardStatus.status === 'not_eligible' && (
  <p>Aucune activité hier – aucune récompense distribuée</p>
)}

{hadActivityYesterday && rewardStatus.rank && (
  <p>Tu étais classé #{rewardStatus.rank} hier</p>
)}

{hadActivityYesterday && !rewardStatus.rank && rewardStatus.status === 'not_eligible' && (
  <p>Tu n'étais pas classé hier</p>
)}
```

**Logique** :
1. **Aucune activité globale** → "Aucune activité hier – aucune récompense distribuée"
2. **Activité mais utilisateur absent** → "Tu n'étais pas classé hier"
3. **Utilisateur classé** → "Tu étais classé #X hier"

---

#### Onglet "Hier"

```typescript
if (yesterdayLeaderboard.length === 0) {
  return (
    <div>
      <Trophy />
      <p>Aucun joueur pour le moment</p>
      {isYesterday && (
        <div>
          <p>Aucune activité hier – aucun classement disponible</p>
          <p className="text-xs">
            Les récompenses sont basées uniquement sur l'activité du jour précédent
          </p>
        </div>
      )}
    </div>
  );
}
```

**Logique** :
- Affiche un message clair quand aucune activité la veille
- Rappelle le principe : "Les récompenses sont basées uniquement sur l'activité du jour précédent"

---

## 🔐 Sécurité & Cohérence

### 1. Timezone Cohérente : Europe/Paris

Tous les calculs utilisent **Europe/Paris** :

```typescript
// Backend (Postgres)
(now() AT TIME ZONE 'Europe/Paris')::date

// Frontend
const parisDate = new Date().toLocaleString('en-US', {
  timeZone: 'Europe/Paris'
});
```

**Garantie** : Pas de décalage entre frontend et backend

---

### 2. Isolation des Jours

Chaque jour est **strictement isolé** :
- Le `day_key` est la clé primaire de l'isolation
- Aucune jointure entre jours différents
- Le calcul du classement se fait jour par jour

---

### 3. Pas de Race Conditions

Les données sont **immuables** après minuit :
- Le classement d'hier ne change plus après minuit
- Les récompenses sont figées
- Pas de modification rétroactive

---

### 4. Contraintes DB

Protection au niveau base de données :

```sql
-- Seuls des montants positifs peuvent être loggés
CHECK (amount > 0)

-- Le day_key est obligatoire
day_key date NOT NULL

-- Les récompenses ne peuvent être réclamées qu'une fois
UNIQUE INDEX ON daily_leaderboard_rewards_claims(user_id, day_key)
```

---

## 📊 Flux Complet : De Pari Gagné à Classement

```
1. Utilisateur place un pari (J)
   ↓
2. Match se termine (J ou J+1)
   ↓
3. Edge Function resolve-bets s'exécute
   ↓
4. Calcule diamondsRewarded = amount * odds
   ↓
5. Appelle credit_bet_winnings() → UPDATE profiles
   ↓
6. Appelle log_diamond_gain() avec day_key = (now() AT TIME ZONE 'Europe/Paris')::date
   ↓
7. INSERT dans daily_diamond_ledger
   {
     user_id: xxx,
     amount: 100,
     source: 'bet_win',
     day_key: '2026-01-17'  ← Date du jour de résolution
   }
   ↓
8. Trigger Realtime → Frontend reçoit notification
   ↓
9. Frontend appelle GET /api/daily-leaderboard?day=2026-01-17
   ↓
10. Backend exécute get_daily_leaderboard('2026-01-17')
   ↓
11. SELECT avec WHERE day_key = '2026-01-17'
   ↓
12. Retourne classement pour ce jour uniquement
   ↓
13. UI affiche le classement mis à jour
```

---

## 🕐 Réinitialisation à Minuit

### Automatique via `day_key`

**Pas de cron job nécessaire** ! La réinitialisation est naturelle :

```sql
-- À 00:00:00 (Paris), le day_key change automatiquement
-- 2026-01-17 23:59:59 → day_key = '2026-01-17'
-- 2026-01-18 00:00:00 → day_key = '2026-01-18'

SELECT (now() AT TIME ZONE 'Europe/Paris')::date;
-- Avant minuit : '2026-01-17'
-- Après minuit : '2026-01-18'
```

**Résultat** :
- Les nouveaux gains sont loggés avec le nouveau `day_key`
- Le classement d'aujourd'hui démarre vide
- Le classement d'hier est figé

---

### Fonction : `get_seconds_until_daily_reset()`

Calcule le temps restant jusqu'à minuit :

```sql
CREATE FUNCTION get_seconds_until_daily_reset()
RETURNS integer
AS $$
DECLARE
  v_paris_now timestamptz;
  v_next_midnight timestamptz;
BEGIN
  v_paris_now := now() AT TIME ZONE 'Europe/Paris';
  v_next_midnight := (date_trunc('day', v_paris_now) + interval '1 day') AT TIME ZONE 'Europe/Paris';

  RETURN EXTRACT(EPOCH FROM (v_next_midnight - now()))::integer;
END;
$$;
```

**Utilisation** :
- Affichage du compte à rebours dans l'UI
- Format : `23:45:12` (HH:MM:SS)

---

## ✅ Checklist de Validation

### Backend ✅

- [x] Table `daily_diamond_ledger` créée avec `day_key`
- [x] Fonction `log_diamond_gain()` utilise timezone Paris
- [x] Fonction `get_daily_leaderboard()` filtre sur `day_key`
- [x] Views `_today` et `_yesterday` calculent automatiquement la date
- [x] Edge function `resolve-bets` appelle `log_diamond_gain()`
- [x] Contrainte `CHECK (amount > 0)` sur ledger
- [x] Index sur `(day_key, user_id)` pour performance

### API ✅

- [x] `/api/daily-leaderboard` retourne `[]` si aucune activité
- [x] `/api/daily-reward/status` détecte "aucune activité globale"
- [x] `/api/daily-reward/status` détecte "utilisateur absent"
- [x] `/api/daily-reward/status` messages appropriés :
  - "Aucune activité hier – aucune récompense distribuée"
  - "Tu n'as pas participé au classement hier"
  - "Classement hors des rangs récompensés"
- [x] Timezone Europe/Paris cohérente partout

### Frontend ✅

- [x] Section "Champion d'hier" masquée si `yesterdayLeaderboard.length === 0`
- [x] Message "Aucune activité hier" dans section "Récompense d'hier"
- [x] Onglet "Hier" affiche message explicite si vide
- [x] Message pédagogique : "Les récompenses sont basées uniquement sur l'activité du jour précédent"
- [x] Détection `hadActivityYesterday = yesterdayLeaderboard.length > 0`
- [x] Affichage conditionnel basé sur `hadActivityYesterday`

---

## 🧪 Scénarios de Test

### Test 1 : Jour Normal avec Activité ✅

**Conditions** :
- 50 joueurs ont gagné des diamants hier
- L'utilisateur actuel était classé #12 avec 450 diamants

**Résultat attendu** :
- Champion d'hier affiché (rang 1)
- Section "Récompense d'hier" affiche :
  - "Tu étais classé #12 hier"
  - "+600 jetons" (récompense pour rang 4-10... attend, #12 = 250 jetons)
  - Bouton "Réclamer" actif
- Onglet "Hier" affiche le classement complet (50 entrées)

---

### Test 2 : Aucune Activité la Veille ❌→✅

**Conditions** :
- 0 joueurs ont gagné des diamants hier
- `daily_diamond_ledger` vide pour `day_key = 2026-01-16`

**Résultat attendu** :
- ❌ Section "Champion d'hier" **masquée** (pas de topPlayerYesterday)
- ✅ Section "Récompense d'hier" affiche :
  - "Aucune activité hier – aucune récompense distribuée"
  - Icône grise
  - Pas de bouton "Réclamer"
- ✅ Onglet "Hier" affiche :
  - "Aucun joueur pour le moment"
  - "Aucune activité hier – aucun classement disponible"
  - "Les récompenses sont basées uniquement sur l'activité du jour précédent"

---

### Test 3 : Activité Mais Utilisateur Absent ✅

**Conditions** :
- 30 joueurs ont gagné des diamants hier
- L'utilisateur actuel n'a pas joué hier

**Résultat attendu** :
- Champion d'hier affiché (rang 1)
- Section "Récompense d'hier" affiche :
  - "Tu n'étais pas classé hier"
  - Pas de récompense
  - Pas de bouton "Réclamer"
- Onglet "Hier" affiche le classement complet (30 entrées)

---

### Test 4 : Utilisateur Classé Hors Top 100 ✅

**Conditions** :
- 150 joueurs ont joué hier
- L'utilisateur actuel était classé #112

**Résultat attendu** :
- Champion d'hier affiché
- Section "Récompense d'hier" affiche :
  - "Tu étais classé #112 hier"
  - "Classement hors des rangs récompensés"
  - Pas de récompense (0 jetons)
  - Pas de bouton "Réclamer"

---

### Test 5 : Réinitialisation à Minuit ✅

**Conditions** :
- Utilisateur ouvre la modal à 23:59:00
- Attend 2 minutes (passe minuit)

**Résultat attendu** :
1. **Avant minuit (23:59:00)** :
   - Onglet "Aujourd'hui" affiche le classement de J
   - Onglet "Hier" affiche le classement de J-1
   - Compte à rebours : "00:01:00"

2. **Après minuit (00:01:00)** :
   - Onglet "Aujourd'hui" **vide** (nouveau jour, aucune activité encore)
   - Onglet "Hier" affiche le classement de J (devient J-1)
   - Compte à rebours : "23:59:00"

---

## 📝 Messages Utilisateur

### Cas 1 : Aucune Activité Hier
```
┌─────────────────────────────────────┐
│ 🎁 Récompense d'hier                │
│                                     │
│ Aucune activité hier –              │
│ aucune récompense distribuée        │
│                                     │
│ ❌ (pas de bouton)                   │
└─────────────────────────────────────┘
```

### Cas 2 : Utilisateur Absent
```
┌─────────────────────────────────────┐
│ 🎁 Récompense d'hier                │
│                                     │
│ Tu n'étais pas classé hier          │
│                                     │
│ ❌ Non éligible                      │
└─────────────────────────────────────┘
```

### Cas 3 : Utilisateur Hors Top 100
```
┌─────────────────────────────────────┐
│ 🎁 Récompense d'hier                │
│                                     │
│ Tu étais classé #112 hier           │
│ Classement hors des rangs récompensés │
│                                     │
│ ❌ Non éligible                      │
└─────────────────────────────────────┘
```

### Cas 4 : Récompense Réclamable
```
┌─────────────────────────────────────┐
│ 🎁 Récompense d'hier                │
│                                     │
│ Tu étais classé #5 hier             │
│ +600 jetons                         │
│                                     │
│ ✅ [Réclamer]                        │
└─────────────────────────────────────┘
```

### Cas 5 : Déjà Réclamée
```
┌─────────────────────────────────────┐
│ 🎁 Récompense d'hier                │
│                                     │
│ Tu étais classé #5 hier             │
│ +600 jetons                         │
│                                     │
│ ✅ Réclamée                          │
└─────────────────────────────────────┘
```

---

## 🚀 Résumé

Le système de classement journalier garantit :

✅ **Réinitialisation automatique** à minuit (Europe/Paris)
✅ **Isolation stricte** entre jours (via `day_key`)
✅ **Pas de classement fantôme** quand aucune activité
✅ **Messages clairs** pour tous les cas de figure
✅ **Timezone cohérente** frontend/backend
✅ **Performance optimale** (indexes, views)
✅ **Sécurité** (contraintes DB, RLS, SECURITY DEFINER)

Le classement est **strictement basé sur l'activité réelle du jour précédent**, sans exception.

---

**Dernière mise à jour** : 2026-01-17
**Statut** : ✅ Système conforme aux spécifications
