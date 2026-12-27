// Calcul du foyer (patch 13), sans navigateur : node tests/foyer.mjs
import { normFoyer, nomPropre, tauxPropre, parDefaut, presents, repartir, partsMois, partsTotal } from '../src/foyer.js';
let ok = 0, ko = 0;
const eq = (a, b, msg) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) ok++; else { ko++; console.log('ÉCHEC', msg, '\n  obtenu  ' + x + '\n  attendu ' + y); } };
const COUL = ['bleu', 'rose', 'turquoise'], sum = (P, k) => Math.round(P.reduce((a, p) => a + p[k], 0) * 100) / 100;

// Au centime près, quel que soit le nombre de personnes.
eq(repartir(100, [1, 1, 1]), [33.33, 33.33, 33.34], 'un tiers chacun');
eq(repartir(0.01, [1, 1]), [0.01, 0], 'un centime à deux');
eq(repartir(900, [2000, 1000]), [600, 300], 'selon les revenus');
eq(repartir(50, [0, 0]), [25, 25], 'aucun revenu : parts égales');
eq(repartir(90, [3, 0]), [90, 0], 'un seul revenu : il prend tout');
eq(repartir(-30, [1, 1]), [-15, -15], 'épargne reprise');

const L = [{ t: 'rev', a: 1890, qui: 'c', u: 400.68 }, { t: 'rev', a: 1780, qui: 'a' }, { t: 'dep', a: 1404.5, qui: '' }, { t: 'dep', a: 156.1, qui: 'c' }, { t: 'dep', a: 216.5, qui: 'a' },
  { t: 'ep', a: 100, qui: '' }, { t: 'ep', a: 100, qui: 'c' }, { t: 'ep', a: 150, qui: 'a' }];
const E = partsMois(['c', 'a'], 'egal', L, 400.68);
eq(E.map(p => [p.nets, p.commun, p.perso, p.ep, p.reste, p.part]), [[1489.32, 702.25, 156.1, 150, 480.97, 0.5], [1780, 702.25, 216.5, 200, 661.25, 0.5]], 'parts égales (chiffres des images validées)');
const V = partsMois(['c', 'a'], 'revenus', L, 400.68);
eq([sum(V, 'reste'), sum(V, 'commun'), sum(V, 'ep')], [1142.22, 1404.5, 350], 'selon les revenus : le total ne change pas');
eq(V[0].commun < V[1].commun, true, 'qui gagne plus paie plus');
// URSSAF réellement payée : suit l'estimation ; deux auto-entrepreneurs ; payée sans chiffre d'affaires noté.
eq(partsMois(['c', 'a'], 'egal', [{ t: 'rev', a: 1000, qui: 'c', u: 200 }, { t: 'rev', a: 1000, qui: 'a', u: 100 }], 330).map(p => p.nets), [780, 890], 'URSSAF payée répartie');
eq(partsMois(['c', 'a'], 'egal', [], 100).map(p => p.reste), [-50, -50], 'URSSAF sans revenu noté : commune');
// Revenu commun (CAF), personne inconnue comptée en commun, revenus négatifs impossibles.
eq(partsMois(['c', 'a'], 'egal', [{ t: 'rev', a: 300, qui: '' }], 0).map(p => p.nets), [150, 150], 'revenu commun');
eq(partsMois(['c', 'a'], 'egal', [{ t: 'dep', a: 10, qui: 'parti' }], 0).map(p => p.commun), [5, 5], 'personne inconnue : commun');
// Mille mois au hasard : la somme des parts est toujours le reste du foyer, au centime.
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let bad = 0;
for (let k = 0; k < 1000; k++) {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, 2 + Math.floor(rnd() * 5)), who = () => (rnd() < 0.4 ? '' : ids[Math.floor(rnd() * ids.length)]);
  const ls = Array.from({ length: 1 + Math.floor(rnd() * 30) }, () => { const t = ['rev', 'dep', 'dep', 'ep'][Math.floor(rnd() * 4)], a = Math.round(rnd() * 200000) / 100 * (t === 'ep' && rnd() < 0.3 ? -1 : 1); return { t, a, qui: who(), u: t === 'rev' && rnd() < 0.5 ? a * 0.2198 : 0 }; });
  const tot = f => Math.round(ls.filter(l => l.t === f).reduce((s, l) => s + l.a, 0) * 100) / 100, u = Math.round(rnd() * 50000) / 100;
  const P = partsMois(ids, rnd() < 0.5 ? 'egal' : 'revenus', ls, u);
  if (Math.abs(sum(P, 'reste') - (tot('rev') - u - tot('dep') - tot('ep'))) > 0.005) bad++;
}
eq(bad, 0, 'somme des parts = reste du foyer (1000 mois au hasard)');
eq(partsTotal([E, E]).map(p => p.reste), [961.94, 1322.5], 'cumul de l\'année');

