# Idées en attente de réflexion

Idées du propriétaire pas encore décidées. **Ne rien coder tant qu'il n'a pas tranché.** Une fois décidée, l'idée passe dans la feuille de route de `CLAUDE.md` (patch choisi) et sort de ce fichier.

## Soutenir le développeur (31/10/2026)

**L'idée** : dans Réglages, une section « Soutenir le développeur » avec un don facultatif, quelques montants au choix et un petit message de remerciement.

**À décider par le propriétaire**
- Plateforme : Ko-fi ou Stripe (lien de paiement).
- Montants.
- Où le mettre : une sous-page de Réglages ou dans « À propos ».

**Ce qui est déjà clair (avis de Claude, 31/10/2026)**
- Discret : jamais de rappel ni de fenêtre qui s'ouvre toute seule.
- Pas de paiement dans l'appli : il faudrait un serveur, et aucune clé secrète ne peut être dans un dépôt public ni dans une APK. Les boutons ouvrent une page de don dans le navigateur.
  - Ko-fi : 0 % de commission sur les dons ponctuels, seulement les frais Stripe ou PayPal.
  - Stripe : un lien de paiement par montant.
- Frais Stripe, carte européenne : 1,5 % + 0,25 €. Un don de 1 € perd environ 27 %. Montants conseillés : 2 / 5 / 10 € (ou 3 / 5 / 10 €).
- Remerciement : affiché sur la page de don (Ko-fi et Stripe le permettent). L'appli ne peut pas savoir si le don a eu lieu.
- Impôts : les dons liés à une activité sont en général des revenus imposables (BNC, à part de l'activité d'électricien). À vérifier avec l'URSSAF ou un comptable avant de l'activer.
- Tarifs à revérifier au moment de coder.

**Si c'est décidé** : patch 9 (soutien et crédits), ou le suivant.

## Crédits dans À propos (31/10/2026)

**Décidé** : une carte « Crédits » dans À propos (voir patch 9, point 2 de `CLAUDE.md`).

**En attente des réponses du propriétaire** (à lui reposer au début du patch 9, ou dès qu'il reparle des crédits) :
1. Comment il veut apparaître : prénom, nom complet, pseudo ou « Arcing-E ».
2. Comment sa sœur (icône et logo) veut apparaître, avec son accord, et si elle veut un lien vers son travail (portfolio, Instagram…).
3. Qui d'autre remercier : des personnes nommées, ou juste « la famille ».

Rappel : le dépôt est public, les noms affichés seront visibles de tous.

## Logo et icône : nouvelle version (31/10/2026)

**En attente** : la sœur du propriétaire (graphiste) doit encore modifier le logo. Version agrandie de l'icône rangée dans `assets/branding/icone-pf-upscale-2664.png`, **pas intégrée** à l'appli et **pas une icône finale**. Quand la version validée arrive : procédure « Nouvelle icône » de `CLAUDE.md` (APK et web), dans le patch en cours.

## Version entreprise (23/12/2026)

**L'idée du propriétaire** : une autre application, version « business », pour les entreprises. **Mise de côté, pour plus tard** : rien à étudier ni à coder tant qu'il n'en reparle pas. À reprendre après le lancement public de P-Flow et son offre payante.

## Lancement public (31/10/2026)

**L'idée** : un jour, ouvrir P-Flow à tout le monde. Positionnement conseillé : **le budget simple des auto-entrepreneurs** (et de leur famille), sans pub ni connexion bancaire. Les grandes applis françaises (Bankin', Linxo, Finary…) misent sur la connexion aux banques ; aucune ne calcule l'URSSAF d'un micro-entrepreneur ni ne prévoit le solde avec l'URSSAF à sa date.

### Indispensable avant d'ouvrir au public
1. **Coûts Firebase** : offre gratuite = 50 000 lectures, 20 000 écritures et 20 000 suppressions Firestore par jour, 1 Gio stocké ; une fois le quota atteint, le service s'arrête jusqu'au lendemain, pour tout le monde. À chaque ouverture, P-Flow relit toutes ses collections (`onSnapshot` sur chacune) : quelques dizaines à une centaine d'utilisateurs actifs pourraient suffire à tout bloquer (estimation, à mesurer). À faire : mesurer les lectures par ouverture, lire moins (seulement ce qui sert), puis offre Blaze (paiement à l'usage) avec alerte de budget.
2. **Inscriptions ouvertes** : remplacer la liste d'accès (`allowlist`) par une inscription libre (garder la liste en option). Protéger le serveur : Firebase App Check, clé d'API restreinte (déjà notée). Règle n°1 : ne jamais restreindre `firestore.rules` sur un chemin existant.
3. **« Supprimer mon compte »** dans l'appli (le compte Firebase Auth et toutes ses données), en partant de l'effacement du patch 8. Sur le Play Store, Google exige en plus un lien web pour demander la suppression.
4. **Politique de confidentialité et mentions légales** (RGPD, données financières) : quelles données, où elles sont hébergées, qui peut y accéder (le propriétaire du projet Firebase le peut techniquement : le dire), combien de temps elles sont gardées, comment nous contacter. Sur le Play Store : formulaire « Sécurité des données ».
5. **Verrou de l'appli** par code ou empreinte.
6. **Installation simple** : Play Store (compte développeur, fiche, formulaire) ou au moins la version web. L'APK à installer à la main fait peur au grand public. Vérification des développeurs Android en 2027 (déjà notée dans `CLAUDE.md`).
7. **Aide** : « Signaler un problème » (e-mail ou formulaire), et une phrase claire « Estimation, pas une déclaration officielle » sur l'URSSAF.
8. **Arrivée d'un inconnu** : un mode démo avec des données fictives pour essayer sans compte.

