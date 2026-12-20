// Patch 10 : échéancier des dettes, calcul seul (montants fictifs). node tests/dettes.mjs
import { detteOk, versementOk, mensAt, mensPour, echeancier, resteAu, payeAu, DETTE_MAX } from '../src/dettes.js';
let ok = 0; const bad = [];
const eq = (a, b, m) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else bad.push(m + ' : ' + JSON.stringify(a) + ' au lieu de ' + JSON.stringify(b)); };
const D = o => Object.assign({ id: 'd', label: 'Crédit', total: 3600, mensualite: 150, start: '2025-09', jour: 5, createdAt: 1 }, o);
const V = (date, montant, o) => Object.assign({ id: 'v' + date + montant, dette: 'd', date, montant, createdAt: 1 }, o);
const sum = e => Math.round(e.lignes.concat(e.vers).reduce((a, x) => a + x.amount, 0) * 100) / 100;

let e = echeancier(D(), []);
eq([e.lignes.length, e.lignes[0].date, e.fin, sum(e)], [24, '2025-09-05', '2027-08-05', 3600], '3 600 € à 150 € : 24 mois');
eq([resteAu(D(), e, '2026-03-04'), resteAu(D(), e, '2026-03-05'), payeAu(e, '2026-03-15')], [2700, 2550, 1050], 'reste avant et le jour de la mensualité');
eq(resteAu(D(), e, '2027-08-05'), 0, 'reste nul à la fin');
// Dernière mensualité plus petite, jour 31, année bissextile.
e = echeancier(D({ total: 1000, mensualite: 300, start: '2028-01', jour: 31 }), []);
eq(e.lignes.map(l => [l.date, l.amount]), [['2028-01-31', 300], ['2028-02-29', 300], ['2028-03-31', 300], ['2028-04-30', 100]], 'fin de mois et dernière mensualité');
eq(echeancier(D({ jour: undefined, total: 100 }), []).lignes[0].date, '2025-09-01', 'sans jour : le 1er');
eq(echeancier(D({ total: 100 }), []).lignes.map(l => l.amount), [100], 'mensualité plus grande que le total : une fois le total');
// Remboursement en plus : la dette finit plus tôt, la mensualité ne change pas, le total payé reste exact.
e = echeancier(D(), [V('2026-03-10', 600)]);
eq([e.lignes.length, e.fin, sum(e), e.lignes.every(l => l.amount === 150)], [20, '2027-04-05', 3600, true], '600 € en plus : 4 mois de moins');
eq(echeancier(D(), [V('2026-03-10', 600)]).lignes.filter(l => l.date < '2026-03-10'), echeancier(D(), []).lignes.filter(l => l.date < '2026-03-10'), 'remboursement en plus : le passé ne bouge pas');
e = echeancier(D(), [V('2026-03-05', 2700)]);
eq([e.lignes.length, e.fin, sum(e)], [6, '2026-03-05', 3600], 'tout remboursé le jour de la mensualité : elle ne compte plus');
e = echeancier(D({ total: 300 }), [V('2025-08-01', 1000)]);
eq([e.lignes.length, e.vers[0].amount, sum(e)], [0, 300, 300], 'remboursement plus grand que la dette : limité au reste');
eq(echeancier(D(), [V('2026-03-10', 600, { dette: 'autre' })]).vers.length, 0, 'remboursement d\'une autre dette ignoré');
// Mensualité changée en cours de route : les mois d'avant gardent l'ancienne.
const P = D({ paliers: [{ des: '2026-03', mensualite: 300 }] });
e = echeancier(P, []);
eq([mensAt(P, '2026-02'), mensAt(P, '2026-03'), e.lignes[5].amount, e.lignes[6].amount, e.lignes.length, sum(e)], [150, 300, 150, 300, 15, 3600], 'mensualité changée en mars');
eq(mensAt(D({ paliers: [{ des: '2026-06', mensualite: 50 }, { des: '2026-03', mensualite: 300 }] }), '2026-07'), 50, 'paliers dans le désordre');
// Close à la main : plus rien après, rien d'effacé avant.
const C = D({ soldee: '2026-03-15' });
e = echeancier(C, []);
eq([e.lignes.length, e.fin, resteAu(C, e, '2026-03-14'), resteAu(C, e, '2026-03-15'), payeAu(e, '2030-01-01')], [7, '2026-03-15', 2550, 0, 1050], 'close le 15 mars');
// Close à la main avec un remboursement prévu plus tard : il ne compte plus ; il revient si la dette est reprise.
e = echeancier(C, [V('2026-03-15', 100), V('2026-04-10', 500)]);
eq([e.vers.map(v => v.date), e.fin, resteAu(C, e, '2026-04-10')], [['2026-03-15'], '2026-03-15', 0], 'close : remboursement prévu après ignoré');
eq(echeancier(D({ soldee: null }), [V('2026-04-10', 500)]).vers.length, 1, 'reprise : remboursement compté de nouveau');
// Durée → mensualité, et retour : jamais un mois de trop.
eq(mensPour(3600, 24), 150, 'durée 24 mois');
for (const [t, n] of [[1000, 3], [999.99, 7], [12345.67, 60], [250000, 300], [100, 12], [0.1, 3]]) { const x = echeancier(D({ total: t, mensualite: mensPour(t, n) }), []); eq([x.lignes.length <= n, sum(x)], [true, t], t + ' € en ' + n + ' mois'); }
eq([1000, 999.99, 12345.67, 250000].map((t, i) => echeancier(D({ total: t, mensualite: mensPour(t, [3, 7, 60, 300][i]) }), []).lignes.length), [3, 7, 60, 300], 'nombre de mois exact');
// Trop long, données abîmées ou piégées : refusées.
eq([echeancier(D({ total: 1e6, mensualite: 1 }), []).trop, echeancier(D({ total: 1e6, mensualite: 1 }), []).lignes.length], [true, DETTE_MAX], 'plus de 50 ans : signalé, calcul borné');
eq(detteOk(D()), true, 'dette valable');
for (const o of [{ total: 0 }, { total: '3600' }, { total: NaN }, { total: 2e9 }, { mensualite: -1 }, { mensualite: null }, { start: '2026-13' }, { start: '2026-03-01' }, { jour: 32 }, { jour: 1.5 }, { label: '  ' }, { label: 'x'.repeat(501) }, { paliers: 'x' }, { paliers: [{ des: '2026-01', mensualite: 0 }] }, { soldee: 'hier' }]) eq(detteOk(D(o)), false, 'dette refusée ' + JSON.stringify(o).slice(0, 50));
for (const o of [{ montant: 0 }, { montant: '5' }, { date: '2026-02-40' }, { dette: '' }, { dette: 3 }]) eq(versementOk(Object.assign(V('2026-03-01', 5), o)), false, 'remboursement refusé ' + JSON.stringify(o));
if (bad.length) { for (const b of bad) console.log('✗ ' + b); console.log(`${ok} réussies, ${bad.length} échec(s)`); process.exit(1); }
console.log(`✓ Dettes (calcul) : ${ok} vérifications réussies`);
