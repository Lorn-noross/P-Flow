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
expect(await del(eve, 'demandes/' + eve.email), D, 'eve supprime une demande');
expect(await get(alice, 'demandes/' + eve.email), D, 'alice lit la demande d\'eve');
// 6. L'administrateur fait son travail
expect(await list(admin, 'demandes'), A, 'administrateur : lit les demandes');
expect(await set(admin, 'allowlist/' + eve.email, { addedAt: 1 }), A, 'administrateur : ajoute à la liste');
expect(await del(admin, 'demandes/' + eve.email), A, 'administrateur : retire la demande');
expect(await get(admin, 'users/bob/entries/e1'), D, 'administrateur : ne lit pas les données de bob');
// 7. Chemins inconnus : tout est refusé par défaut
expect(await set(alice, 'secrets/x', { a: 1 }), D, 'collection inconnue à la racine');
expect(await get(alice, 'users/bob'), D, 'document parent users/bob (règle {document=**} : couvre aussi users/{uid})');

console.log(fails ? '✗ ' + fails + ' faille(s) sur ' + n + ' tentatives' : '✓ ' + n + ' tentatives, toutes bloquées ou permises comme prévu');
process.exit(fails ? 1 : 0);
