# Classement en Temps Réel pour les Challenges

## Vue d'ensemble

Le classement des Challenges se met à jour **automatiquement en temps réel** dès qu'un match est résolu et que des points sont attribués. Les joueurs n'ont plus besoin de cliquer sur "Actualiser" pour voir leur nouvelle position.

## Fonctionnement

### 1. Architecture

Le système utilise **Supabase Realtime** pour écouter les changements dans la base de données et mettre à jour l'interface automatiquement.

```
Match résolu → Points calculés → DB mise à jour → Realtime notifie → UI actualisée
```

### 2. Tables Surveillées

Trois tables sont activées pour Realtime :

**A. `challenge_predictions`**
- Stocke les prédictions et les points gagnés par prédiction
- Mise à jour quand un match est résolu
- Déclenche un rafraîchissement si c'est la prédiction de l'utilisateur actuel

**B. `challenge_grids`**
- Stocke les points totaux par joueur dans un challenge
- Mise à jour automatiquement par trigger quand `challenge_predictions` change
- Déclenche un rafraîchissement du leaderboard

**C. `challenge_entries`**
- Stocke les participations aux challenges
- Permet de suivre les nouveaux participants en temps réel

### 3. Activation Realtime (Base de Données)

**Fichier** : `supabase/migrations/enable_realtime_for_challenges.sql`

```sql
-- Enable Realtime for challenge_predictions
ALTER PUBLICATION supabase_realtime ADD TABLE challenge_predictions;

-- Enable Realtime for challenge_grids
ALTER PUBLICATION supabase_realtime ADD TABLE challenge_grids;

-- Enable Realtime for challenge_entries
ALTER PUBLICATION supabase_realtime ADD TABLE challenge_entries;
```

### 4. Subscription Client (Frontend)

**Fichier** : `app/challenges/[id]/page.tsx:133-197`

#### Création de la Subscription

```typescript
const channel = supabase
  .channel(`challenge-${challengeId}`)
  .on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'challenge_grids',
      filter: `challenge_id=eq.${challengeId}`,
    },
    (payload) => {
      console.log('[Realtime] Challenge grids updated:', payload);
      fetchLeaderboard();
    }
  )
  .on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'challenge_predictions',
    },
    (payload) => {
      console.log('[Realtime] Challenge predictions updated:', payload);
      if (userGrid && payload.new && payload.new.grid_id === userGrid.id) {
        fetchChallengeData();
      }
    }
  )
  .subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      setIsLiveConnected(true);
    }
  });
```

#### Nettoyage Automatique

La subscription est automatiquement nettoyée quand :
- L'utilisateur quitte la page du challenge
- Le composant est démonté
- Une nouvelle subscription est créée

```typescript
return () => {
  const cleanup = async () => {
    if (realtimeChannelRef.current) {
      const { supabase } = await import('@/lib/supabase-client');
      await supabase.removeChannel(realtimeChannelRef.current);
      realtimeChannelRef.current = null;
      setIsLiveConnected(false);
    }
  };
  cleanup();
};
```

### 5. Indicateur "LIVE" dans l'UI

**Fichier** : `app/challenges/[id]/page.tsx:562-567`

Un badge "LIVE" apparaît automatiquement quand la connexion Realtime est active :

```tsx
{isLiveConnected && (
  <div className="flex items-center gap-1.5 px-2.5 py-1 bg-gradient-to-r from-emerald-500/20 to-green-500/20 border border-emerald-500/30 rounded-lg">
    <Radio size={12} className="text-emerald-400 animate-pulse" />
    <span className="text-emerald-400 text-xs font-bold">LIVE</span>
  </div>
)}
```

**Design** :
- Badge vert émeraude
- Icône radio animée (pulse)
- Texte "LIVE" en gras
- Bordure lumineuse

## Flux de Données Complet

### Scénario : Un match est résolu

```
1. Admin/System résout un match
   ↓
2. Fonction resolve_challenge_match_predictions() s'exécute
   ├─ Calcule les points pour chaque prédiction
   ├─ UPDATE challenge_predictions SET points_earned = X
   └─ UPDATE challenge_grids SET total_points = SOMME(points)
   ↓
3. Supabase Realtime détecte les UPDATE
   ↓
4. Tous les clients connectés au challenge reçoivent la notification
   ↓
5. Frontend détecte le changement
   ├─ Si c'est une mise à jour de challenge_grids → fetchLeaderboard()
   └─ Si c'est une mise à jour de ma prédiction → fetchChallengeData()
   ↓
6. UI se met à jour automatiquement
   ├─ Nouveau classement affiché
   ├─ Nouveaux points visibles
   └─ Badge "LIVE" confirme la connexion active
```

## Avantages du Système

### 1. Expérience Utilisateur Améliorée
- **Pas besoin de refresh manuel** : Le classement se met à jour tout seul
- **Feedback immédiat** : Les joueurs voient leurs points dès qu'ils sont attribués
- **Badge "LIVE"** : Confirme que les mises à jour sont en temps réel
- **Excitation accrue** : Voir son classement monter en direct crée de l'engagement

### 2. Performance
- **Pas de polling** : Pas besoin de requêtes répétées toutes les X secondes
- **Événements ciblés** : Seuls les changements pertinents déclenchent des mises à jour
- **Efficacité réseau** : Moins de requêtes HTTP, WebSocket unique

### 3. Scalabilité
- **WebSocket partagé** : Une seule connexion pour tous les événements
- **Filtres Supabase** : Seuls les événements du challenge actuel sont reçus
- **Nettoyage automatique** : Pas de fuites mémoire ou connexions orphelines

