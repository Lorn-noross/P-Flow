// Arrondi commun (src/calcul.js). node tests/calcul.mjs (aussi lancé par tests/run.mjs)
import { r2, trouve } from '../src/calcul.js';
let ko = 0, n = 0; const ok = (a, b, t) => { n++; if (!Object.is(a, b)) { ko++; console.log('✗ ' + t + ' : ' + a + ' au lieu de ' + b); } };
ok(r2(1.005), 1.01, 'demi-centime mal gardé par l\'ordinateur'); ok(r2(2.675), 2.68, '2,675'); ok(r2(-1.005), -1.01, 'négatif comme son contraire');
ok(r2(-0.001), 0, 'jamais −0'); ok(r2('12.5'), 12.5, 'texte'); ok(r2(NaN), 0, 'illisible'); ok(r2(undefined), 0, 'absent'); ok(r2(0.1 + 0.2), 0.3, '0,1 + 0,2'); ok(r2(123456789.12), 123456789.12, 'grand montant');
// Au centime exact : comparé à un calcul en nombres entiers, sur tous les taux courants.
for (let c = 1; c <= 300000; c += 37) for (const t of [212, 219, 246, 261, 127, 17]) { const e = c * t, juste = Math.floor((e + 500) / 1000); ok(Math.round(r2(c / 100 * (t / 10) / 100) * 100), juste, (c / 100) + ' € à ' + (t / 10) + ' %'); }
const L = [{ id: 'a', v: 1 }, { id: 'b', v: 2 }]; ok(trouve(L, 'b').v, 2, 'trouve'); ok(trouve(L, 'z'), null, 'absent'); ok(trouve([], 'a'), null, 'liste vide');
console.log(ko ? '✗ Arrondi : ' + ko + ' échec(s)' : '✓ Arrondi : ' + n + ' vérifications réussies'); process.exit(ko ? 1 : 0);
