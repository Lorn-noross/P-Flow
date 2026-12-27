// Qui doit combien à qui (src/avances.js). node tests/avances.mjs (aussi lancé par tests/run.mjs)
import { avanceOk, rembOk, payeur, avecPalier, dernierRemb, regle, depuisMois, virements, quittes } from '../src/avances.js';
let ko = 0, n = 0; const J = JSON.stringify, ok = (a, b, t) => { n++; if (J(a) !== J(b)) { ko++; console.log('✗ ' + t + ' : ' + J(a) + ' au lieu de ' + J(b)); } };
const T = '2026-10-22', at = d => Date.parse(d + 'T12:00:00Z'), op = (date, amount, membre, poids, note) => ({ date, amount, membre, at: at(note || date), poids });
const E = { a: 0.5, b: 0.5 };
// Ce qui est lu n'est jamais cru sur parole
ok([avanceOk({ membre: 'a', mois: '2026-10' }), avanceOk({ membre: 'a' }), avanceOk({ membre: '<b>', mois: '2026-10' }), avanceOk({ paliers: [] }), avanceOk({ paliers: [{ des: '2026-13', membre: 'a' }] }), avanceOk(null)], [true, false, false, false, false, false], 'avance abîmée refusée');
ok([rembOk({ date: T, lignes: [{ de: 'a', a: 'b', montant: 3 }] }), rembOk({ date: T, lignes: [] }), rembOk({ date: T, lignes: [{ de: 'a', a: 'b', montant: -3 }] }), rembOk({ date: 'x', lignes: [{ de: 'a', a: 'b', montant: 3 }] })], [true, false, false, false], 'remboursement abîmé refusé');
// Qui paie
ok(payeur({ membre: 'commun', mois: '2026-10' }, '2026-10'), null, 'argent commun'); ok(payeur({ membre: 'a', mois: '2026-10', createdAt: 5 }, '2026-10'), { membre: 'a', at: 5 }, 'opération');
const F = { paliers: [{ des: '2026-08', membre: 'a', at: 1 }, { des: '2026-10', membre: 'b', at: 2 }] };
ok([payeur(F, '2026-07'), payeur(F, '2026-09').membre, payeur(F, '2026-12').membre], [null, 'a', 'b'], 'fixe : le passé garde sa personne');
ok(avecPalier(F, '2026-10', 'commun', 3).map(p => p.des + p.membre), ['2026-08a', '2026-10commun'], 'palier du même mois remplacé'); ok(payeur({ paliers: avecPalier(F, '2026-10', 'commun', 3) }, '2026-11'), null, 'fin de l\'avance');
// Quittes
let Q = quittes([op('2026-10-03', 100, 'a', E), op('2026-10-09', 40, 'b', E)], null, T);
ok(Q.du, [{ de: 'b', a: 'a', montant: 30 }], 'à deux, parts égales'); ok(Q.gens, [{ id: 'a', paye: 100, part: 70 }, { id: 'b', paye: 40, part: 70 }], 'payé et part de chacun');
ok(quittes([op('2026-10-03', 100, 'a', { a: 0.75, b: 0.25 })], null, T).du, [{ de: 'b', a: 'a', montant: 25 }], 'selon les revenus');
ok(quittes([op('2026-10-03', 10, 'a', { a: 1, b: 1, c: 1 })], null, T).du, [{ de: 'c', a: 'a', montant: 3.34 }, { de: 'b', a: 'a', montant: 3.33 }], 'à trois : au centime, le total est juste');
ok(quittes([op('2026-10-30', 100, 'a', E)], null, T).du, [], 'pas encore passée : pas comptée'); ok(quittes([op('2026-10-03', 50, 'a', E), op('2026-10-04', 50, 'b', E)], null, T).du, [], 'quittes');
// Remboursé
const R = { date: '2026-10-10', createdAt: at('2026-10-10'), lignes: [{ de: 'b', a: 'a', montant: 30 }] };
Q = quittes([op('2026-10-03', 100, 'a', E), op('2026-10-12', 20, 'a', E), op('2026-10-05', 8, 'b', E, '2026-10-11')], R, T);
ok(Q.ops.map(o => o.amount), [20, 8], 'après « C\'est remboursé » : la suite, et une dépense d\'avant notée après'); ok(Q.du, [{ de: 'b', a: 'a', montant: 6 }], 'nouveau compte');
ok(regle(op('2026-10-20', 9, 'a', E, '2026-10-09'), R), false, 'notée d\'avance pour plus tard : pas réglée');
ok(dernierRemb([{ date: '2026-09-30', createdAt: 9, lignes: R.lignes }, R, { date: '2027-01-01', lignes: [] }]).date, '2026-10-10', 'dernier remboursement valable'); ok(dernierRemb([]), null, 'aucun');
ok(depuisMois([{ membre: 'a', mois: '2026-03', createdAt: at('2026-03-01') }, { membre: 'a', mois: '2026-11', createdAt: 1 }], R), '2026-10', 'réglé : on repart du mois du remboursement'); ok(depuisMois([{ membre: 'a', mois: '2025-06', createdAt: 1 }], null), '2025-06', 'jamais réglé : depuis la première avance'); ok(depuisMois([], null), null, 'rien');
// Le moins de virements possible, et le total tombe toujours juste
ok(virements([['a', 50], ['b', -20], ['c', -30]]), [{ de: 'c', a: 'a', montant: 30 }, { de: 'b', a: 'a', montant: 20 }], 'trois personnes');
let g = 7; const h = k => (g = (g * 16807) % 2147483647) % k;
for (let i = 0; i < 400; i++) {
  const ids = 'abcdef'.slice(0, 2 + h(5)).split(''), L = Array.from({ length: 1 + h(20) }, () => op('2026-10-0' + (1 + h(9)), (1 + h(30000)) / 100, ids[h(ids.length)], Object.fromEntries(ids.map(x => [x, h(100)])))), q = quittes(L, null, T), s = new Map(q.gens.map(x => [x.id, Math.round((x.paye - x.part) * 100)]));
  for (const d of q.du) { s.set(d.de, s.get(d.de) + Math.round(d.montant * 100)); s.set(d.a, s.get(d.a) - Math.round(d.montant * 100)); }
  ok([...s.values()].every(v => v === 0) && q.du.length < ids.length && q.du.every(d => d.montant > 0), true, 'essai ' + i + ' : tout le monde est quitte');
}
console.log(ko ? '✗ Entre vous : ' + ko + ' échec(s)' : '✓ Entre vous (calcul) : ' + n + ' vérifications réussies'); process.exit(ko ? 1 : 0);