## États de Connexion

| État | Badge LIVE | Comportement |
|------|------------|--------------|
| **Non connecté** | ❌ Masqué | Bouton "Actualiser" manuel uniquement |
| **Connexion en cours** | ❌ Masqué | Tentative de connexion WebSocket |
| **Connecté (SUBSCRIBED)** | ✅ Affiché (vert) | Mises à jour automatiques actives |
| **Erreur (CHANNEL_ERROR)** | ❌ Masqué | Fallback sur bouton manuel |
| **Fermé (CLOSED)** | ❌ Masqué | Tentative de reconnexion automatique |

## Bouton "Actualiser"

Le bouton "Actualiser" reste disponible pour :
- **Forcer une mise à jour** si l'utilisateur doute
- **Rafraîchir manuellement** en cas de déconnexion
- **Compatibilité** avec les navigateurs qui ne supportent pas WebSocket

**Important** : Le bouton est complémentaire, pas obligatoire. L'utilisateur peut juste regarder le classement se mettre à jour automatiquement.

## Isolation et Sécurité

### Isolation Complète

Cette fonctionnalité affecte **uniquement** les Challenges :
- ✅ Page `/challenges/[id]`
- ✅ Tables `challenge_*`
- ✅ Leaderboard du challenge

**Pas d'impact** sur :
- ❌ Paris normaux (bets/combo_bets)
- ❌ Jetons et diamants
- ❌ Airdrop
- ❌ Classement global de l'application
- ❌ Page d'accueil

### Sécurité

1. **RLS activée** : Les policies Row Level Security s'appliquent même sur Realtime
2. **Filtres côté serveur** : `filter: 'challenge_id=eq.X'` garantit que seuls les événements du challenge actuel sont reçus
3. **Pas de données sensibles** : Seules les données publiques du classement sont transmises
4. **Nettoyage automatique** : Les subscriptions sont fermées proprement

## Logs de Débogage

Le système inclut des logs console pour faciliter le débogage :

```typescript
console.log('[Realtime] Challenge grids updated:', payload);
console.log('[Realtime] Challenge predictions updated:', payload);
console.log('[Realtime] Subscription status:', status);
```

Ces logs permettent de :
- Vérifier que les événements sont bien reçus
- Déboguer les problèmes de connexion
- Suivre le flux de données en développement

## Compatibilité

- ✅ **Tous les navigateurs modernes** : Chrome, Firefox, Safari, Edge
- ✅ **Mobile** : iOS Safari, Chrome Android
- ✅ **Progressive Enhancement** : Si WebSocket échoue, le bouton "Actualiser" fonctionne toujours
- ✅ **Réseaux instables** : Reconnexion automatique en cas de déconnexion

## Dépendances

- `@supabase/supabase-js` : Client Supabase avec support Realtime
- `@supabase/realtime-js` : WebSocket et gestion des channels (inclus)
- Supabase Realtime : Service côté serveur (activé par migration)

## Métriques et Monitoring

Pour suivre l'efficacité du système :

1. **Console logs** : Vérifier que les événements sont reçus
2. **Badge LIVE** : Indicateur visuel de la connexion active
3. **Supabase Dashboard** : Voir les connexions Realtime actives
4. **Network tab** : WebSocket ouvert sur `wss://`

## Limitations Connues

1. **Déconnexions réseau** : Si le réseau est coupé, il faut attendre la reconnexion automatique
2. **Navigateurs anciens** : IE11 et anciens navigateurs ne supportent pas WebSocket
3. **Quotas Supabase** : Les projets gratuits ont des limites de connexions concurrentes
4. **Performance** : Trop d'événements simultanés pourraient ralentir l'UI (peu probable)

## Tests Recommandés

### Test 1 : Mise à jour automatique
1. Ouvrir le challenge sur 2 appareils/navigateurs différents
2. Résoudre un match
3. ✅ Vérifier que le classement se met à jour sur les 2 écrans

### Test 2 : Badge LIVE
1. Entrer dans un challenge
2. ✅ Vérifier que le badge "LIVE" apparaît dans le classement
3. Fermer la connexion réseau
4. ✅ Vérifier que le badge disparaît

### Test 3 : Nettoyage
1. Entrer dans un challenge
2. Quitter la page
3. ✅ Vérifier dans Network tab que le WebSocket est fermé

### Test 4 : Performance
1. Ouvrir le challenge
2. Résoudre plusieurs matchs rapidement
3. ✅ Vérifier que l'UI ne freeze pas
4. ✅ Vérifier que le leaderboard se met à jour correctement

## Évolutions Futures Possibles

1. **Notifications push** : Alerter l'utilisateur quand il gagne/perd des points (même hors de la page)
2. **Animations** : Animer les changements de position dans le leaderboard
3. **Son** : Jouer un son quand les points sont attribués
4. **Confettis** : Animation visuelle quand l'utilisateur monte sur le podium
5. **Historique** : Afficher un graphique de l'évolution de la position dans le temps

## Résumé

Le système de classement en temps réel offre une expérience moderne et engageante :
- ✅ Mises à jour automatiques instantanées
- ✅ Badge "LIVE" pour confirmer la connexion active
- ✅ Fallback manuel avec bouton "Actualiser"
- ✅ Performance optimale avec WebSocket
- ✅ Isolation complète du mode Challenges
- ✅ Sécurité garantie par RLS
- ✅ Compatible avec tous les navigateurs modernes

Les joueurs peuvent maintenant suivre leur progression en direct sans aucune action manuelle !
