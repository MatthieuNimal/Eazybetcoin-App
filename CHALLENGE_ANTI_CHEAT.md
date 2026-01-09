# Système Anti-Triche pour les Challenges

## Vue d'ensemble

Le système anti-triche empêche les joueurs de pronostiquer sur des matchs après leur début (kickoff). Cette protection est implémentée à plusieurs niveaux pour garantir une sécurité maximale.

## Règle Stricte

**Dès qu'un match commence** (`now >= match.commence_at`), un joueur qui **n'a pas encore pronostiqué** ne peut plus jamais :
- Créer une prédiction
- Modifier une prédiction existante
- Gagner des points sur ce match

## Implémentation Multi-Niveaux

### 1. Blocage Base de Données (Niveau le plus sûr)

**Fichier** : `supabase/migrations/add_challenge_prediction_kickoff_validation.sql`

Une fonction PostgreSQL et un trigger valident automatiquement chaque tentative de création/modification :

```sql
CREATE OR REPLACE FUNCTION validate_challenge_prediction_timing()
RETURNS TRIGGER AS $$
DECLARE
  match_kickoff TIMESTAMPTZ;
BEGIN
  SELECT m.match_date INTO match_kickoff
  FROM challenge_matches cm
  JOIN matches m ON m.id = cm.match_id
  WHERE cm.id = NEW.challenge_match_id;

  IF NOW() >= match_kickoff THEN
    RAISE EXCEPTION 'Pronostic fermé : match commencé';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

**Avantages** :
- Impossible à contourner, même avec des requêtes manuelles
- Protection au niveau le plus bas de l'architecture
- Fonctionne même si le code frontend est modifié

### 2. Validation Côté Client (Interface utilisateur)

**Fichier** : `app/challenges/[id]/page.tsx:292-342`

La fonction `handleValidateMatch` vérifie le kickoff avant d'envoyer la requête :

```typescript
const handleValidateMatch = async (matchId: string, homeScore: number, awayScore: number) => {
  // Check if match has started
  const challengeMatch = matches.find(m => m.id === matchId);
  if (challengeMatch) {
    const kickoff = new Date(challengeMatch.match.match_date);
    const now = new Date();
    if (now >= kickoff) {
      alert('Pronostic fermé : le match a déjà commencé');
      return;
    }
  }
  // ... rest of validation
};
```

**Avantages** :
- Feedback immédiat à l'utilisateur
- Évite des requêtes inutiles au serveur
- Meilleure expérience utilisateur

### 3. Interface Utilisateur Adaptative

**Fichier** : `components/challenge-match-card.tsx`

#### Badge "EXPIRÉ"

Les matchs non pronostiqués qui ont commencé affichent un badge rouge :

```typescript
// Match expired: started without prediction
if (!prediction?.is_validated && hasStarted) {
  return {
    label: 'EXPIRÉ',
    icon: X,
    color: 'text-red-400',
    bgColor: 'bg-gradient-to-r from-red-500/10 to-orange-500/10',
    borderColor: 'border-red-500/30',
    type: 'expired'
  };
}
```

#### Inputs Désactivés

Les champs de saisie du score sont désactivés et grisés :

```typescript
disabled={isValidated || isExpired}
className={`... ${
  isExpired
    ? 'border-red-500/30 cursor-not-allowed opacity-50'
    : '...'
}`}
```

#### Bouton Remplacé par Message

Le bouton de validation est remplacé par un message d'erreur explicite :

```typescript
{isExpired && (
  <div className="mt-5 p-4 bg-gradient-to-r from-red-500/10 to-orange-500/10 border border-red-500/30 rounded-xl">
    <div className="flex items-center justify-center gap-2">
      <X size={20} className="text-red-400" />
      <span className="text-red-400 font-bold text-sm">
        Match expiré : tu n'as pas pronostiqué avant le début
      </span>
    </div>
  </div>
)}
```

## Statuts des Matchs

| Statut | Condition | Badge | Inputs | Bouton |
|--------|-----------|-------|--------|--------|
| **En attente** | Pas de prédiction + Pas commencé | "En attente" (gris) | ✅ Actifs | ✅ "Valider le match" |
| **Validé** | Prédiction validée + Pas commencé | "Validé" (bleu) | ❌ Verrouillés | ❌ Masqué |
| **EXPIRÉ** | Pas de prédiction + Commencé | "EXPIRÉ" (rouge) | ❌ Désactivés | ❌ Message d'erreur |
| **En cours** | Prédiction validée + Commencé | "En cours" (orange) | ❌ Verrouillés | ❌ Masqué |
| **Gagné** | Prédiction correcte + Terminé | "+X pts" (vert) | ❌ Verrouillés | ❌ Badge points |
| **Perdu** | Prédiction incorrecte + Terminé | "Perdu" (rouge) | ❌ Verrouillés | ❌ Masqué |

## Flux de Sécurité

```
1. Utilisateur clique "Valider"
   ↓
