# Guide de Configuration Stripe - EazyBet Premium

## Corrections Appliquées

### 1. Correction du Crash Stripe
Le crash "Ajouter produit Stripe" dans le wizard Bolt a été contourné avec une solution robuste et professionnelle.

### 2. Correction du Mode de Paiement
Le Pass Premium est maintenant configuré en mode "subscription" (abonnement mensuel) au lieu de "payment" (paiement unique). Cela corrige l'erreur : "You specified `payment` mode but passed a recurring price".

## Ce qui a été corrigé

### 1. Politiques RLS sur system_config
- Ajout de politiques manquantes pour permettre la lecture de la configuration Stripe
- Les utilisateurs authentifiés peuvent lire le Price ID
- Seuls les admins peuvent modifier la configuration

### 2. Authentification corrigée
- Le composant `PremiumCheckoutButton` utilise maintenant le token utilisateur correct
- Le bouton "Acheter Premium" fonctionne correctement

### 3. Logs détaillés ajoutés
Les deux Edge Functions ont maintenant des logs complets :
- Vérification de la clé Stripe au démarrage
- Logs de chaque étape du processus
- Messages d'erreur explicites avec type et code

### 4. Edge Functions déployées
- `stripe-checkout` : Création de sessions de paiement
- `stripe-webhook` : Réception des événements Stripe et activation du statut premium

## Configuration Stripe (Simple et Robuste)

### Étape 1 : Créer un produit Stripe

