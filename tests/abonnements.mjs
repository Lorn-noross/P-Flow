// Abonnements (src/abonnements.js). node tests/abonnements.mjs (aussi lancé par tests/run.mjs)
import { abOk, abDefaut, surUnAn, totaux } from '../src/abonnements.js';
let ko = 0, n = 0; const J = JSON.stringify, ok = (a, b, t) => { n++; if (J(a) !== J(b)) { ko++; console.log('✗ ' + t + ' : ' + J(a) + ' au lieu de ' + J(b)); } };
ok([abOk({ rappel: 'essai', fin: '2026-11-02' }), abOk({ rappel: 'renouv', fin: null }), abOk({ rappel: 'essai', fin: null }), abOk({ rappel: 'x' }), abOk({ rappel: 'essai', fin: '2026-13-02' }), abOk(null)], [true, true, false, false, false, false], 'rappel abîmé refusé');
ok([abDefaut('mois').rappel, abDefaut('annee').rappel, abDefaut('trimestre').rappel, abDefaut('semaine').rappel], ['non', 'renouv', 'renouv', 'non'], 'par défaut');
ok([surUnAn(10.99, 'mois'), surUnAn(29.99, 'annee'), surUnAn(9, 'trimestre'), surUnAn(2, 'semaine'), surUnAn(5, '?')], [131.88, 29.99, 36, 104, 0], 'sur un an');
ok(totaux([{ amount: 30, freq: 'mois' }, { amount: 13, freq: 'mois' }, { amount: 10.99, freq: 'mois' }, { amount: 29.99, freq: 'annee' }]), { an: 677.87, mois: 56.49 }, 'total'); ok(totaux([]), { an: 0, mois: 0 }, 'aucun');
console.log(ko ? '✗ Abonnements : ' + ko + ' échec(s)' : '✓ Abonnements (calcul) : ' + n + ' vérifications réussies'); process.exit(ko ? 1 : 0);
