# Tests de sécurité (patch 9)

Tests d'intrusion : on joue le pirate qui veut entrer dans l'appli et voler des données. Toujours sur l'émulateur ou le faux Firebase, **jamais sur les vraies données**. Lancés à chaque construction par le workflow (`.github/workflows/build.yml`), dans un job à part sans secret ni droit d'écriture : si un test échoue, rien n'est construit ni publié.

- `regles.mjs` : règles Firestore (`firestore.rules`) sur l'émulateur Firebase. Lire, modifier ou supprimer les données d'un autre compte, se nommer administrateur, s'ajouter à la liste d'accès, accès sans connexion ou sans email vérifié, se faire passer pour un autre, inonder ou falsifier les demandes d'accès, chemins inconnus ; patch 13 : foyer partagé, idées et votes, suivi, administrateurs ; patch 15 : problèmes signalés, suppression de son compte. Aussi lancé à chaque envoi sur une branche `patch-*` (`.github/workflows/securite.yml`, sans rien compiler).
  ```bash
  npm ci --prefix tests/securite/emulateur --ignore-scripts
  tests/securite/emulateur/node_modules/.bin/firebase emulators:exec --only firestore --project demo-pflow "node tests/securite/regles.mjs"
  ```
  (Java 21 ou plus ; `firebase.json` à la racine sert seulement à l'émulateur. firebase-tools est figé par `emulateur/package-lock.json` : pour le monter, choisir une version sortie depuis au moins 7 jours, puis `npm install --package-lock-only --ignore-scripts --before=<date>` dans `emulateur/`.)
- `natif.mjs` (patch 10) : partie Android, code source seulement. Dix-huit adresses de mise à jour piégées (autre dépôt, `..`, http, faux domaine…), retour à une ancienne version, veille du téléphone comptée par le verrou, manifeste et configuration (`node tests/securite/natif.mjs`).
- `apk.mjs` (patch 10) : l'APK construite, ouverte comme le ferait un pirate : débogage, trafic en clair, composants ouverts, permissions, secrets et fichiers de développement, même clé de signature (`node tests/securite/apk.mjs P-Flow.apk`, sans outil Android). Lancé par le workflow juste après la construction.
- `audit.mjs` : failles hautes ou critiques des bibliothèques livrées (`npm audit`), avec la liste justifiée de celles absentes de l'appli.
- Scénario `Patch9` de `tests/run.mjs` : code piégé dans tous les libellés et les demandes d'accès, tous les écrans parcourus : rien ne doit s'exécuter (`ONLY=Patch9 node tests/run.mjs --rapide`).

Quand une faille est trouvée : la corriger, puis ajouter ici la tentative qui l'a révélée, pour qu'elle ne revienne jamais.
