// Idées et suivi (patch 13), calculs sans navigateur ni serveur : node tests/commu.mjs (textes fictifs)
import { register } from 'node:module';
// firebase/firestore n'est pas utilisé par les calculs : remplacé par un module vide.
register('data:text/javascript,' + encodeURIComponent(`export async function load(u, c, n) { return u === 'vide:' ? { format: 'module', shortCircuit: true, source: ${JSON.stringify(['collection', 'doc', 'query', 'where', 'onSnapshot', 'setDoc', 'deleteDoc', 'deleteField', 'updateDoc', 'getDoc', 'getDocs', 'getCountFromServer', 'serverTimestamp', 'writeBatch'].map(k => 'export const ' + k + ' = null;').join(''))} } : n(u, c); } export async function resolve(s, c, n) { return s === 'firebase/firestore' ? { url: 'vide:', shortCircuit: true } : n(s, c); }`));
const { regrouper, resume, telechargements, idJour, cmpVersion } = await import('../src/commu.js');
let ok = 0, ko = 0;
const eq = (a, b, msg) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) ok++; else { ko++; console.log('ÉCHEC', msg, '\n  obtenu  ' + x + '\n  attendu ' + y); } };
const I = (id, texte, t) => ({ id, texte, t });
const G = regrouper([I('a', 'Un widget pour l\'écran d\'accueil', 3), I('b', 'Exporter en PDF', 1), I('c', 'widgets sur l\'écran', 2), I('d', 'Export PDF du mois', 4), I('e', 'Mode paysage', 5), I('f', '???', 6)]);
eq(G.map(g => g.map(x => x.id)), [['b', 'd'], ['c', 'a'], ['e'], ['f']], 'idées proches ensemble, les plus demandées d\'abord');
eq(regrouper([]), [], 'aucune idée');
eq(regrouper([I('a', 'budget voiture', 1), I('b', 'voiture électrique et recharge maison', 2), I('c', 'budget maison', 3)]).length, 1, 'une idée peut en relier deux');
const R = [['u1_android', '2026-12-23', '0.2.2-beta', 'android', '2026-10'], ['u1_pc', '2026-12-20', '0.2.2-beta', 'pc', '2026-10'], ['u2_pc', '2026-12-10', '0.2.1-beta', 'pc', '2026-12'], ['u_3_iphone', '2026-10-01', '0.1.9-beta', 'iphone', '2026-08'], ['u4_pc', 'hier', 'x', 'pc', ''], ['u5_android', '2026-12-23', '0.2.2-beta', 'pc', '2026-12']].map(([id, jour, version, plateforme, cree]) => ({ id, jour, version, plateforme, cree }));
const S = resume(R, '2026-12-23');
eq([S.total, S.sem, S.mois30], [3, 1, 2], 'une personne avec deux appareils compte une fois ; lignes abîmées ignorées');
eq(S.versions, [['0.2.2-beta', 2], ['0.2.1-beta', 1]], 'versions encore utilisées, la plus récente d\'abord');
eq(S.appareils, [['pc', 2], ['android', 1]], 'appareils');
eq(S.nouveaux, [['2026-07', 0], ['2026-08', 1], ['2026-09', 0], ['2026-10', 1], ['2026-11', 0], ['2026-12', 1]], 'nouveaux comptes par mois');
eq(resume(R, '2027-01-02').nouveaux.map(x => x[0]), ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'], 'passage d\'année');
eq(telechargements([{ tag_name: 'v0.2.1-beta', assets: [{ name: 'P-Flow-0.2.1-beta.apk', download_count: 7 }, { name: 'x.txt', download_count: 99 }] }, { tag_name: 'v0.1.9-beta', assets: [{ name: 'Pofly-0.1.9-beta.apk', download_count: '3' }] }, { tag_name: 'apk-test', assets: [{ name: 't.apk', download_count: 50 }] }, { tag_name: 'v<b>', assets: [] }, null]), [['0.2.1-beta', 7], ['0.1.9-beta', 3]], 'téléchargements : seulement les versions publiées');
eq(telechargements({ message: 'limite' }), [], 'réponse inattendue de GitHub');
eq(['0.10.0', '0.9.1', '0.9.0-beta'].sort(cmpVersion), ['0.9.0-beta', '0.9.1', '0.10.0'], 'ordre des versions');
eq(idJour('u', 86400000 * 3 + 5, 2), 'u_3_2', 'identifiant du jour, comme dans les règles');
console.log(ko ? ko + ' échec(s), ' + ok + ' réussies' : ok + ' vérifications des idées et du suivi réussies');
process.exit(ko ? 1 : 0);
