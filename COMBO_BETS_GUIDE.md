# 🎯 Guide Combo Bets - EazyBet

## ✅ Système Activé et Fonctionnel

Le système de **paris combinés (combo bets)** est **100% opérationnel** dans EazyBet.

---

## 📋 Règle Métier Automatique

### Détection automatique du type de pari

```
SI selections.length === 1  → 📌 PARI SIMPLE
SI selections.length >= 2   → 🎯 PARI COMBINÉ
```

**Aucun bouton manuel requis.** Le système bascule **automatiquement** entre simple et combo.

---

## 🎨 UI & Expérience Utilisateur

### 1. Version minimisée du Bet Slip

- **Pari simple** : Fond rouge/orange avec icône 📌
- **Combo bet** : Fond vert avec icône 🎯 + point pulsant
- Affiche clairement "PARI COMBINÉ" et le nombre de matchs

### 2. Version étendue du Bet Slip

**Quand combo activé :**
- Badge animé vert avec :
  - 🎯 PARI COMBINÉ
  - Cote totale (×X.XX)
  - Nombre de sélections
  - Message : "Toutes doivent être gagnantes"
  - Calcul détaillé : `cote1 × cote2 × cote3 = total`

### 3. Bouton de validation

- **Simple** : "📌 Placer le pari"
- **Combo** : "🎯 Placer le Combo (×X.XX)"

---

## 🧮 Calcul des Gains

### Formule

```javascript
coteTotale = cote1 × cote2 × cote3 × ...
gainPotentiel = mise × coteTotale
profit = gainPotentiel - mise
diamantsBonus = profit × 0.01 (si pari en jetons)
```

### Exemple

Mise : **100 jetons**
- Match 1 : PSG gagne @ 2.0
- Match 2 : Madrid gagne @ 1.5
- Match 3 : Bayern gagne @ 1.8

**Cote totale** : 2.0 × 1.5 × 1.8 = **5.4**
**Gain potentiel** : 100 × 5.4 = **540 jetons**
**Profit** : 540 - 100 = **440 jetons**
**Diamants** : 440 × 0.01 = **4 diamants**

---

## 🏆 Règle de Gain

Pour qu'un combo soit **gagnant** :

```
✅ TOUS les matchs doivent être gagnants
❌ Si UN SEUL match est perdu → TOUT le combo est perdu
```

---

## 🗄️ Architecture Base de Données

### Tables

#### `combo_bets`
```sql
- id (uuid)
- user_id (uuid)
- amount (integer)
- bet_currency ('tokens' | 'diamonds')
- total_odds (numeric)
- potential_win (integer)
- potential_diamonds (integer)
- is_win (boolean, nullable)
- tokens_won (integer)
- diamonds_won (integer)
- created_at (timestamptz)
```

#### `combo_bet_selections`
```sql
- id (uuid)
- combo_bet_id (uuid)
- match_id (uuid)
- choice ('A' | 'Draw' | 'B')
- odds (numeric)
- created_at (timestamptz)
```

### RLS Policies

✅ Users can only view/insert their own combo bets
✅ Users can only view their own combo bet selections
✅ Secure policies with auth.uid() checks

---

## 🔧 Code Implementation

### Frontend

**Fichier** : `components/bet-slip.tsx`

```typescript
// Détection automatique
const isCombo = selections.length > 1;

// Calcul des cotes
const comboTotalOdds = isCombo
  ? selections.reduce((acc, s) => acc * s.odds, 1)
  : 0;

// Placement du pari
if (isCombo) {
  await placeCombobet(comboSelections, betAmount, currency);
} else {
  await placeBet(matchId, betAmount, choice, currency);
}
```

### Backend

**Fichier** : `lib/api-client.ts`

```typescript
export async function placeCombobet(
  selections: Array<{ matchId, choice, odds }>,
  amount: number,
  currency: 'tokens' | 'diamonds'
) {
  // 1. Vérifications (min 2 sélections)
  // 2. Check limite quotidienne (combo = 1 pari)
  // 3. Déduction du solde
  // 4. Insertion dans combo_bets
  // 5. Insertion dans combo_bet_selections
  // 6. Rollback en cas d'erreur
}
```

### Résolution Automatique

**Fichier** : `lib/bet-resolution.ts`

