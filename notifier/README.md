# Notifier : les notifications push de Course au crayon

Petit programme à héberger sur Vercel (gratuit), comme pour Quatro. Le jeu l'appelle après chaque action
(demande d'ami, invitation, coup joué, message) ; il relit l'action dans Firestore avec le jeton du joueur
(les règles Firestore décident de ce qu'il peut voir) et envoie un push web aux téléphones de l'autre joueur.

## Mise en place
1. Sur vercel.com : **Add New… > Project**, importer le dépôt `Course-au-crayon`.
2. **Root Directory** : `notifier`. Framework : *Other*.
3. **Environment Variables** : `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY` (générées avec `npx web-push generate-vapid-keys`).
4. Deploy. L'adresse `https://<projet>.vercel.app/api/notifier` doit afficher `{"key":"…"}`.
5. Mettre cette adresse dans `window.NOTIFIER_URL` (fichier `firebase-config.js` du site).
