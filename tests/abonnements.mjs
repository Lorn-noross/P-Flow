// Abonnements (src/abonnements.js). node tests/abonnements.mjs (aussi lancé par tests/run.mjs)
import { detectFixes } from '../src/importer.js';
import { abOk, abDefaut, surUnAn, totaux } from '../src/abonnements.js';
let ko = 0, n = 0; const J = JSON.stringify, ok = (a, b, t) => { n++; if (J(a) !== J(b)) { ko++; console.log('✗ ' + t + ' : ' + J(a) + ' au lieu de ' + J(b)); } };
ok([abOk({ rappel: 'essai', fin: '2026-11-02' }), abOk({ rappel: 'renouv', fin: null }), abOk({ rappel: 'essai', fin: null }), abOk({ rappel: 'x' }), abOk({ rappel: 'essai', fin: '2026-13-02' }), abOk(null)], [true, true, false, false, false, false], 'rappel abîmé refusé');
ok([abDefaut('mois').rappel, abDefaut('annee').rappel, abDefaut('trimestre').rappel, abDefaut('semaine').rappel], ['non', 'renouv', 'renouv', 'non'], 'par défaut');
ok([surUnAn(10.99, 'mois'), surUnAn(29.99, 'annee'), surUnAn(9, 'trimestre'), surUnAn(2, 'semaine'), surUnAn(5, '?')], [131.88, 29.99, 36, 104, 0], 'sur un an');
ok(totaux([{ amount: 30, freq: 'mois' }, { amount: 13, freq: 'mois' }, { amount: 10.99, freq: 'mois' }, { amount: 29.99, freq: 'annee' }]), { an: 677.87, mois: 56.49 }, 'total'); ok(totaux([]), { an: 0, mois: 0 }, 'aucun');
// Fixes repérés dans un relevé (importer.js) : seulement ce qui revient chaque mois et tourne encore
let k = 0; const R = (key, amount, ...dates) => dates.map(date => ({ i: k++, date, amount, key, label: key })), vus = (L, fin) => detectFixes(L, fin).map(f => f.label + ' ' + f.amount + ' le ' + f.day);
const loyer = R('loyer', -600, '2026-07-05', '2026-08-05', '2026-09-07', '2026-10-05', '2026-11-05', '2026-12-05');
ok(vus([...loyer, ...R('netflix', -13.49, '2026-07-02', '2026-08-02', '2026-09-02'), ...R('carrefour', -32.1, '2026-07-11', '2026-12-20')], '2026-12-27'), ['loyer 600 le 5'], 'abonnement arrêté en septembre et deux courses au même prix : pas proposés');
ok(vus(R('gaz', -51, '2026-08-13', '2026-09-13', '2026-11-13', '2026-12-14'), '2026-12-27'), ['gaz 51 le 13'], 'un mois manquant sur quatre : encore un fixe'); ok(vus(R('gaz', -51, '2026-11-25', '2026-12-27'), '2026-12-28'), ['gaz 51 le 25'], 'relevé de deux mois : deux passages suffisent');
ok(vus(R('café', -4, '2026-11-03', '2026-12-19'), '2026-12-28'), [], 'deux jours trop éloignés : pas un fixe'); ok(vus(R('salaire', 1800, '2026-10-31', '2026-11-30', '2026-12-31'), '2026-12-31').length, 1, 'fin de mois : 31, 30, 31');
console.log(ko ? '✗ Abonnements : ' + ko + ' échec(s)' : '✓ Abonnements et fixes repérés : ' + n + ' vérifications réussies'); process.exit(ko ? 1 : 0);
