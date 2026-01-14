# Configuration des URLs Supabase

## URL de l'application

L'URL officielle de production de l'application est :
```
https://eazybetcoin.netlify.app
```

## Configuration Supabase requise

Pour que les emails de confirmation et de réinitialisation de mot de passe fonctionnent correctement, vous devez configurer les URLs de redirection dans Supabase.

### Étapes de configuration

1. **Accédez au Dashboard Supabase**
   - Allez sur https://supabase.com/dashboard
   - Sélectionnez votre projet : `eoadmnhdvbrxatdgcsft`

2. **Configuration de l'URL du site**
   - Dans le menu latéral, allez dans `Authentication` > `URL Configuration`
   - Configurez les paramètres suivants :

   **Site URL :**
   ```
   https://eazybetcoin.netlify.app
   ```

   **Redirect URLs (ajoutez ces URLs) :**
   ```
   https://eazybetcoin.netlify.app/auth
   https://eazybetcoin.netlify.app/auth/reset-password
   https://eazybetcoin.netlify.app/**
   ```

3. **Sauvegardez les changements**

## Vérification

Une fois configuré, les fonctionnalités suivantes utiliseront automatiquement la bonne URL :

- ✅ Liens de parrainage : `https://eazybetcoin.netlify.app/auth?ref=USER_ID`
- ✅ Confirmation d'email : Redirige vers `https://eazybetcoin.netlify.app/auth`
- ✅ Réinitialisation de mot de passe : Redirige vers `https://eazybetcoin.netlify.app/auth/reset-password`

## Variables d'environnement

La variable d'environnement suivante est configurée dans `.env` :

```env
NEXT_PUBLIC_APP_URL=https://eazybetcoin.netlify.app
```

Cette variable est utilisée dans le code pour générer tous les liens de redirection.

## Important

- Ne modifiez pas la logique du système de parrainage
- Ne modifiez pas les règles de récompense
- Seules les URLs de base ont été mises à jour

## Variables d'environnement Netlify

Assurez-vous que la variable d'environnement est également configurée dans Netlify :

1. Allez dans votre dashboard Netlify
2. Sélectionnez le site `eazybetcoin`
3. Allez dans `Site settings` > `Environment variables`
4. Ajoutez la variable :
   - **Key:** `NEXT_PUBLIC_APP_URL`
   - **Value:** `https://eazybetcoin.netlify.app`

## Test

Pour tester que tout fonctionne :

1. Créez un nouveau compte
2. Vérifiez que l'email de confirmation contient le bon lien
3. Créez un lien de parrainage depuis la page profil
4. Vérifiez que le lien généré utilise `https://eazybetcoin.netlify.app`
