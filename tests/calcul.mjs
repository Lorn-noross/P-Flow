// Arrondi commun (src/calcul.js). node tests/calcul.mjs (aussi lancé par tests/run.mjs)
import { r2, trouve, calcule, phrase } from '../src/calcul.js';
let ko = 0, n = 0; const ok = (a, b, t) => { n++; if (!Object.is(a, b)) { ko++; console.log('✗ ' + t + ' : ' + a + ' au lieu de ' + b); } };
ok(r2(1.005), 1.01, 'demi-centime mal gardé par l\'ordinateur'); ok(r2(2.675), 2.68, '2,675'); ok(r2(-1.005), -1.01, 'négatif comme son contraire');
ok(r2(-0.001), 0, 'jamais −0'); ok(r2('12.5'), 12.5, 'texte'); ok(r2(NaN), 0, 'illisible'); ok(r2(undefined), 0, 'absent'); ok(r2(0.1 + 0.2), 0.3, '0,1 + 0,2'); ok(r2(123456789.12), 123456789.12, 'grand montant');
// Au centime exact : comparé à un calcul en nombres entiers, sur tous les taux courants.
for (let c = 1; c <= 300000; c += 37) for (const t of [212, 219, 246, 261, 127, 17]) { const e = c * t, juste = Math.floor((e + 500) / 1000); ok(Math.round(r2(c / 100 * (t / 10) / 100) * 100), juste, (c / 100) + ' € à ' + (t / 10) + ' %'); }
const L = [{ id: 'a', v: 1 }, { id: 'b', v: 2 }]; ok(trouve(L, 'b').v, 2, 'trouve'); ok(trouve(L, 'z'), null, 'absent'); ok(trouve([], 'a'), null, 'liste vide');
// Montant tapé, à la française
const V = (t, v) => ok(calcule(t).v, v, '« ' + t + ' »');
V('12,50', 12.5); V('12.50', 12.5); V('1 250', 1250); V('1.250', 1250); V('1.250,40', 1250.4); V('12.345.678', 12345678); V('0.125', 0.13); V('1,5', 1.5); V('45 €', 45); V('.5', 0.5); V('12.', 12);
for (const x of ['', 'abc', '12abc', '1,2,3', '−5', '+', '5//2', '1e5', 'alert(1)', '(5)', '5 ÷ 0']) V(x, NaN);
// Calcul
V('12,50 + 8', 20.5); V('45 − 10', 35); V('3 × 4,20', 12.6); V('3x4', 12); V('100 / 3', 33.33); V('10 + 2 × 5', 20); V('100 - 20 ÷ 2 + 5', 95); V('12,50 +', 12.5); V('12,50 + ', 12.5); V('5 - 10', -5); V('1.859 × 40', 74.36); V('1.250 + 300', 1550); V('0,1 + 0,2', 0.3); V('1+'.repeat(30) + '1', NaN);
ok([calcule('12').calcul, calcule('12 + 1').calcul].join(), 'false,true', 'calcul repéré');
// Phrase écrite ou dictée
const P = (t, r) => ok(JSON.stringify(phrase(t)), JSON.stringify(r), '« ' + t + ' »');
P('courses 45', { l: 'courses', a: 45 }); P('Courses 45 €', { l: 'Courses', a: 45 }); P('courses 12 euros 50', { l: 'courses', a: 12.5 }); P('courses 12€50', { l: 'courses', a: 12.5 }); P('plein d\'essence 62,30', { l: 'plein d\'essence', a: 62.3 }); P('45 euros de courses', { l: 'courses', a: 45 }); P('12 euros 50 de pain', { l: 'pain', a: 12.5 }); P('45 courses', { l: 'courses', a: 45 }); P('30 € d\'essence', { l: 'essence', a: 30 }); P('loyer 1 250', { l: 'loyer', a: 1250 }); P('resto à 28,90', { l: 'resto', a: 28.9 });
for (const x of ['courses', '45', 'Assurance 2026', 'Canapé 3 places', 'Netflix 4K', '', 'courses 0', '3 × 5', '12,50 + 8']) P(x, null);
P('Assurance 2026 €', { l: 'Assurance', a: 2026 });
console.log(ko ? '✗ Arrondi : ' + ko + ' échec(s)' : '✓ Arrondi : ' + n + ' vérifications réussies'); process.exit(ko ? 1 : 0);
