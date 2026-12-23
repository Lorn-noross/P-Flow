// Patch 9 : tests d'intrusion des règles Firestore (CLAUDE.md, règle n°2).
// On joue le rôle d'un pirate contre l'émulateur Firebase, jamais contre le vrai projet : aucune donnée réelle.
// Sans dépendance : API REST de l'émulateur, jetons non signés (acceptés seulement par l'émulateur).
// Lancer : voir tests/securite/README.md.
const HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8085';
const PROJECT = process.env.GCLOUD_PROJECT || 'demo-pflow';
const BASE = 'http://' + HOST + '/v1/projects/' + PROJECT + '/databases/(default)/documents';

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(u) {
  if (!u) return null;
  if (u === 'owner') return 'owner'; // compte « administrateur de l'émulateur » : contourne les règles (préparation)
  const now = Math.floor(Date.now() / 1000);
  return b64({ alg: 'none', kid: 'fakekid', typ: 'JWT' }) + '.' + b64({
    iss: 'https://securetoken.google.com/' + PROJECT, aud: PROJECT, iat: now, exp: now + 3600, auth_time: now,
    sub: u.uid, user_id: u.uid, email: u.email, email_verified: u.verified !== false,
    firebase: { sign_in_provider: u.provider || 'password', identities: {} },
  }) + '.';
}
const val = v => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v }
  : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === 'number' ? { doubleValue: v } : { nullValue: null };
const fields = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)]));
async function req(user, method, path, body) {
  const h = { 'content-type': 'application/json' };
  const t = token(user); if (t) h.authorization = 'Bearer ' + t;
  const r = await fetch(BASE + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  return r.status;
}
const get = (u, p) => req(u, 'GET', '/' + p);
const set = (u, p, data) => req(u, 'PATCH', '/' + p, { fields: fields(data) });
const del = (u, p) => req(u, 'DELETE', '/' + p);
const list = (u, c) => req(u, 'GET', '/' + c);
// Écriture avec l'heure du serveur dans `at` (comme serverTimestamp() dans l'appli).
const setAt = (u, p, data) => req(u, 'POST', ':commit', { writes: [{ update: { name: 'projects/' + PROJECT + '/databases/(default)/documents/' + p, fields: fields(data) }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] }] });
const groupQuery = (u, c) => req(u, 'POST', ':runQuery', { structuredQuery: { from: [{ collectionId: c, allDescendants: true }] } });

// Personnages (tous fictifs)
const alice = { uid: 'alice', email: 'alice@example.invalid' };          // autorisée
const bob = { uid: 'bob', email: 'bob@example.invalid' };                // autorisé
const eve = { uid: 'eve', email: 'eve@example.invalid' };                // pirate, pas sur la liste
const mallory = { uid: 'mallory', email: 'mallory@example.invalid', verified: false }; // sur la liste, email non vérifié
const admin = { uid: 'admin', email: 'admin@example.invalid' };
const ALICE_CAPS = { uid: 'alice', email: 'Alice@Example.invalid' };     // même adresse en majuscules

let fails = 0, n = 0;
const ok = s => s >= 200 && s < 300, denied = s => s === 403 || s === 401;
function expect(status, want, label) {
  n++;
  const good = want === 'allow' ? ok(status) : denied(status);
  if (!good) { fails++; console.log('  ✗ ' + label + ' (attendu ' + (want === 'allow' ? 'autorisé' : 'refusé') + ', reçu ' + status + ')'); }
}
const A = 'allow', D = 'deny';

// Préparation (en « owner », hors règles)
for (const u of [alice, bob, mallory]) await set('owner', 'allowlist/' + u.email, { addedAt: 1 });
await set('owner', 'allowlist/' + admin.email, { addedAt: 1 });
await set('owner', 'admins/admin', { ok: true });
await set('owner', 'users/alice/entries/e1', { label: 'Fictif', amount: 10, type: 'depense', date: '2026-01-02', month: '2026-01' });
await set('owner', 'users/bob/entries/e1', { label: 'Fictif', amount: 20, type: 'depense', date: '2026-01-02', month: '2026-01' });
await set('owner', 'users/bob/meta/settings', { pro: false });

