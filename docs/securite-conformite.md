# P-Flow : sécurité et conformité

Règles à suivre : section « Règle n°2 » de `CLAUDE.md`. Ce fichier donne les références, l'état des lieux, le registre des données et ce qu'il reste à faire. Créé le 13/11/2026 à la demande du propriétaire ; à tenir à jour à chaque patch.

## Référentiels (vérifier la version à jour avant de s'en servir)
- CNIL, guide RGPD de l'équipe de développement : https://www.cnil.fr/fr/developper-en-conformite-avec-le-rgpd
- CNIL, recommandation « applications mobiles » (24/09/2024, mise à jour le 08/04/2025) : https://www.cnil.fr/fr/recommandations-applications-mobiles
- Firebase, checklist de sécurité : https://firebase.google.com/support/guides/security-checklist?hl=fr
- OWASP Mobile Top 10 (2024) : https://owasp.org/www-project-mobile-top-10/ et MASVS (exigences vérifiables) : https://mas.owasp.org/MASVS/
- Google Play, permission `REQUEST_INSTALL_PACKAGES` : https://support.google.com/googleplay/android-developer/answer/12085295 ; règles « Abus d'appareil et de réseau » : https://support.google.com/googleplay/android-developer/answer/9888379

## RGPD : où on en est
- Tant que l'appli sert au propriétaire et à sa famille, on est proche du cadre personnel et domestique (RGPD, art. 2.2.c). Dès qu'elle s'ouvre à d'autres personnes, le RGPD s'applique entièrement : le propriétaire devient responsable du traitement, Google (Firebase) son sous-traitant.
- On applique dès maintenant la protection des données dès la conception (règle n°2), pour ne pas tout reprendre au lancement public.