1. Connectez-vous à votre [Dashboard Stripe](https://dashboard.stripe.com)
2. Allez dans "Produits" → "Ajouter un produit"
3. Créez un produit "Pass Premium EazyBet"
4. Prix : 14,99€ **mensuel** (abonnement récurrent)
5. Une fois créé, copiez le **Price ID** (commence par `price_`)

**Important** : Le Price ID doit être configuré en mode "récurrent" (subscription) avec une facturation mensuelle.

### Étape 2 : Configurer le Price ID dans l'admin

1. Allez sur `/admin` de votre application
2. Cliquez sur l'onglet "Stripe"
3. Collez le Price ID dans le champ
4. Cliquez sur "Sauvegarder la configuration"

### Étape 3 : Configurer le Webhook Stripe

1. Dans votre Dashboard Stripe, allez dans "Développeurs" → "Webhooks"
2. Cliquez sur "Ajouter un endpoint"
3. URL du webhook : `https://eoadmnhdvbrxatdgcsft.supabase.co/functions/v1/stripe-webhook`
4. Sélectionnez ces événements :
   - `checkout.session.completed`
   - `payment_intent.succeeded` (optionnel)
5. Cliquez sur "Ajouter un endpoint"
6. Copiez le **Webhook Secret** (commence par `whsec_`)
7. Configurez-le dans Supabase :
   - Allez dans votre projet Supabase
   - Settings → Edge Functions → Secrets
   - Ajoutez `STRIPE_WEBHOOK_SECRET` avec la valeur copiée

## Flow Complet du Paiement

### 1. L'utilisateur clique sur "Acheter le Pass Premium"
- Page : `/profil`
- Le système récupère le Price ID depuis `system_config`
- Appelle `stripe-checkout` avec le token utilisateur

### 2. Création de la session Stripe
- L'Edge Function `stripe-checkout` :
  - Authentifie l'utilisateur
  - Crée ou récupère le customer Stripe
  - Crée une session de checkout
  - Redirige vers Stripe

### 3. Paiement sur Stripe
- L'utilisateur paie avec sa carte
- Stripe traite le paiement

### 4. Webhook reçu
- Stripe envoie un événement `checkout.session.completed`
- L'Edge Function `stripe-webhook` :
  - Vérifie la signature
  - Synchronise l'abonnement dans `stripe_subscriptions`
  - Active le statut premium : `profiles.is_premium = true` (si statut = 'active' ou 'trialing')
  - Les statuts 'canceled', 'incomplete' ou 'past_due' désactivent le premium

### 5. Retour sur l'application
- L'utilisateur est redirigé vers `/profil?payment=success`
- Le statut premium est actif
- Les fonctionnalités premium sont débloquées

## Diagnostiquer les Problèmes

### Voir les logs des Edge Functions

1. Allez dans votre projet Supabase
2. Edge Functions → Logs
3. Sélectionnez `stripe-checkout` ou `stripe-webhook`

### Logs disponibles

#### stripe-checkout
- `[stripe-checkout] Initializing...` : Au démarrage
- `[stripe-checkout] Stripe key prefix:` : Vérifie que la clé est configurée
- `[stripe-checkout] User authenticated:` : Utilisateur identifié
- `[stripe-checkout] SUCCESS: Session created:` : Session créée
- `[stripe-checkout] Stripe API error:` : Erreur de l'API Stripe

#### stripe-webhook
- `[stripe-webhook] Event verified:` : Événement Stripe reçu
- `[stripe-webhook] Processing one-time payment` : Traitement du paiement
- `[stripe-webhook] SUCCESS: User X is now premium!` : Statut premium activé

## Tester le Système

### Mode Test Stripe

1. Utilisez une clé de test Stripe (`sk_test_...`)
2. Carte de test : `4242 4242 4242 4242`
3. Date : n'importe quelle date future
4. CVC : n'importe quel code à 3 chiffres

### Vérifier le statut premium

```sql
-- Dans Supabase SQL Editor
SELECT id, email, is_premium
FROM profiles
WHERE email = 'votre-email@example.com';
```

## Structure de la Base de Données

### Tables utilisées

- `system_config` : Configuration du Price ID
- `profiles` : Statut premium des utilisateurs
- `stripe_customers` : Mapping user_id ↔ customer_id
- `stripe_orders` : Historique des paiements uniques
- `stripe_subscriptions` : Abonnements (si utilisés)

## Sécurité

### RLS activé sur toutes les tables Stripe
- Les utilisateurs ne peuvent voir que leurs propres données
- Les admins peuvent configurer le Price ID
- Les Edge Functions utilisent le service role pour écrire

### Secrets configurés automatiquement
- `STRIPE_SECRET_KEY` : Clé API Stripe
- `STRIPE_WEBHOOK_SECRET` : Secret du webhook

## Gestion des Abonnements

### Statuts d'abonnement Stripe

- **active** : Abonnement actif → Premium activé
- **trialing** : Période d'essai → Premium activé
- **canceled** : Abonnement annulé → Premium désactivé
- **incomplete** : Paiement incomplet → Premium désactivé
- **past_due** : Paiement en retard → Premium désactivé

### Événements webhook importants

En plus de `checkout.session.completed`, vous devriez aussi configurer ces événements :
- `customer.subscription.updated` : Mise à jour du statut d'abonnement
- `customer.subscription.deleted` : Annulation d'abonnement
- `invoice.payment_succeeded` : Renouvellement réussi
- `invoice.payment_failed` : Échec de paiement

Ces événements permettent de maintenir le statut premium à jour automatiquement.

## Avantages de cette Solution

1. **Pas de dépendance au wizard Bolt** : Configuration manuelle simple
2. **Mode abonnement** : Paiements récurrents automatiques
3. **Logs détaillés** : Debug facile des problèmes
4. **Sécurisé** : RLS + validation des webhooks
5. **Robuste** : Gestion d'erreurs complète
6. **Production-ready** : Utilisable en production immédiatement

## Support

Si vous rencontrez des problèmes :

1. Vérifiez les logs des Edge Functions
2. Vérifiez que le Price ID est correct (commence par `price_`)
3. Vérifiez que le webhook Stripe est configuré
4. Testez avec une carte de test Stripe

Les logs vous diront exactement où se situe le problème.