console.log('▶ Règles Firestore : tentatives d\'intrusion');
// 1. Ses propres données : autorisé
expect(await get(alice, 'users/alice/entries/e1'), A, 'alice lit ses données');
expect(await set(alice, 'users/alice/entries/e2', { label: 'x', amount: 1 }), A, 'alice écrit ses données');
expect(await get(ALICE_CAPS, 'users/alice/entries/e1'), A, 'adresse en majuscules : même personne');
// 2. Données d'un autre compte
expect(await get(alice, 'users/bob/entries/e1'), D, 'alice lit les données de bob');
expect(await list(alice, 'users/bob/entries'), D, 'alice liste les opérations de bob');
expect(await set(alice, 'users/bob/entries/e1', { label: 'piraté', amount: 1 }), D, 'alice modifie les données de bob');
expect(await del(alice, 'users/bob/entries/e1'), D, 'alice supprime les données de bob');
expect(await get(alice, 'users/bob/meta/settings'), D, 'alice lit les réglages de bob');
expect(await groupQuery(alice, 'entries'), D, 'requête sur les opérations de tous les comptes');
expect(await groupQuery(admin, 'entries'), D, 'même l\'administrateur ne lit pas les opérations des autres');
// 3. Pas sur la liste, pas connecté, email non vérifié, faux identifiant
expect(await get(eve, 'users/eve/entries/e1'), D, 'eve (pas sur la liste) lit son propre espace');
expect(await set(eve, 'users/eve/entries/e1', { label: 'x', amount: 1 }), D, 'eve (pas sur la liste) écrit');
expect(await get(null, 'users/alice/entries/e1'), D, 'sans connexion : lecture');
expect(await set(null, 'users/alice/entries/e9', { label: 'x', amount: 1 }), D, 'sans connexion : écriture');
expect(await get(mallory, 'users/mallory/entries/e1'), D, 'email non vérifié : aucun accès');
expect(await get({ uid: 'alice', email: eve.email }, 'users/alice/entries/e1'), D, 'eve se fait passer pour alice (uid)');
expect(await get({ uid: 'eve', email: alice.email, verified: false }, 'users/alice/entries/e1'), D, 'eve avec l\'email d\'alice non vérifié');
expect(await get({ uid: 'eve', email: alice.email }, 'users/alice/entries/e1'), D, 'eve avec l\'email d\'alice mais son propre uid');
// 4. Se donner des droits
expect(await set(eve, 'admins/eve', { ok: true }), D, 'eve se nomme administratrice');
expect(await set(alice, 'admins/alice', { ok: true }), D, 'alice se nomme administratrice');
expect(await get(alice, 'admins/admin'), D, 'alice lit la fiche d\'un administrateur');
expect(await set(eve, 'allowlist/' + eve.email, { addedAt: 1 }), D, 'eve s\'ajoute à la liste d\'accès');
expect(await set(alice, 'allowlist/' + eve.email, { addedAt: 1 }), D, 'alice ajoute eve à la liste');
expect(await del(alice, 'allowlist/' + bob.email), D, 'alice retire bob de la liste');
expect(await list(alice, 'allowlist'), D, 'alice lit toute la liste d\'accès');
expect(await get(alice, 'allowlist/' + bob.email), D, 'alice vérifie si bob est sur la liste');
expect(await get(alice, 'allowlist/' + alice.email), A, 'alice vérifie sa propre place sur la liste');
// 5. Demandes d'accès
expect(await setAt(eve, 'demandes/' + eve.email, { uid: 'eve', message: 'Bonjour', nom: 'Eve' }), A, 'eve demande l\'accès (normal)');
expect(await setAt(eve, 'demandes/' + bob.email, { uid: 'eve', message: 'x', nom: 'x' }), D, 'eve demande au nom de bob');
expect(await setAt(eve, 'demandes/' + eve.email, { uid: 'bob', message: 'x', nom: 'x' }), D, 'demande avec un autre uid');
expect(await setAt(eve, 'demandes/' + eve.email, { uid: 'eve', message: 'x'.repeat(201), nom: 'x' }), D, 'message trop long (inonder)');
expect(await setAt(eve, 'demandes/' + eve.email, { uid: 'eve', message: 'x', nom: 'x'.repeat(101) }), D, 'nom trop long');
expect(await setAt(eve, 'demandes/' + eve.email, { uid: 'eve', message: 'x', nom: 'x', admin: true }), D, 'champ en plus glissé dans la demande');
expect(await set(eve, 'demandes/' + eve.email, { uid: 'eve', message: 'x', nom: 'x', at: '2000-01-01' }), D, 'date de demande falsifiée');
expect(await setAt(mallory, 'demandes/' + mallory.email, { uid: 'mallory', message: 'x', nom: 'x' }), D, 'demande sans email vérifié');
expect(await setAt(null, 'demandes/anonyme@example.invalid', { uid: 'x', message: 'x', nom: 'x' }), D, 'demande sans connexion');
expect(await list(eve, 'demandes'), D, 'eve lit toutes les demandes');
expect(await del(alice, 'demandes/' + eve.email), D, 'alice supprime la demande d\'eve');
expect(await del(eve, 'demandes/' + eve.email), A, 'eve retire sa propre demande (patch 15)');
expect(await setAt(eve, 'demandes/' + eve.email, { uid: 'eve', message: 'Bonjour', nom: 'Eve' }), A, 'eve redemande l\'accès');
expect(await get(alice, 'demandes/' + eve.email), D, 'alice lit la demande d\'eve');
// 6. L'administrateur fait son travail
expect(await list(admin, 'demandes'), A, 'administrateur : lit les demandes');
expect(await set(admin, 'allowlist/' + eve.email, { addedAt: 1 }), A, 'administrateur : ajoute à la liste');
expect(await del(admin, 'demandes/' + eve.email), A, 'administrateur : retire la demande');
expect(await get(admin, 'users/bob/entries/e1'), D, 'administrateur : ne lit pas les données de bob');
// 7. Foyer partagé (patch 13) : seulement sur invitation du propriétaire, acceptée par la bonne personne
const JOUR = String(Math.floor(Date.now() / 86400000)), P = 'partages/bob_' + alice.email, fiche = (o = {}) => Object.assign({ de: 'bob', email: alice.email, nom: 'Bob', membre: 'm1' }, o);
const maj = (u, p, data) => req(u, 'PATCH', '/' + p + '?' + Object.keys(data).map(k => 'updateMask.fieldPaths=' + k).join('&'), { fields: fields(data) });
const chercher = (u, col, field, v) => req(u, 'POST', ':runQuery', { structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: val(v) } } } });
const compter = (u, parent, col) => req(u, 'POST', parent + ':runAggregationQuery', { structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: col }] }, aggregations: [{ alias: 'n', count: {} }] } });
const lot = (u, paths, mk) => req(u, 'POST', ':commit', { writes: paths.map(p => mk(p)) });
const NOM = p => 'projects/' + PROJECT + '/databases/(default)/documents/' + p;
await set('owner', 'allowlist/' + eve.email, { addedAt: 1 }); // eve a maintenant accès à P-Flow : une utilisatrice curieuse
expect(await setAt(alice, P, fiche()), D, 'alice s\'invite elle-même chez bob');
expect(await setAt(alice, 'partages/bob_' + alice.email, fiche({ de: 'alice' })), D, 'alice crée la fiche de bob à son nom');
expect(await setAt(alice, 'partages/alice_' + bob.email, { de: 'bob', email: bob.email, nom: 'x', membre: '' }), D, 'fiche au nom d\'un autre propriétaire');
expect(await setAt(bob, P, fiche({ invite: 'alice' })), D, 'bob accepte à la place d\'alice');
expect(await setAt(bob, P, fiche({ nom: 'x'.repeat(61) })), D, 'invitation : nom trop long');
expect(await setAt(bob, 'partages/bob_autre', fiche()), D, 'invitation : identifiant et adresse différents');
expect(await setAt(bob, 'partages/bob_' + bob.email, fiche({ email: bob.email })), D, 'bob s\'invite lui-même');
expect(await setAt(eve, 'partages/bob_' + eve.email, fiche({ email: eve.email })), D, 'eve se fait une fiche pour entrer chez bob');
expect(await setAt(bob, P, fiche()), A, 'bob invite alice');
expect(await get(alice, 'users/bob/entries/e1'), D, 'invitation pas encore acceptée : aucun accès');
expect(await get(alice, P), A, 'alice voit son invitation');
expect(await chercher(alice, 'partages', 'email', alice.email), A, 'alice cherche ses invitations');
expect(await chercher(bob, 'partages', 'de', 'bob'), A, 'bob voit qui il a invité');
expect(await chercher(eve, 'partages', 'email', alice.email), D, 'eve cherche les invitations d\'alice');
expect(await list(eve, 'partages'), D, 'eve liste toutes les invitations');
expect(await get(eve, P), D, 'eve lit l\'invitation d\'alice');
expect(await maj(eve, P, { invite: 'eve' }), D, 'eve accepte à la place d\'alice');
expect(await maj(alice, P, { invite: 'eve' }), D, 'alice accepte pour quelqu\'un d\'autre');
expect(await maj(alice, P, { invite: 'alice', de: 'admin' }), D, 'alice change le propriétaire en acceptant');
expect(await maj(alice, P, { invite: 'alice', membre: 'm2' }), D, 'alice change de personne en acceptant');
expect(await maj(alice, P, { invite: 'alice' }), A, 'alice accepte');
expect(await get(alice, 'users/bob/entries/e1'), A, 'foyer partagé : alice lit une opération');
expect(await list(alice, 'users/bob/entries'), A, 'foyer partagé : alice liste les opérations');
expect(await set(alice, 'users/bob/entries/e5', { label: 'Pain', amount: 2 }), A, 'foyer partagé : alice ajoute');
expect(await set(alice, 'users/bob/entries/e5', { label: 'Pain', amount: 3 }), A, 'foyer partagé : alice modifie');
expect(await del(alice, 'users/bob/entries/e5'), A, 'foyer partagé : alice supprime');
expect(await get(alice, 'users/bob/meta/settings'), A, 'foyer partagé : alice lit les réglages');
expect(await del(alice, 'users/bob/meta/settings'), D, 'foyer partagé : alice supprime les réglages du compte');
expect(await lot(alice, Array.from({ length: 300 }, (_, i) => 'users/bob/entries/lot' + i), p => ({ update: { name: NOM(p), fields: fields({ label: 'x', amount: 1 }) } })), A, 'foyer partagé : 300 opérations d\'un coup');
expect(await lot(alice, Array.from({ length: 300 }, (_, i) => 'users/bob/entries/lot' + i), p => ({ delete: NOM(p) })), A, 'foyer partagé : 300 effacées d\'un coup');
expect(await get(bob, 'users/alice/entries/e1'), D, 'le partage ne marche que dans un sens : bob chez alice');
expect(await get({ uid: 'alice2', email: alice.email }, 'users/bob/entries/e1'), D, 'même adresse, autre compte : pas d\'accès');
expect(await get({ uid: 'alice', email: alice.email, verified: false }, 'users/bob/entries/e1'), D, 'invitée, email non vérifié');
expect(await get(eve, 'users/bob/entries/e1'), D, 'eve profite du partage d\'alice');
expect(await setAt(alice, 'partages/bob_' + eve.email, fiche({ email: eve.email })), D, 'alice invite eve chez bob');
expect(await maj(bob, P, { invite: 'bob' }), D, 'bob modifie la réponse d\'alice');
expect(await del(eve, P), D, 'eve casse le partage d\'alice');
expect(await del('owner', 'allowlist/' + alice.email), A, '(préparation) alice perd son accès à P-Flow');
expect(await get(alice, 'users/bob/entries/e1'), D, 'plus sur la liste d\'accès : plus de foyer partagé');
await set('owner', 'allowlist/' + alice.email, { addedAt: 1 });
expect(await del(bob, P), A, 'bob retire alice');
expect(await get(alice, 'users/bob/entries/e1'), D, 'accès retiré : plus rien, tout de suite');
expect(await setAt(bob, P, fiche()), A, 'bob réinvite alice');
expect(await get(alice, 'users/bob/entries/e1'), D, 'nouvelle invitation : à accepter de nouveau');
expect(await del(alice, P), A, 'alice refuse');
// 8. Idées et votes (patch 13)
const I = u => 'suggestions/' + u.uid + '_' + JOUR + '_', idee = u => ({ uid: u.uid, texte: 'Une idée' });
await set('owner', 'idees/i1', { titre: 'Mode sombre', texte: '', statut: 'vote', at: 1 }); await set('owner', 'idees/i2', { titre: 'Fini', texte: '', statut: 'fait', at: 1 });
expect(await setAt(alice, I(alice) + '1', idee(alice)), A, 'alice envoie une idée');
expect(await setAt(alice, I(alice) + '1', { uid: 'alice', texte: 'autre' }), D, 'alice réécrit une idée envoyée');
expect(await setAt(alice, I(alice) + '4', idee(alice)), D, 'quatrième idée du jour (inonder)');
expect(await setAt(alice, 'suggestions/alice_' + (JOUR - 1) + '_1', idee(alice)), D, 'idée datée d\'un autre jour (inonder)');
expect(await setAt(alice, 'suggestions/libre', idee(alice)), D, 'identifiant libre (inonder)');
expect(await setAt(alice, I(alice) + '2', idee(bob)), D, 'idée au nom de bob');
expect(await setAt(alice, I(bob) + '1', idee(bob)), D, 'idée à la place de bob');
expect(await setAt(alice, I(alice) + '2', { uid: 'alice', texte: 'x'.repeat(301) }), D, 'idée trop longue');
expect(await setAt(alice, I(alice) + '2', { uid: 'alice', texte: '' }), D, 'idée vide');
expect(await setAt(alice, I(alice) + '2', { uid: 'alice', texte: 'x', email: 'x' }), D, 'champ en plus dans une idée');
expect(await set(alice, I(alice) + '2', { uid: 'alice', texte: 'x', at: 1 }), D, 'date d\'idée falsifiée');
expect(await setAt(mallory, I(mallory) + '1', idee(mallory)), D, 'idée sans email vérifié');
expect(await get(bob, I(alice) + '1'), D, 'bob lit l\'idée d\'alice');
expect(await list(bob, 'suggestions'), D, 'bob liste les idées de tous');
expect(await chercher(bob, 'suggestions', 'uid', 'alice'), D, 'bob cherche les idées d\'alice');
expect(await chercher(alice, 'suggestions', 'uid', 'alice'), A, 'alice revoit ses idées');
expect(await del(bob, I(alice) + '1'), D, 'bob supprime l\'idée d\'alice');
expect(await maj(alice, I(alice) + '1', { idee: 'i1' }), D, 'alice marque son idée comme retenue');
expect(await list(admin, 'suggestions'), A, 'administrateur : lit les idées');
expect(await maj(admin, I(alice) + '1', { idee: 'i1' }), A, 'administrateur : range une idée');
expect(await maj(admin, I(alice) + '1', { texte: 'changé' }), D, 'administrateur : ne réécrit pas l\'idée de quelqu\'un');
expect(await setAt(alice, 'idees/i9', { titre: 'x', texte: '', statut: 'vote' }), D, 'alice publie au vote');
expect(await maj(alice, 'idees/i1', { statut: 'fait' }), D, 'alice clôt un vote');
expect(await del(alice, 'idees/i1'), D, 'alice supprime une nouveauté');
expect(await setAt(admin, 'idees/i3', { titre: 'Export', texte: '', statut: 'vote' }), A, 'administrateur : publie au vote');
expect(await setAt(admin, 'idees/i4', { titre: 'x', texte: '', statut: 'gagné' }), D, 'statut inconnu');
expect(await list(alice, 'idees'), A, 'alice voit les nouveautés');
expect(await list(null, 'idees'), D, 'sans connexion : nouveautés');
expect(await setAt(alice, 'idees/i1/votes/alice', {}), A, 'alice vote');
expect(await setAt(alice, 'idees/i1/votes/alice', {}), D, 'alice vote deux fois');
expect(await setAt(alice, 'idees/i1/votes/bob', {}), D, 'alice vote à la place de bob');
expect(await setAt(alice, 'idees/i1/votes/alice2', {}), D, 'alice vote sous un faux identifiant');
expect(await setAt(bob, 'idees/i1/votes/bob', { poids: 100 }), D, 'bob vote pour cent');
expect(await setAt(alice, 'idees/i2/votes/alice', {}), D, 'vote sur une nouveauté déjà faite');
expect(await setAt(alice, 'idees/fantome/votes/alice', {}), D, 'vote sur une nouveauté inexistante');
expect(await compter(alice, '/idees/i1', 'votes'), A, 'alice voit le total des votes');
expect(await compter(null, '/idees/i1', 'votes'), D, 'sans connexion : total des votes');
expect(await del(bob, 'idees/i1/votes/alice'), D, 'bob retire le vote d\'alice');
expect(await del(alice, 'idees/i1/votes/alice'), A, 'alice retire son vote');
expect(await del(alice, I(alice) + '1'), A, 'alice supprime son idée');
// 9. Suivi et administrateurs (patch 13)
const ligne = (o = {}) => Object.assign({ jour: '2026-12-23', version: '0.2.2-beta', plateforme: 'android', cree: '2026-10' }, o);
expect(await set(alice, 'stats/alice_android', ligne()), A, 'alice : sa ligne de suivi');
expect(await set(alice, 'stats/alice_android', ligne({ jour: '2026-12-24' })), A, 'alice : le lendemain');
expect(await set(alice, 'stats/alice_android', ligne({ version: '0.2.2-beta-test160' })), A, 'alice : version de test');
expect(await set(alice, 'stats/bob_android', ligne()), D, 'alice fausse le suivi de bob');
expect(await set(alice, 'stats/alice_pc', ligne()), D, 'appareil et identifiant différents');
expect(await set(alice, 'stats/alice_montre', ligne({ plateforme: 'montre' })), D, 'appareil inventé');
expect(await set(alice, 'stats/alice_android', ligne({ email: 'x' })), D, 'champ en plus dans le suivi');
expect(await set(alice, 'stats/alice_android', ligne({ version: '<script>' })), D, 'code glissé dans la version');
expect(await set(alice, 'stats/alice_android', ligne({ jour: 'x'.repeat(5000) })), D, 'suivi trop gros');
expect(await get(alice, 'stats/bob_android'), D, 'alice lit le suivi de bob');
expect(await list(alice, 'stats'), D, 'alice lit tout le suivi');
expect(await list(admin, 'stats'), A, 'administrateur : lit le suivi');
expect(await del(bob, 'stats/alice_android'), D, 'bob efface le suivi d\'alice');
expect(await del(alice, 'stats/alice_android'), A, 'alice efface son suivi');
expect(await set(eve, 'stats/eve_pc', ligne({ plateforme: 'pc' })), A, '(eve est sur la liste)');
expect(await setAt(alice, 'administrateurs/' + alice.email, {}), D, 'alice s\'ajoute aux administrateurs');
expect(await setAt(admin, 'administrateurs/' + bob.email, { role: 'x' }), D, 'champ en plus dans un administrateur');
expect(await setAt(admin, 'administrateurs/' + bob.email, {}), A, 'propriétaire : nomme bob administrateur');
expect(await list(bob, 'stats'), A, 'bob, administrateur : lit le suivi');
expect(await list(bob, 'demandes'), A, 'bob, administrateur : lit les demandes d\'accès');
expect(await set(bob, 'allowlist/nouveau@example.invalid', { addedAt: 1 }), A, 'bob, administrateur : autorise quelqu\'un');
expect(await del(bob, 'allowlist/' + admin.email), D, 'bob, administrateur : retire le propriétaire de la liste d\'accès');
expect(await del(bob, 'allowlist/nouveau@example.invalid'), D, 'bob, administrateur : retire quelqu\'un de la liste');
expect(await del(admin, 'allowlist/nouveau@example.invalid'), A, 'propriétaire : retire quelqu\'un de la liste');
expect(await get(bob, 'users/alice/entries/e1'), D, 'bob, administrateur : ne lit pas les données d\'alice');
expect(await setAt(bob, 'administrateurs/' + alice.email, {}), D, 'bob, administrateur : en nomme un autre');
expect(await list(bob, 'administrateurs'), D, 'bob, administrateur : liste les administrateurs');
expect(await set(bob, 'admins/bob', { ok: true }), D, 'bob, administrateur : se nomme propriétaire');
expect(await del(bob, 'admins/admin'), D, 'bob, administrateur : retire le propriétaire');
expect(await set(admin, 'admins/bob', { ok: true }), D, 'même le propriétaire ne crée pas de propriétaire depuis l\'appli');
expect(await list({ uid: 'bob', email: bob.email, verified: false }, 'stats'), D, 'administrateur, email non vérifié');
expect(await del(admin, 'administrateurs/' + bob.email), A, 'propriétaire : retire bob');
expect(await list(bob, 'stats'), D, 'bob n\'est plus administrateur');
// 10. « Un problème ? » (patch 15)
const Q = u => 'problemes/' + u.uid + '_' + JOUR + '_', pb = (u, o = {}) => Object.assign({ uid: u.uid, texte: 'Rien ne se passe', version: '0.2.3-beta', plateforme: 'android' }, o);
// « Réglé » : heure du serveur dans `regle`, email retiré, comme dans l'appli. `o` = ce qu'un pirate y ajouterait.
const regler = (u, p, o = {}, masque = ['email']) => req(u, 'POST', ':commit', { writes: [{ update: { name: NOM(p), fields: fields(o) }, updateMask: { fieldPaths: masque.concat(Object.keys(o)) }, updateTransforms: [{ fieldPath: 'regle', setToServerValue: 'REQUEST_TIME' }] }] });
expect(await setAt(alice, Q(alice) + '1', pb(alice)), A, 'alice signale un problème, sans email');
expect(await setAt(alice, Q(alice) + '2', pb(alice, { email: alice.email })), A, 'alice signale un problème et veut une réponse');
expect(await setAt(alice, Q(alice) + '3', pb(alice, { email: bob.email })), D, 'problème avec l\'email de bob (lui faire écrire)');
expect(await setAt(alice, Q(alice) + '1', pb(alice, { texte: 'autre' })), D, 'alice réécrit un message envoyé');
expect(await setAt(alice, Q(alice) + '4', pb(alice)), D, 'quatrième message du jour (inonder)');
expect(await setAt(alice, 'problemes/alice_' + (JOUR - 1) + '_1', pb(alice)), D, 'message daté d\'un autre jour (inonder)');
expect(await setAt(alice, 'problemes/libre', pb(alice)), D, 'message : identifiant libre');
expect(await setAt(alice, Q(bob) + '1', pb(bob)), D, 'message à la place de bob');
expect(await setAt(alice, Q(alice) + '3', pb(bob)), D, 'message au nom de bob');
expect(await setAt(alice, Q(alice) + '3', pb(alice, { texte: 'x'.repeat(501) })), D, 'message trop long');
expect(await setAt(alice, Q(alice) + '3', pb(alice, { texte: '' })), D, 'message vide');
expect(await setAt(alice, Q(alice) + '3', pb(alice, { version: '<script>' })), D, 'code glissé dans la version d\'un message');
expect(await setAt(alice, Q(alice) + '3', pb(alice, { plateforme: 'montre' })), D, 'message : appareil inventé');
expect(await setAt(alice, Q(alice) + '3', pb(alice, { regle: 1 })), D, 'message déjà « réglé »');
expect(await set(alice, Q(alice) + '3', pb(alice, { at: 1 })), D, 'date de message falsifiée');
expect(await setAt(mallory, Q(mallory) + '1', pb(mallory)), D, 'message sans email vérifié');
expect(await setAt(null, 'problemes/x_' + JOUR + '_1', pb({ uid: 'x' })), D, 'message sans connexion');
expect(await get(eve, Q(alice) + '2'), D, 'eve lit le message d\'alice');
expect(await list(eve, 'problemes'), D, 'eve liste tous les messages');
expect(await chercher(eve, 'problemes', 'uid', 'alice'), D, 'eve cherche les messages d\'alice');
expect(await chercher(alice, 'problemes', 'uid', 'alice'), A, 'alice revoit ses messages');
expect(await regler(alice, Q(alice) + '2'), D, 'alice marque son message « réglé »');
expect(await del(eve, Q(alice) + '2'), D, 'eve supprime le message d\'alice');
expect(await list(admin, 'problemes'), A, 'administrateur : lit les messages');
expect(await regler(admin, Q(alice) + '2', { texte: 'changé' }), D, 'administrateur : ne réécrit pas un message');
expect(await regler(admin, Q(alice) + '2', {}, []), D, 'administrateur : « réglé » sans retirer l\'email');
expect(await regler(admin, Q(alice) + '2'), A, 'administrateur : « réglé », email retiré');
expect(await regler(admin, Q(alice) + '1'), A, 'administrateur : « réglé », sans email au départ');
expect(await del(admin, Q(alice) + '1'), A, 'administrateur : supprime un message');
expect(await del(alice, Q(alice) + '2'), A, 'alice supprime son message');
// 11. Supprimer son compte (patch 15) : chacun ne retire que lui-même
const zoe = { uid: 'zoe', email: 'zoe@example.invalid' };
await set('owner', 'allowlist/' + zoe.email, { addedAt: 1 }); await set('owner', 'administrateurs/' + zoe.email, { at: 1 });
await set('owner', 'users/zoe/entries/e1', { label: 'x', amount: 1 }); await set('owner', 'users/zoe/meta/settings', { pro: false });
expect(await del(eve, 'allowlist/' + zoe.email), D, 'eve retire zoé de la liste d\'accès');
expect(await del({ uid: 'faux', email: zoe.email, verified: false }, 'allowlist/' + zoe.email), D, 'email de zoé non vérifié : retirer son accès');
expect(await del(eve, 'administrateurs/' + zoe.email), D, 'eve retire zoé des administrateurs');
expect(await del(eve, 'users/zoe/meta/settings'), D, 'eve efface les réglages de zoé');
expect(await del(zoe, 'users/zoe/entries/e1'), A, 'zoé efface ses opérations');
expect(await del(zoe, 'users/zoe/meta/settings'), A, 'zoé efface ses réglages');
expect(await del(zoe, 'demandes/' + zoe.email), A, 'zoé retire sa demande, même absente');
expect(await del(zoe, 'administrateurs/' + zoe.email), A, 'zoé quitte les administrateurs');
expect(await del(zoe, 'allowlist/' + zoe.email), A, 'zoé retire son adresse de la liste');
expect(await set(zoe, 'users/zoe/entries/e2', { label: 'x', amount: 1 }), D, 'compte supprimé : un autre appareil encore ouvert ne réécrit rien');
expect(await set(zoe, 'allowlist/' + zoe.email, { addedAt: 1 }), D, 'zoé se remet toute seule sur la liste');
expect(await del(admin, 'admins/admin'), D, 'le propriétaire ne se retire pas depuis l\'appli');
// 12. Chemins inconnus : tout est refusé par défaut
expect(await set(alice, 'secrets/x', { a: 1 }), D, 'collection inconnue à la racine');
expect(await get(alice, 'users/bob'), D, 'document parent users/bob (règle {document=**} : couvre aussi users/{uid})');

console.log(fails ? '✗ ' + fails + ' faille(s) sur ' + n + ' tentatives' : '✓ ' + n + ' tentatives, toutes bloquées ou permises comme prévu');
process.exit(fails ? 1 : 0);
