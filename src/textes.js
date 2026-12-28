// Textes légaux (patch 15) : une seule source pour l'appli (Réglages → À propos → Textes, écran de connexion) et pour le
// site (`node scripts/textes.mjs` écrit ses trois pages et public/licences.txt). Chargé à la demande.
// Écrits à partir du registre de docs/securite-conformite.md : toute donnée, durée ou destinataire qui change là-bas change
// ici aussi, avec la date MAJ. Phrases courtes, sans jargon (demande de la CNIL et du propriétaire).
// EDITEUR (nom affiché en public) et REGION (emplacement de Firestore, écrit dans la console) : donnés par le propriétaire avant
// la sortie publique (sa réponse, 23/12/2026). En attendant, les textes de la bêta s'en passent sans rien dire de faux ;
// `node tests/textes.mjs --complet` les exige, à lancer avant d'ouvrir l'inscription à tous.
export const CONTACT = 'contact@pofly.fr', MAJ = '28 décembre 2026', EDITEUR = '', REGION = '';

const MAIL = '<a href="mailto:' + CONTACT + '">' + CONTACT + '</a>';
const lien = (u, t) => '<a href="' + u + '" target="_blank" rel="noopener">' + t + '</a>';

// t : titre ; bref : « En bref » ; f : [titre, paragraphes…], repliés dans l'appli, ouverts sur le site.
export const TEXTES = {
  confidentialite: {
    t: 'Confidentialité', page: 'confidentialite.html',
    bref: ['Tes données servent seulement à faire marcher l\'appli.', 'Pas de pub, rien n\'est vendu.', 'Elles sont gardées chez Google (Firebase).', 'Tu peux les récupérer ou tout supprimer, quand tu veux.'],
    f: [
      ['Ce qui est gardé',
        '<b>Ton compte</b> : ton email et, avec Google, ton nom et ta photo de profil. Ton mot de passe est géré par Google, on ne le voit jamais.',
        '<b>Ce que tu notes</b> ou importes : opérations, fixes, soldes, épargne, dettes, budgets, notes, personnes du foyer, remboursements entre elles et réglages.', '<b>Les rappels</b> : calculés et gardés sur ton appareil, rien n\'est envoyé.',
        '<b>Tes messages</b> : demande d\'accès, idées, votes et problèmes signalés, avec ta version et ton type d\'appareil. Et les emails que tu envoies à ' + CONTACT + '.',
        '<b>Le suivi</b> : version, type d\'appareil, mois d\'inscription, dernier jour d\'ouverture. Il se coupe dans À propos.',
        '<b>La sécurité</b> : Google, GitHub et OVH notent l\'adresse internet (IP) de ton appareil quand tu te connectes, télécharges l\'appli ou ouvres notre site.',
        '<b>L\'essai de notre site</b> : les montants restent dans la page. Rien n\'est gardé ni envoyé.',
        'Seul l\'email est obligatoire, pour ouvrir un compte. Ton empreinte et le code de ton téléphone n\'en sortent jamais.'],
      ['Pourquoi',
        '<b>Faire marcher l\'appli</b> : c\'est le service que tu demandes en créant ton compte (contrat).',
        '<b>La garder sûre, la réparer, savoir quelles versions circulent</b> : c\'est notre intérêt légitime. Tu peux couper le suivi.',
        '<b>La copie sur Google Drive</b> : seulement si tu l\'actives (ton accord). Tu peux l\'arrêter à tout moment.',
        'Aucune décision n\'est prise automatiquement à ton sujet.'],
      ['Combien de temps',
        'Ce que tu notes et tes réglages : tant que tu ne les effaces pas.',
        'Ton email : tant que ton compte existe. Ta demande d\'accès : jusqu\'à la réponse.',
        'Un problème signalé : ton email est retiré dès que c\'est réglé, le message 90 jours après. Un email : gardé un an au plus.',
        'Compte supprimé : tout disparaît tout de suite. Google vide ses copies de secours sous 180 jours, et garde les adresses IP quelques semaines.'],
      ['Qui peut les voir',
        'Toi, et les personnes que tu invites dans ton foyer.',
        'Les administrateurs de Pofly voient ton email, tes messages et le suivi. L\'appli ne leur montre jamais tes montants.',
        'Tes comptes ne sont pas chiffrés de bout en bout : le responsable de Pofly pourrait techniquement ouvrir la base. Il ne le fait pas, sauf si tu le demandes pour une panne, ou si la loi l\'y oblige.',
        'Google (Firebase) et GitHub hébergent l\'appli pour nous, OVH le site et les emails. Personne d\'autre ne reçoit tes données.'],
      ['Où elles sont',
        'Ce que tu notes : chez Google (Firestore)' + (REGION ? ', ' + REGION : '') + '.',
        'Ton email et ta connexion : chez Google, aux États-Unis. La version web et les téléchargements : chez GitHub, aux États-Unis.',
        'Google et GitHub suivent les règles convenues entre l\'Union européenne et les États-Unis (Data Privacy Framework).',
        'Tes copies Google Drive sont dans ton Drive. Pofly n\'y voit que ses propres fichiers, et respecte les règles de Google sur les données de ses services, y compris l\'usage limité.',
        'Sur ton appareil : une copie pour marcher sans réseau, et tes réglages. Aucun cookie publicitaire. Les échanges sont chiffrés.'],
      ['Tes droits',
        '<b>Voir et corriger</b> : directement dans l\'appli.',
        '<b>Récupérer</b> : Réglages → Mes données. <b>Tout supprimer</b> : Réglages → Mon compte. <b>Couper le suivi</b> : Réglages → À propos.',
        'Tu peux aussi nous demander de limiter l\'usage de tes données, ou t\'y opposer. On répond sous un mois.',
        'Pas satisfait de la réponse ? Tu peux ' + lien('https://www.cnil.fr/fr/plaintes', 'te plaindre à la CNIL') + '.'],
      ['Nous écrire', MAIL, 'Responsable de tes données : ' + (EDITEUR ? EDITEUR + ', qui édite Pofly.' : 'l\'éditeur de Pofly, à cette adresse.')],
    ],
  },
  conditions: {
    t: 'Conditions d\'utilisation', page: 'conditions.html',
    bref: ['Pofly t\'aide à suivre ton argent. Ce n\'est ni une banque, ni un comptable.', 'C\'est gratuit pendant la bêta.', 'L\'URSSAF et l\'impôt affichés sont des estimations.', 'Tu peux partir quand tu veux, avec tes données.'],
    f: [
      ['Ton compte',
        'Il faut avoir 15 ans, ou l\'accord d\'un parent.',
        'Pendant la bêta, l\'accès se demande. Il peut être refusé.',
        'Garde ton mot de passe pour toi. Si quelqu\'un entre dans ton compte, écris-nous.',
        'Si tu notes les dépenses d\'une autre personne, préviens-la.'],
      ['Les calculs',
        'L\'URSSAF, l\'impôt, les seuils et les prévisions viennent de ce que tu notes et des taux que tu règles. Vérifie sur le site de l\'URSSAF ou des impôts avant de déclarer ou de payer.',
        'Pofly ne déclare rien et ne paie rien à ta place. Il ne donne pas de conseil financier.'],
      ['Ce qui est interdit',
        'Chercher à voir les comptes des autres, bloquer ou surcharger l\'appli, envoyer des messages insultants ou illégaux.',
        'Dans ce cas, on peut fermer le compte. On te prévient avant par email, sauf urgence, et tu peux récupérer tes données.'],
      ['Pannes et erreurs',
        'Pofly est en bêta : il peut y avoir des erreurs ou des coupures. On répare au plus vite, sans pouvoir promettre que tout marche toujours.',
        'Garde une copie : Réglages → Mes données.',
        'On répond des dommages causés par notre faute. Pas d\'une décision prise sur une estimation non vérifiée, ni d\'une panne de ton appareil ou d\'internet.',
        'Rien ici ne retire les droits que la loi te donne.'],
      ['Prix', 'Gratuit pendant la bêta. Si une offre payante arrive, tu seras prévenu avant, et rien ne sera payé sans ton accord.'],
      ['Si ça change, si ça s\'arrête',
        'Si ces conditions changent, tu es prévenu avant dans l\'appli. Tu peux refuser en supprimant ton compte.',
        'Si Pofly devait s\'arrêter, tu serais prévenu au moins 30 jours avant, pour récupérer tes données.'],
      ['À qui est quoi', 'Tes données sont à toi. Le nom, le logo et l\'appli sont à leurs auteurs.'],
      ['En cas de désaccord', 'Écris-nous d\'abord : ' + MAIL + '. Ces conditions suivent la loi française, et les tribunaux prévus par la loi restent compétents.'],
    ],
  },
  mentions: {
    t: 'Mentions légales', page: 'mentions-legales.html', ouvert: true,
    f: [
      ['Éditeur', (EDITEUR ? 'Pofly est édité par ' + EDITEUR + ', aussi directeur de la publication.' : 'Pofly est une appli en bêta, proposée par un particulier. Son nom sera indiqué ici à la sortie publique.'), 'Contact : ' + MAIL],
      ['Hébergement',
        '<b>Site pofly.fr</b> : OVH SAS, 2 rue Kellermann, 59100 Roubaix, France. Téléphone : 1007.',
        '<b>Version web et téléchargements</b> : GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis. Téléphone : +1 877 448 4820.',
        '<b>Comptes et données</b> (Firebase) : Google Cloud France, 8 rue de Londres, 75009 Paris, France.'],
      ['Indépendance', 'Pofly n\'est lié ni à l\'URSSAF, ni aux impôts, ni à une banque. Les noms et marques cités sont à leurs propriétaires.'],
    ],
  },
  outils: {
    t: 'Outils libres',
    liste: [['Firebase', 'Google', 'Apache 2.0'], ['Capacitor', 'Ionic', 'MIT'], ['Capacitor Firebase', 'Robin Genz', 'Apache 2.0'], ['Figtree, la police', 'Erik Kennedy', 'SIL OFL 1.1'], ['DSEG, l\'écran de Calculette', 'keshikan', 'SIL OFL 1.1'], ['RE2JS', 'Oleksii Vasyliev', 'MIT'], ['idb', 'Jake Archibald', 'ISC'], ['tslib', 'Microsoft', '0BSD'], ['AndroidX', 'Google', 'Apache 2.0']],
  },
};

