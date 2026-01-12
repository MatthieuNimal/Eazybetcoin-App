# Configuration de la confirmation d'email pour le système de parrainage

## Changements effectués

Le système de parrainage a été mis à jour pour nécessiter une confirmation d'email avant d'attribuer les récompenses.

### Nouveau flux de parrainage :

1. **Inscription** : L'utilisateur s'inscrit avec un lien de parrainage
   - Le `referrer_id` est enregistré dans le profil
   - **AUCUNE récompense n'est attribuée à ce stade**

2. **Confirmation d'email** : L'utilisateur reçoit un email de confirmation
   - L'utilisateur clique sur le lien de confirmation dans l'email
   - Le système détecte automatiquement la confirmation

3. **Attribution des récompenses** : Après confirmation de l'email
   - Le système crée automatiquement l'entrée de parrainage
   - **10 💎 sont attribués au parrain**
   - **10 💎 sont attribués au filleul**
   - Les deux utilisateurs deviennent automatiquement amis

## Configuration requise dans Supabase

Pour activer la confirmation d'email, suivez ces étapes dans votre dashboard Supabase :

1. **Accédez à votre projet Supabase** : https://supabase.com/dashboard

2. **Allez dans Authentication > Email Templates**

3. **Activez "Confirm signup"** :
   - Activez l'option "Enable email confirmations"
   - Personnalisez le template d'email de confirmation si nécessaire

4. **Configurez l'URL de redirection** :
   - Allez dans Authentication > URL Configuration
   - Définissez l'URL de redirection : `https://eazybetcoin.netlify.app`

5. **Sauvegardez les modifications**

## Comportement du champ "Lien de parrainage"

- Le champ reste **toujours visible** sur la page d'inscription
- Lorsqu'un utilisateur arrive via un lien de parrainage (ex: `?ref=xxx`), le champ se **remplit automatiquement**
- L'utilisateur peut toujours **modifier ou coller un autre lien** manuellement
- **Aucun message de félicitation prématuré** ne s'affiche lors de l'arrivée sur la page

## Test du système

Pour tester le nouveau système :

1. Créez un compte utilisateur A
2. Copiez le lien de parrainage de A
3. Déconnectez-vous
4. Utilisez le lien de parrainage pour créer un compte utilisateur B
5. Vérifiez que le champ "Lien de parrainage" est pré-rempli
6. Complétez l'inscription de B
7. Vérifiez l'email de confirmation de B
8. Cliquez sur le lien de confirmation
9. Vérifiez que :
   - B reçoit 10 💎
   - A reçoit 10 💎
   - A et B sont maintenant amis

## Notes importantes

- Si la confirmation d'email est **désactivée** dans Supabase, le système fonctionnera quand même mais les récompenses ne seront **jamais attribuées**
- Assurez-vous d'activer la confirmation d'email **avant** de déployer en production
- Les utilisateurs existants ne sont **pas affectés** par ce changement