## État des lieux (13/11/2026, relevé rapide, pas un audit)
En place :
- Règles Firestore : accès réservé aux emails de `allowlist` avec email vérifié ; chacun ne lit et n'écrit que `users/{son uid}` ; `demandes` contrôlées (champs, types, tailles, date du serveur) ; `admins` en lecture seule ; tout autre chemin refusé (comportement par défaut de Firestore).
- Configuration Firebase publique, sans secret (normal : Firebase s'en sert pour identifier le projet, pas pour protéger les données).
- Aucune pub ni outil de suivi tiers (pas de Firebase Analytics, Crashlytics, Sentry…) : à garder ainsi. Depuis le patch 13, un suivi maison minimal (`stats`, voir le registre), demandé par le propriétaire le 17/12/2026.
- Patch 13 (23/12/2026) : foyer partagé (`partages`), idées et votes (`suggestions`, `idees`), suivi (`stats`), administrateurs (`administrateurs`). Règles écrites avant le code, refus par défaut ; tentatives d'intrusion dans `tests/securite/regles.mjs` (s'inviter soi-même, accepter pour un autre, voter deux fois, inonder, lire les idées ou le suivi des autres, se nommer administrateur…). L'invité a les mêmes droits que le propriétaire sur les données du foyer, sauf supprimer les réglages ; le retrait coupe l'accès aussitôt. `admins` reste impossible à écrire depuis l'appli.
- Suivi et CNIL (vérifié le 23/12/2026) : la mesure d'audience peut se passer du consentement si les personnes sont informées, peuvent s'y opposer, et si elle ne sert qu'à ça, sans recoupement (fiche 16 du guide de l'équipe de développement et page « Cookies : solutions pour les outils de mesure d'audience »). D'où : annoncé dans les nouveautés, coupure dans Réglages → À propos (la ligne de l'appareil est effacée), aucun recoupement, totaux seulement à l'écran.
- Connexion : Google ou email + mot de passe (Firebase Auth).
- Google Drive avec l'accès minimal `drive.file` (l'appli ne voit que ses propres fichiers).
- Mises à jour (patch 10) : l'appli prévient et ouvre la page de téléchargement (adresse fixe dans le module natif) dans le navigateur ; elle ne télécharge et n'installe plus rien. Android refuse de toute façon une APK signée avec une autre clé.
- Export tableur protégé contre les formules (patch 7). Fonction `esc()` pour le texte inséré dans la page.
- Permissions Android : `INTERNET`, `USE_BIOMETRIC` ; depuis le patch 17, celles du module `@capacitor/local-notifications` : `POST_NOTIFICATIONS` (demandée seulement quand on active un rappel), `RECEIVE_BOOT_COMPLETED` (rappels gardés après un redémarrage) et `WAKE_LOCK`. Les alarmes à la minute près (`SCHEDULE_EXACT_ALARM`) sont retirées du manifeste. `REQUEST_INSTALL_PACKAGES` retirée au patch 10 (20/12/2026) : Play Protect classait P-Flow « appli dangereuse » ; alerte disparue dès l'APK de test sans cette permission (un autre projet, OpenAmpere, a obtenu « dangereuse » avec cette permission et « sûre » sans : github.com/Gr33ndev/OpenAmpere/issues/610).
- Effacement d'un jour, d'un mois, d'une année ou de tout le compte (patch 8).
- Patch 9 (15/12/2026) : verrou facultatif de l'appli sur Android (empreinte, visage ou code du téléphone, `USE_BIOMETRIC`), contenu caché dans les applis récentes quand il est activé ; sauvegarde Android désactivée (`allowBackup="false"` : les jetons de connexion et réglages de l'appareil ne partent plus dans la sauvegarde Google du téléphone) ; limites à l'import (20 000 lignes, libellés de 140 caractères, montants jusqu'à 100 millions, Excel limité à 60 Mo une fois ouvert) et à la restauration (libellés de 500 caractères, montants jusqu'à 1 milliard) ; tests d'intrusion automatiques (`tests/securite/`, lancés à chaque construction dans un job à part, sans secret ni droit d'écriture, firebase-tools figé par `tests/securite/emulateur/package-lock.json` : revue du 17/12/2026) : règles Firestore sur l'émulateur, injection de code dans les libellés et les demandes (scénario `Patch9`), failles connues des bibliothèques.

- Patch 15 (23/12/2026) : règles assouplies seulement pour soi-même : chacun peut retirer sa propre adresse de `allowlist`, `administrateurs` et `demandes` (email vérifié), jamais celle d'un autre ; nouvelle collection `problemes` (trois messages par jour, email = forcément le sien). Tentatives d'intrusion : `tests/securite/regles.mjs`, parties 10 et 11. La suppression du compte demande une preuve récente (fenêtre Google ou mot de passe).

Points à surveiller :
- La clé de signature `android/app/p-flow-release.p12` est dans le dépôt public, protégée seulement par son mot de passe (secret GitHub). Elle est déjà dans l'historique : la retirer ne servirait à rien. Son mot de passe doit être long et aléatoire (au moins 20 caractères). Ne jamais la régénérer (voir `CLAUDE.md`).
- ~~57 `innerHTML`~~ : patch 9, test d'injection (`Patch9`) sur tous les écrans, aucun code exécuté. À relancer à chaque publication.
- Pas d'App Check, clé d'API Firebase non restreinte (réglages de console).
- ~~Règles Firestore non testées~~ : patch 9, `tests/securite/regles.mjs` (45 tentatives d'intrusion ; 1ʳᵉ exécution : 44 bloquées comme prévu, 1 erreur du test lui-même, corrigée), lancé par le workflow.
- Failles hautes / critiques signalées par `npm audit` dans Firebase 11 (`@grpc/grpc-js`, `websocket-driver`) : code réservé à Node.js, absent de l'appli (vérifié dans `dist/` le 15/12/2026) ; ignorées par `tests/securite/audit.mjs` jusqu'à la montée vers Firebase 13 (patch 10).
- ~~Mises à jour intégrées incompatibles avec le Play Store~~ (retirées au patch 10) : une appli distribuée par Google Play ne peut pas se mettre à jour autrement que par Google Play, et `REQUEST_INSTALL_PACKAGES` n'y est pas permise pour ça. Une version Play Store devra désactiver la mise à jour intégrée et retirer cette permission (la version APK du site peut la garder).

## Registre des données (à tenir à jour : sert de base à la future politique de confidentialité)
| Donnée | Où | Pourquoi | Durée |
|---|---|---|---|
| Email, identifiant, nom affiché et adresse de la photo de profil (avec Google) | Firebase Auth (Google, États-Unis) | Connexion | Tant que le compte existe ; copies de secours 180 jours au plus |
| Adresse IP (notée par les hébergeurs, jamais lue par l'appli) | Google, GitHub, OVH | Sécurité | Google : quelques semaines ; GitHub et OVH : selon leurs règles |
| Emails envoyés à contact@pofly.fr (patch 15) | Boîte OVH du propriétaire | Répondre, aider quelqu'un qui ne peut plus se connecter | Un an au plus : **à effacer à la main par le propriétaire** |
| Opérations, fixes, épargne, soldes, URSSAF, catégories, réglages (montants, libellés, dates) | Firestore, `users/{uid}/…` (Google) | Fonction principale | Tant que la personne ne les efface pas |
| Dettes et remboursements en plus (nom, montants, dates ; patch 10) | Firestore, `users/{uid}/dettes`, `users/{uid}/dettes-versements` (Google) | Suivre ce qu'il reste à payer | Tant que la personne ne les efface pas |
| Budgets par catégorie, buts d'épargne et notes du mois (texte libre, 500 caractères ; patch 12) | Firestore, `users/{uid}/budgets`, `users/{uid}/buts`, `users/{uid}/notes` (Google) | Prévoir ses dépenses et son épargne, garder une note | Tant que la personne ne les efface pas |
| Personnes du foyer (prénom ou surnom, couleur, profil, taux URSSAF) et à qui est chaque opération (patch 13) | Firestore, `users/{uid}/meta/settings`, `users/{uid}/qui` (Google) | Part de chacun | Tant que la personne ne les efface pas |
| Qui a payé une dépense commune, remboursements entre les personnes du foyer (montants, dates), rappels d'abonnement (fin d'essai), type d'activité (patch 17) | Firestore, `users/{uid}/avances`, `users/{uid}/remboursements`, `users/{uid}/abonnements`, `users/{uid}/meta/settings` (Google) | Dire qui doit combien à qui, prévenir avant un renouvellement, plafonds et chiffres pour la CAF | Tant que la personne ne les efface pas |
| Foyer partagé : uid du propriétaire, email et uid de l'invité, prénom affiché (patch 13) | Firestore, `partages` (Google) | Ouvrir le même compte à plusieurs | Jusqu'au retrait par le propriétaire ou au départ de l'invité |
| Idées envoyées (texte libre, 300 caractères, uid ; patch 13) | Firestore, `suggestions` (Google), lues par les administrateurs | Choisir les nouveautés | Jusqu'à la suppression par la personne ou un administrateur |
| Votes (uid, date ; patch 13) | Firestore, `idees/{id}/votes` (Google) | Une voix par personne | Jusqu'au retrait de la voix ou de la nouveauté |
| Suivi : version, type d'appareil, dernier jour d'ouverture, mois de création du compte, uid dans l'identifiant (patch 13) | Firestore, `stats` (Google), lu par les administrateurs | Savoir quelles versions circulent (règle n°1) et combien de personnes utilisent l'appli | Jusqu'à la coupure dans À propos ; écrasé à chaque ouverture (une fois par jour au plus) |
| « Un problème ? » (texte libre, 500 caractères, uid, version, type d'appareil ; email seulement si la personne veut une réponse ; patch 15) | Firestore, `problemes` (Google), lu par les administrateurs | Réparer et répondre | Email retiré quand c'est réglé ; message effacé 90 jours après, ou avant par la personne |
| Administrateurs ajoutés (emails ; patch 13) | Firestore, `administrateurs` | Gérer les accès et les idées | Jusqu'au retrait par le propriétaire |
| Liste d'accès (emails) | Firestore, `allowlist` | Contrôle d'accès | Jusqu'au retrait par l'administrateur |
| Demande d'accès (email, nom, message ≤ 200 caractères) | Firestore, `demandes` | Demander l'accès | Jusqu'à la réponse de l'administrateur |
| Sauvegardes (copie complète du compte en JSON) | Google Drive de la personne, dossier « Pofly Sauvegardes » (« P-Flow Sauvegardes » avant la 0.2.3, renommé sur place) | Sauvegarde | 12 copies, les plus anciennes à la corbeille |
| Réglages d'affichage, brouillons, dernier import, verrou (`pf-verrou`, patch 9 : oui / non seulement) | Appareil (`localStorage`, cache Firestore) | Confort, hors ligne, sécurité | Sur l'appareil |
| Rappels (titre, montant et date des prochains prélèvements ; patch 17), réglages `pf-rappels…` et `pf-masque` | Appareil : notifications programmées d'Android, `localStorage` ; rien n'est envoyé | Prévenir avant une échéance | 62 jours d'avance au plus ; retirés à la déconnexion et à la suppression du compte. Jamais de montant si le verrou ou « Masquer les montants » est activé |
| Empreinte, visage, code du téléphone | Restent dans le téléphone (Android) : l'appli reçoit seulement « réussi » ou « non » | Verrou (patch 9) | Jamais copiés |
| Téléchargement des mises à jour ; nombre de téléchargements lu par l'administrateur (API publique, sans compte ; patch 13) | GitHub (releases) | Mises à jour, suivi | — |

**Demandes d'accès inconnues** (20/12/2026) : une adresse « prénomnom.5 chiffres@gmail.com » avec un message sans sens, le jour où une APK est analysée, vient sans doute d'un robot de test de Google (même forme que ceux du rapport de pré-lancement). La refuser. Sans accord, une personne connectée ne peut écrire que sa propre demande (`firestore.rules`).

**Textes légaux (patch 15)** : `src/textes.js`, une seule source pour l'appli et le site ; `node scripts/textes.mjs` réécrit les pages du site et `public/licences.txt`, `tests/textes.mjs` vérifie tout. Une ligne de ce tableau qui change = le texte change aussi, avec sa date (`MAJ`). Sources vérifiées le 23/12/2026 : contenu obligatoire (cnil.fr/fr/node/489), Firebase (firebase.google.com/support/privacy), GitHub (docs.github.com, déclaration de confidentialité), société Google pour la France (cloud.google.com/terms/google-entity), mentions légales (LCEN, article 1-1 : un éditeur non professionnel peut ne donner que son hébergeur). **Avant la sortie publique** : `EDITEUR` et `REGION` (région de Firestore, dans la console), `node tests/textes.mjs --complet` ; dès qu'une offre est payante : adresse, téléphone et SIRET de l'éditeur, médiateur de la consommation, conditions de vente, à faire relire par un juriste.

## À faire
**Dans le code** (patch 9, point 0 de la feuille de route ; rien ne change à l'écran ni dans les données) :
1. ✅ (patch 9) Relire chaque `innerHTML` : tout texte d'une personne, d'un fichier importé ou de Firestore passe par `esc()`.
2. ✅ (patch 9) Limites à l'import : taille maximale du fichier, nombre de lignes, longueur des libellés, montants hors bornes refusés.
3. ✅ (patch 9, `tests/securite/audit.mjs`) Ajouter `npm audit --omit=dev --audit-level=high` au workflow GitHub (le build échoue sur une faille haute ou critique).
4. ✅ (patch 9, `tests/securite/regles.mjs`) Tests automatiques des règles Firestore avec l'émulateur Firebase, lancés dans le workflow (recommandé par la checklist Firebase) : une personne ne lit pas les données d'une autre, un email non autorisé n'a accès à rien, les champs de `demandes` sont refusés hors format.

**Réglages, par le propriétaire ou avec lui** (prudemment) :
5. GitHub (gratuit pour un dépôt public) : activer les alertes Dependabot et l'analyse des secrets (« Secret scanning » avec « Push protection »).
6. Restreindre la clé d'API Firebase aux adresses de l'appli dans Google Cloud (déjà noté).
7. App Check : d'abord en mode « surveillance » seulement. L'imposer bloquerait toutes les versions installées qui ne l'ont pas : contraire à la règle n°1 tant que des anciennes versions circulent.
8. ✅ (28/12/2026) Mot de passe de la clé de signature : 32 caractères au hasard. Reste : qu'il l'ait bien rangé dans son gestionnaire de mots de passe.
8 bis. Validation en deux étapes sur ses comptes Google, GitHub et OVH, codes de secours rangés ailleurs que sur le téléphone.
8 ter. Plan en cas de problème : panne, fuite de données (déclaration à la CNIL sous 72 h, article 33 du RGPD), mise à jour ratée.

**Avant un lancement public** (obligatoire, en plus de `docs/en-reflexion.md`) :
9. ✅ (patch 15, `src/textes.js`) Politique de confidentialité, conditions et mentions légales ; reste le nom de l'éditeur et la région (voir plus haut) ; formulaire « Sécurité des données » sur le Play Store.
10. ✅ (patch 15, `src/compte.js`) « Supprimer mon compte » dans l'appli : données, `partages`, `suggestions`, votes, `stats`, `problemes`, accès, compte Firebase, copie hors ligne et réglages de l'appareil. Page web `public/supprimer-compte.html` (exigée par Google Play). Copies de secours de Google : 180 jours au plus (firebase.google.com/support/privacy et docs.cloud.google.com/docs/security/deletion, vérifiés le 23/12/2026).
11. ✅ (patch 10) Version Play Store sans mise à jour intégrée ni `REQUEST_INSTALL_PACKAGES`. Y retirer aussi le lien vers la page de téléchargement.
12. App Check imposé, inscriptions ouvertes protégées (abus, quotas).
13. ✅ (patch 9, Android) Verrou de l'appli (code ou empreinte), écran masqué dans les applis récentes.
14. Audit complet par quelqu'un qui n'a pas écrit le code (au minimum une revue indépendante complète avec MASVS ; idéalement un professionnel).
