# Configuration de la Confirmation d'Email

## IMPORTANT : Configuration Obligatoire

La confirmation d'email est maintenant **OBLIGATOIRE** pour tous les nouveaux utilisateurs. Vous devez configurer cela dans votre tableau de bord Supabase.

## Étapes de Configuration

### 1. Activer la Confirmation d'Email dans Supabase

1. **Accédez à votre Dashboard Supabase**
   - Allez sur https://app.supabase.com
   - Sélectionnez votre projet

2. **Configurez les paramètres d'authentification**
   - Allez dans `Authentication` → `Settings` → `Email Auth`
   - **Activez "Enable email confirmations"** ✅
   - Ceci est CRITIQUE : sans cette option, les utilisateurs pourront se connecter sans confirmer leur email

3. **Configurez le template d'email de confirmation**
   - Allez dans `Authentication` → `Email Templates`
   - Sélectionnez "Confirm signup"
   - Personnalisez le template si nécessaire
   - Assurez-vous que le lien `{{ .ConfirmationURL }}` est présent dans le template

### 2. Configuration du Fournisseur d'Email

#### Pour le Développement
- Supabase envoie automatiquement les emails via son service intégré
- Les emails peuvent prendre quelques minutes à arriver
- Vérifiez le dossier spam si vous ne recevez pas l'email

#### Pour la Production (RECOMMANDÉ)
Configurez un fournisseur SMTP personnalisé pour une meilleure délivrabilité :

1. Allez dans `Project Settings` → `Auth` → `SMTP Settings`
2. Choisissez un fournisseur :
   - **SendGrid** (recommandé, 100 emails/jour gratuits)
   - **AWS SES** (économique, haute délivrabilité)
   - **Mailgun** (facile à configurer)
   - **Resend** (moderne, bonne documentation)

3. Configurez les paramètres SMTP :
   ```
   Host: smtp.votrefournisseur.com
   Port: 587 (ou 465)
   Username: votre-username
   Password: votre-mot-de-passe
   Sender email: noreply@votredomaine.com
   Sender name: EazyBet
   ```

## Comment Ça Fonctionne

### Flux d'Inscription Complet

1. **L'utilisateur s'inscrit**
   - Entre son email, mot de passe, pseudo
   - Peut ajouter un lien de parrainage (optionnel)
   - Le système crée le compte mais l'utilisateur ne peut PAS encore se connecter

2. **Email de confirmation envoyé**
   - Supabase envoie automatiquement un email
   - L'email contient un lien de confirmation unique
   - Message affiché : "Un email de confirmation a été envoyé à votre adresse"

3. **L'utilisateur confirme son email**
   - Clique sur le lien dans l'email
   - Supabase confirme l'email automatiquement
   - L'utilisateur est redirigé vers `/auth`

4. **Première connexion**
   - L'utilisateur peut maintenant se connecter avec son email et mot de passe
   - Le système vérifie que l'email est confirmé
   - Si un parrainage existe :
     - Les 2 utilisateurs reçoivent 10💎 chacun
     - Une amitié est créée automatiquement
     - Message affiché : "Toi et ton parrain avez reçu 10💎 chacun !"

### Système de Parrainage

Le système de parrainage fonctionne parfaitement avec la confirmation d'email :

1. **Pendant l'inscription** :
   - Le `referrer_id` est stocké dans les métadonnées de l'utilisateur
   - Il est ensuite copié dans la table `profiles` lors de la création du profil

2. **Après confirmation et première connexion** :
   - La fonction `process_referral_rewards_on_login` est appelée
   - Vérifie que l'email est confirmé
   - Vérifie qu'un `referrer_id` existe
   - Vérifie que les récompenses n'ont pas déjà été distribuées
   - Distribue 10💎 au parrain et 10💎 au filleul
   - Crée une amitié entre les deux utilisateurs
   - Marque les récompenses comme distribuées (`referral_reward_claimed = true`)

3. **Sécurité** :
   - Les récompenses ne sont distribuées qu'UNE SEULE FOIS
   - Impossible de tricher en se connectant plusieurs fois
   - Le système utilise des verrous de transaction pour éviter les doublons

## Vérification de la Configuration

### Tester que tout fonctionne :

1. Créez un compte de test
2. Vérifiez que vous recevez l'email de confirmation
3. Cliquez sur le lien dans l'email
4. Essayez de vous connecter
5. Vérifiez que le parrainage fonctionne si applicable

### Vérifier dans la base de données :

```sql
-- Vérifier qu'un utilisateur a confirmé son email
SELECT id, email, email_confirmed_at, created_at
FROM auth.users
WHERE email = 'test@example.com';

-- Vérifier le profil et le referrer_id
SELECT id, username, referrer_id, referral_reward_claimed, diamonds
FROM profiles
WHERE username = 'testuser';

-- Vérifier les amitiés créées par parrainage
SELECT u1.username as user1, u2.username as user2, f.status, f.created_at
FROM friendships f
JOIN profiles u1 ON f.user_id = u1.id
JOIN profiles u2 ON f.friend_id = u2.id
WHERE f.status = 'accepted'
ORDER BY f.created_at DESC;
```

## Pour les Tests de Développement

Si vous avez besoin de confirmer manuellement un email pour les tests :

```sql
-- UNIQUEMENT POUR LE DÉVELOPPEMENT
-- Ne jamais utiliser en production
UPDATE auth.users
SET email_confirmed_at = NOW()
WHERE email = 'test@example.com';
```

## Dépannage

### L'email de confirmation n'arrive pas
- Vérifiez le dossier spam
- Vérifiez que l'email est valide
- Attendez quelques minutes (les emails Supabase peuvent être lents)
- Configurez un fournisseur SMTP personnalisé

### L'utilisateur ne peut pas se connecter après confirmation
- Vérifiez que `email_confirmed_at` n'est pas NULL dans `auth.users`
- Vérifiez que le profil existe dans la table `profiles`
- Vérifiez les logs d'erreur dans le tableau de bord Supabase

### Les récompenses de parrainage ne sont pas distribuées
- Vérifiez que `referrer_id` existe dans la table `profiles`
- Vérifiez que `referral_reward_claimed` est `false`
- Vérifiez que le parrain existe et est valide
- Vérifiez les logs de la fonction `process_referral_rewards_on_login`

## Sécurité

La confirmation d'email est une mesure de sécurité CRITIQUE :

- ✅ Vérifie que l'utilisateur possède l'adresse email
- ✅ Empêche les inscriptions spam et les faux comptes
- ✅ Garantit que l'utilisateur peut recevoir des emails importants
- ✅ Requis pour les réinitialisations de mot de passe sécurisées
- ✅ Conforme aux meilleures pratiques de sécurité

**Ne désactivez JAMAIS la confirmation d'email en production !**

## Support

Pour toute question ou problème :
1. Vérifiez d'abord cette documentation
2. Consultez les logs dans le dashboard Supabase
3. Vérifiez la configuration dans `Authentication` → `Settings`
4. Testez avec un email de test valide