// Réglage abîmé ou piégé.
eq(normFoyer(null, COUL), { partage: 'egal', membres: [] }, 'rien');
eq(normFoyer({ partage: 'x', membres: [{ nom: 'A' }] }, COUL), { partage: 'egal', membres: [] }, 'liste au lieu d\'un objet');
const N = normFoyer(JSON.parse('{"partage":"revenus","membres":{"b":{"nom":"  Bo\\u202e  b ","couleur":"or","createdAt":2},"a":{"nom":"Ana","couleur":"rose","pro":true,"taux":{"2026":21.2,"x":3,"2027":-1},"createdAt":1},"commun":{"nom":"X"},"__proto__":{"nom":"Y"},"c":{"nom":" "},"d":null}}'), COUL);
eq([N.partage, N.membres.map(m => [m.id, m.nom, m.couleur, m.pro, m.taux])], ['revenus', [['a', 'Ana', 'rose', true, { 2026: 21.2 }], ['b', 'Bo b', 'bleu', false, {}]]], 'réglage nettoyé, dans l\'ordre d\'ajout');
eq(nomPropre('x'.repeat(99)).length, 24, 'nom raccourci');
eq([tauxPropre({ taux: {} }, 2026), tauxPropre({ taux: { 2025: 12, 2027: 22 } }, 2026), tauxPropre({ taux: { 2027: 22 } }, 2026)], [null, 12, 22], 'taux propre repris de l\'année d\'avant');

// Revenu sans « Qui ? » : le passé ne change jamais de nom quand quelqu'un arrive, part, revient ou change de profil.
const P0 = [{ id: 'a', pro: true, off: false, retire: 0, retour: 0, proFin: 0 }, { id: 'b', pro: false, off: false, retire: 0, retour: 0, proFin: 0 }];
const avec = (i, o) => P0.map((m, k) => (k === i ? Object.assign({}, m, o) : m)), qui = (M, c, u) => parDefaut(M, c, u);
eq([qui(P0, 5, true), qui(P0, 5, false), qui([], 5, true)], ['a', 'a', ''], 'la première personne');
eq([qui(avec(0, { off: true, retire: 10 }), 5, true), qui(avec(0, { off: true, retire: 10 }), 12, true)], ['a', 'b'], 'partie : ses revenus d\'avant restent à elle');
eq([5, 12, 25].map(c => qui(avec(0, { retire: 10, retour: 20 }), c, false)), ['a', 'b', 'a'], 'revenue : son absence reste à l\'autre');
eq([5, 12, 25].map(c => qui(avec(0, { retire: 10, retour: 10 }), c, false)), ['a', 'a', 'a'], 'retrait annulé : comme avant');
const P1 = avec(0, { pro: false, proFin: 10 }); P1[1] = Object.assign({}, P1[1], { pro: true });
eq([qui(P1, 5, true), qui(P1, 12, true), qui(P1, 12, false)], ['a', 'b', 'a'], 'plus auto-entrepreneur : son chiffre d\'affaires d\'avant reste à elle');

// Relecture d'avant la 0.2.2 : devenir auto-entrepreneur ne prend pas les revenus d'avant de l'autre.
const P2 = [{ id: 'a', pro: true, proDebut: 10 }, { id: 'b', pro: true }];
eq([qui(P2, 5, true), qui(P2, 12, true), qui(P2, 5, false)], ['b', 'a', 'a'], 'devenue auto-entrepreneur : le chiffre d\'affaires d\'avant reste à l\'autre');
const P3 = [{ id: 'a', pro: true, proFin: 10, proDebut: 20 }, { id: 'b', pro: true }], P4 = [{ id: 'a', pro: false, proDebut: 10, proFin: 20 }, { id: 'b', pro: true }];
eq([5, 15, 25].map(c => qui(P3, c, true)), ['a', 'b', 'a'], 'arrêtée puis reprise');
eq([5, 15, 25].map(c => qui(P4, c, true)), ['b', 'a', 'b'], 'commencée puis arrêtée');
eq(normFoyer({ membres: { a: { nom: 'A', proDebut: 7 } } }, COUL).membres[0].proDebut, 7, 'date gardée à la lecture');

// Personnes présentes à une date (patch 17, « Entre vous ») : ajoutée le 50, partie le 80, revenue le 90
const G = normFoyer({ membres: { a: { nom: 'A', createdAt: 1 }, b: { nom: 'B', createdAt: 2 }, s: { nom: 'S', createdAt: 50 }, p: { nom: 'P', createdAt: 3, off: true, retire: 80 }, r: { nom: 'R', createdAt: 4, retire: 80, retour: 90 } } }, COUL).membres;
eq([10, 60, 85, 95].map(c => presents(G, c).join('')), ['abpr', 'abprs', 'abs', 'abrs'], 'présents à une date'); eq(presents(G, 0), [], 'personne encore');

console.log(ko ? ko + ' échec(s), ' + ok + ' réussies' : ok + ' vérifications du foyer réussies');
process.exit(ko ? 1 : 0);