2. Vérification client (kickoff)
   ├─ Match commencé → ❌ Alert + Stop
   └─ Match pas commencé → Continue
   ↓
3. Envoi requête à Supabase
   ↓
4. Trigger PostgreSQL vérifie kickoff
   ├─ Match commencé → ❌ Exception "Pronostic fermé"
   └─ Match pas commencé → ✅ Insertion/Update
   ↓
5. Mise à jour de l'interface
```

## Scénarios de Test

### Scénario 1 : Pronostic avant kickoff ✅
1. Match commence dans 2 heures
2. Utilisateur entre un score et valide
3. ✅ Prédiction enregistrée
4. Badge passe à "Validé" (bleu)
5. Inputs verrouillés

### Scénario 2 : Tentative après kickoff (UI) ❌
1. Match a commencé
2. Utilisateur essaie d'entrer un score
3. ❌ Inputs désactivés et grisés
4. Bouton remplacé par message "Match expiré"
5. Badge rouge "EXPIRÉ"

### Scénario 3 : Tentative après kickoff (API directe) ❌
1. Match a commencé
2. Tentative de requête directe à la DB
3. ❌ Trigger PostgreSQL bloque
4. Erreur : "Pronostic fermé : match commencé"

### Scénario 4 : Page rechargée après kickoff ✅
1. Match commence pendant que la page est ouverte
2. Utilisateur recharge la page
3. ✅ Matchs expirés affichés correctement
4. Badge "EXPIRÉ", inputs désactivés

## Isolation des Challenges

Cette fonctionnalité est strictement limitée aux Challenges :

**Affecté** :
- ✅ Table `challenge_predictions`
- ✅ Page `/challenges/[id]`
- ✅ Composant `ChallengeMatchCard`
- ✅ Trigger `validate_prediction_before_kickoff`

**Non affecté** :
- ❌ Paris normaux (bets/combo_bets)
- ❌ Jetons et diamants
- ❌ Airdrop
- ❌ Page d'accueil
- ❌ Autres fonctionnalités

## Avantages du Système

1. **Sécurité maximale** : Protection à plusieurs niveaux
2. **UX claire** : L'utilisateur comprend immédiatement pourquoi il ne peut pas pronostiquer
3. **Équité** : Tous les joueurs sont soumis aux mêmes règles
4. **Anti-triche robuste** : Impossible de contourner le système
5. **Performance** : Validation côté client évite des requêtes inutiles
6. **Maintenabilité** : Code bien organisé et documenté

## Messages d'Erreur

| Contexte | Message |
|----------|---------|
| **UI - Match commencé** | "Pronostic fermé : le match a déjà commencé" (Alert) |
| **DB - Trigger** | "Pronostic fermé : match commencé" (Exception PostgreSQL) |
| **Badge UI** | "EXPIRÉ" + "Match expiré : tu n'as pas pronostiqué avant le début" |

## Compatibilité

- ✅ Compatible avec tous les navigateurs modernes
- ✅ Fonctionne avec les fuseaux horaires (UTC dans la DB)
- ✅ Responsive mobile et desktop
- ✅ Compatible avec le système de points existant
- ✅ Compatible avec le leaderboard

## Notes Techniques

- Les dates sont comparées en utilisant `Date` JavaScript côté client
- Les dates sont comparées en utilisant `NOW()` PostgreSQL côté serveur
- Le trigger utilise `SECURITY DEFINER` pour garantir l'exécution avec les bons privilèges
- Les matchs expirés restent visibles pour que le joueur voie ce qu'il a manqué
- Aucune modification de schéma n'était nécessaire (pas de nouvelles colonnes)