### Idées de fonctions
- Auto-entrepreneurs : **livre des recettes** (registre obligatoire) prêt à exporter ; rappel de la déclaration URSSAF avec le montant à déclarer ; versement libératoire (patch 8) ; aide pour l'ACRE (taux réduit des débuts).
- Tout le monde : objectifs d'épargne avec barre de progression ; budget par catégorie avec alerte de dépassement ; widget Android (solde prévu) ; fixes détectés tout seuls à l'import d'un relevé ; compte à deux, pour un couple (gros chantier).

### Pistes de la recherche du 04/11/2026 (proposées par Claude, rien de décidé)
Inspirées des applis du marché (YNAB, Monarch, Actual Budget, Finary, Bankin', appli URSSAF, Shine, Abby) et de ce que Capacitor 7 permet sans serveur.
- **Petites** : calculatrice dans le champ montant (« 12,50+8 ») ; saisie express en une phrase (« courses 45 », marche avec le micro du clavier, sans plugin) ; raccourcis à l'appui long sur l'icône Android (Dépense / Revenu, `shortcuts.xml`) ; masquer les montants (montrer l'appli sans dévoiler ses chiffres) ; bilan du mois écoulé au 1er du mois (écarts par catégorie) ; aide à la déclaration d'impôt (CA de l'année et case de la 2042-C-PRO : 5KO / 5KP / 5HQ, ou 5TA / 5TB / 5TE avec versement libératoire) et rappel CFE (avant le 15 décembre, exonérée la première année).
- **Moyennes** : rappels en notification sur Android sans serveur (`@capacitor/local-notifications`, permission Android 13+, alarmes exactes à demander) pour URSSAF, CFE, impôt, solde ; « On me doit / je dois » (avances aux potes, remboursements Sécu / mutuelle) ; étiquettes ou projets (coût d'un voyage, d'un chantier), rangées à part (jamais un champ nouveau dans `entries`) ; justificatifs en photo rangés dans le Google Drive de la personne (accès `drive.file` déjà là) ; total des revenus des 3 derniers mois pour la déclaration CAF / prime d'activité (règles exactes pour un micro-entrepreneur à vérifier) ; verrou par empreinte (déjà noté, plugin `@capgo/capacitor-native-biometric` 7.x).
- **Gros chantiers** : opérations proposées à partir des notifications de l'appli de la banque (service natif Android ; APK hors Play Store : la personne doit « Autoriser les paramètres restreints » dans les infos de l'appli, Android 13+ ; format différent par banque) ; mois qui commence le jour de la paie (touche tous les calculs) ; lecture automatique d'un ticket en photo (ML Kit, compatibilité Capacitor 7 non vérifiée) ; IA sur le téléphone : pas mûre (Prompt API de Chrome sur ordinateur seulement, ML Kit GenAI en alpha).
- **Pas sans serveur** : notifications sur iPhone (Web Push : appli ajoutée à l'écran d'accueil + serveur d'envoi).

### Offre payante (revue le 27/12/2026)
**Rien à coder maintenant.** Prix, contenu, seuils et démarches : document privé du propriétaire, jamais ici. Ce qui compte pour le code :
- Sortie gratuite d'abord, sans rien annoncer dans l'appli.
- Tout ce qui est gratuit aujourd'hui reste gratuit. Jamais de données prises en otage, pas de limite de saisie, pas de publicité. Le rappel de déclaration URSSAF sera gratuit.
- **Achat sur le site, licence reliée au compte** (idée du propriétaire, 27/12/2026) : rien ne s'achète dans l'appli. Google Play l'autorise (« consumption-only », support.google.com/googleplay/android-developer/answer/10281818) : une phrase peut dire d'aller sur le site, sans lien ni bouton de paiement.
- Technique : un petit serveur reçoit la confirmation du paiement et note la licence dans une nouvelle collection que l'appli lit sans pouvoir l'écrire (règle Firestore écrite d'abord, testée avec une tentative d'intrusion ; à ajouter à `finir()`). Cloud Functions demande une carte bancaire (offre Blaze) : choisir au moment de vendre.
- La version web quitte GitHub Pages avant toute vente (usage commercial interdit).
- À éviter : faire les factures ou déclarer à l'URSSAF dans Pofly.