// Espace insécable avant : ; ! ? % » et après «, sans toucher aux balises ni aux adresses.
export const nb = h => h.replace(/>[^<]*|^[^<]+/g, x => x.replace(/ ([:;!?%»→])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\d) (jours|ans|mois)\b/g, '$1\u00a0$2'));

// Dans l'appli. `ou` : « s » (sous-page des Réglages) ou « p » (fenêtre de l'écran de connexion) ; `ouvert` : clé du menu déplié.
export function rendu(k, ou, ouvert, ico) {
  const x = TEXTES[k], maj = '<p class="hint">Mis à jour le ' + MAJ + '</p>', p = l => l.map(t => '<p>' + nb(t) + '</p>').join('');
  if (k === 'outils') return '<article class="card stack"><p>Pofly utilise des outils libres. Merci à leurs auteurs.</p><div class="lg-outils">' + x.liste.map(([n, a, l]) => '<div class="meta-line"><span>' + n + '<small>' + a + '</small></span><b>' + l + '</b></div>').join('') + '</div><div><button type="button" class="btn ghost" data-act="texte-licences">Lire les licences</button></div></article>';
  if (x.ouvert) return x.f.map(([t, ...l]) => '<article class="card stack"><h3>' + t + '</h3><div class="lg-txt">' + p(l) + '</div></article>').join('') + maj;
  return '<article class="card stack"><h3>En bref</h3><ul class="lg-bref">' + x.bref.map(t => '<li>' + ico('check') + '<span>' + nb(t) + '</span></li>').join('') + '</ul></article>' +
    '<article class="card"><div class="lg-fold">' + x.f.map(([t, ...l], i) => { const c = ou + '-' + k + '-' + i, o = ouvert === c; return '<div><button type="button" class="color-head lg-head" data-act="texte-pli" data-k="' + c + '" aria-expanded="' + o + '"><span>' + nb(t) + '</span>' + ico('down', 'chev') + '</button>' + (o ? '<div class="lg-txt">' + p(l) + '</div>' : '') + '</div>'; }).join('') + '</div></article>' + maj;
}