```typescript
async function evaluateComboBet(comboBetId) {
  // 1. Récupérer toutes les sélections du combo
  // 2. Vérifier que tous les matchs sont terminés
  // 3. Vérifier si TOUTES les sélections sont gagnantes
  // 4. Si OUI → Créditer les gains + diamants
  // 5. Si NON → Marquer comme perdu
}
```

---

## 📊 Logs de Debugging

Le système intègre des **logs détaillés** dans la console :

```
[BetSlip] Type de pari: 🎯 COMBO BET
[BetSlip] Nombre de sélections: 3
[BetSlip] Cote totale: 5.40

[placeCombobet] ========================================
[placeCombobet] 🎯 DÉBUT PLACEMENT COMBO BET
[placeCombobet] Nombre de sélections: 3
[placeCombobet] Montant: 100 tokens
[placeCombobet] Cotes: [2.0, 1.5, 1.8]
[placeCombobet] 📊 Calculs:
[placeCombobet]   - Cote totale: 5.40
[placeCombobet]   - Gain potentiel: 540
[placeCombobet] ✓ Combo bet créé avec ID: xxx
[placeCombobet] ✅ COMBO BET PLACÉ AVEC SUCCÈS!
[placeCombobet] ========================================
```

---

## 🎯 Limite Quotidienne

- **Limite** : 5 paris par jour (réinitialisation à 00h00 Paris)
- **Règle** : 1 combo = 1 pari (même avec 10 matchs)
- **Trigger** : Vérification automatique sur `combo_bets` ET `bets`

---

## 🧪 Tests d'Acceptation

### Test 1 : Détection Simple → Combo
1. ✅ Cliquer sur 1 cote → Bet slip = simple
2. ✅ Ajouter une 2e cote → Bet slip devient combo automatiquement
3. ✅ Badge vert "🎯 PARI COMBINÉ" apparaît
4. ✅ Cote totale affichée (×X.XX)

### Test 2 : Calcul des Cotes
1. ✅ Match 1 @ 2.0
2. ✅ Match 2 @ 1.5
3. ✅ Cote totale = 2.0 × 1.5 = 3.0

### Test 3 : Retour Simple
1. ✅ Combo avec 2 matchs
2. ✅ Supprimer 1 match
3. ✅ Retour automatique en mode simple

### Test 4 : Placement du Pari
1. ✅ Sélectionner 2+ matchs
2. ✅ Entrer montant
3. ✅ Cliquer "🎯 Placer le Combo"
4. ✅ Logs montrent `placeCombobet()`
5. ✅ Insertion dans `combo_bets`
6. ✅ Insertion dans `combo_bet_selections`

### Test 5 : Résolution
1. ✅ Tous les matchs gagnants → Combo gagnant
2. ✅ 1 match perdu → Combo perdu
3. ✅ Gains crédités correctement

---

## 📱 Affichage des Combos

### Paris Actifs
- Composant : `ActiveComboBetCard`
- Badge "Pari combiné"
- Liste des matchs avec cotes
- Cote totale
- Gain potentiel

### Historique
- Composant : `FinishedComboBetCard`
- Badge vert (gagné) ou rouge (perdu)
- Détail de chaque match
- Gains/pertes finaux

---

## ⚠️ Points d'Attention

1. **Minimum 2 sélections** : Le système vérifie automatiquement
2. **Pas de sélections multiples sur le même match** : Géré par le store
3. **Résolution** : TOUS les matchs doivent être terminés
4. **Rollback** : En cas d'erreur, le solde est restauré

---

## 🚀 Statut

| Feature | Statut |
|---------|--------|
| Détection automatique | ✅ Activé |
| UI combo badge | ✅ Activé |
| Calcul des cotes | ✅ Activé |
| Placement combo | ✅ Activé |
| Résolution auto | ✅ Activé |
| Affichage historique | ✅ Activé |
| Support tokens | ✅ Activé |
| Support diamants | ✅ Activé |
| Limite quotidienne | ✅ Activé |
| Logs debugging | ✅ Activé |

---

## 📞 Support & Debug

Si un combo ne se place pas :

1. Ouvrir la console du navigateur (F12)
2. Chercher les logs `[BetSlip]` et `[placeCombobet]`
3. Vérifier les erreurs RLS dans Supabase
4. Vérifier la limite quotidienne (5 paris/jour)

---

**Le système combo bets est prêt pour la production !** 🎉
