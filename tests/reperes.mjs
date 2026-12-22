// Patch 12 : calculs seuls de src/reperes.js (repères, teintes du calendrier, couleurs de l'anneau, but d'épargne).
// node tests/reperes.mjs
import { calculeReperes, choisitRepere, niveaux, couleursAnneau, parMois } from '../src/reperes.js';
let n = 0, ko = 0;
const ok = (c, t) => { n++; if (!c) { ko++; console.log('✗ ' + t); } };
const m = (net, logement = 0, credits = 0) => ({ net, logement, credits });
const R = (l, e = null) => Object.fromEntries(calculeReperes(l, e).map(r => [r.k, r]));

let r = R([m(2000, 600), m(1000, 600), m(3000, 600)]);
ok(Math.abs(r.logement.v - 0.3) < 1e-9 && r.logement.ok && !r.credits && !r.precaution, 'logement : 1 800 sur 6 000 = 30 %, rien d\'autre');
ok(!R([m(1000, 340)]).logement.ok && R([m(1000, 333.3)]).logement.ok, 'logement : 34 % au-dessus, 33 % dedans');
ok(R([m(1000, 0, 350)]).credits.ok && !R([m(1000, 0, 360)]).credits.ok, 'crédits : 35 % dedans, 36 % au-dessus');
ok(R([m(1000), m(2000)], 3000).precaution.v === 2 && R([m(1000)], 1999).precaution.ok === false, 'épargne : 3 000 € pour 1 500 € par mois = 2 mois');
ok(R([m(1000)], 90000).precaution.pct === 100 && R([m(100, 900)]).logement.pct === 100, 'barres : jamais plus de 100 %');
ok(calculeReperes([], 500).length === 0 && calculeReperes([m(0, 100)], 500).length === 0 && calculeReperes([m(-5, 100)], 500).length === 0, 'aucun revenu : aucun repère');
ok(!R([m(1000)], 0).precaution && !R([m(1000)], null).precaution, 'pas d\'épargne : pas de repère');
const L = calculeReperes([m(1000, 200, 100)], 5000), H = calculeReperes([m(1000, 200, 500)], 5000);
ok(choisitRepere(H, 1).k === 'credits' && new Set([1, 2, 3].map(t => choisitRepere(L, t).k)).size === 3 && choisitRepere([], 4) === null, 'un seul repère : celui qui sort, sinon chacun son tour');

let q = niveaux([13, 18, 28, 30, 35, 46, 57, 58, 64, 95, 110, 139, 194, 620]);
ok(q(13) === 1 && q(620) === 4 && q(194) === 4 && q(57) === 2 + (q(57) > 2) && q(0) === 0, 'calendrier : quatre teintes, 0 = rien');
ok([13, 18, 28, 30, 35, 46, 57, 58, 64, 95, 110, 139, 194, 620].every((x, i, a) => !i || q(x) >= q(a[i - 1])), 'calendrier : toujours plus foncé quand on dépense plus');
ok(niveaux([50])(50) === 4 && niveaux([])(5) === 0, 'calendrier : un seul jour, ou aucun');

const CATS = ['logement', 'energie', 'courses', 'transport', 'abonnements', 'assurances', 'sante', 'loisirs', 'achats', 'famille', 'banque', 'impots', 'pro'];
let pires = 0;
for (let i = 0; i < 4000; i++) {
  const t = CATS.map(c => [Math.sin(i * 7.3 + c.length * 3.1 + CATS.indexOf(c) * 12.9) * 43758.5 % 1, c]).sort((a, b) => a[0] - b[0]).slice(0, 6).map(x => x[1]);
  if (new Set(Object.values(couleursAnneau(t))).size !== 6) pires++;
}
ok(pires === 0, 'anneau : six parts, six couleurs différentes (4 000 tirages)');
const c1 = couleursAnneau(['logement', 'assurances', 'courses']), c2 = couleursAnneau(['courses', 'abonnements', 'assurances', 'logement']);
ok(c1.logement === c2.logement && c1.courses === c2.courses && c2.abonnements === 7 && c2.assurances !== 7, 'anneau : les catégories courantes gardent leur couleur');

ok(JSON.stringify(parMois(900, 1500, '2026-10', '2027-06')) === '{"n":8,"par":75}', 'but : 600 € en 8 mois = 75 €');
ok(parMois(0, 100, '2026-10', '2027-01').par === 34 && parMois(0, 0.3, '2026-10', '2026-11').par === 1, 'but : arrondi au-dessus, pour y arriver');
ok(parMois(900, 1500, '2026-10', '2026-10').n === 0 && parMois(900, 1500, '2026-10', '2026-10').par === 600, 'but : ce mois-ci, tout le reste');
ok(!parMois(900, 1500, '2026-10', '2026-09') && !parMois(900, 1500, '2026-10', null) && !parMois(1500, 1500, '2026-10', '2027-01'), 'but : date passée, sans date ou atteint = rien');
console.log(ko ? '✗ ' + ko + ' échec(s) sur ' + n : '✓ ' + n + ' vérifications réussies');
process.exit(ko ? 1 : 0);
