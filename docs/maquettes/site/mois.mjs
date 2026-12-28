// Le mois d'exemple du site : foyer inventé du patch 13 (Camille, auto-entrepreneuse ; Alex, salarié), complété pour montrer
// les abonnements, une dette, des budgets et « Entre vous ». Un seul mois : tous les montants du site viennent d'ici.
import base, { QUI } from '../patch13/donnees.mjs';
export const U = 'users/uid-test/';
const T0 = Date.parse('2026-01-01T08:00:00Z'), t = d => Date.parse(d + 'T17:00:00Z');
export const docs = structuredClone(base);
Object.assign(docs[U + 'meta/settings'], { activite: 'services', foyer: { partage: 'revenus', membres: { camille: { nom: 'Camille', couleur: 'rose', pro: true, taux: null, createdAt: T0 }, alex: { nom: 'Alex', couleur: 'turquoise', pro: false, taux: null, createdAt: T0 + 1 } } } });
for (const [id, qui] of Object.entries(QUI)) docs[U + 'qui/' + id] = { membre: qui, createdAt: T0 };
docs[U + 'soldes/b'] = { montant: 1386.4, date: '2026-10-20', createdAt: Date.parse('2026-10-20T19:00:00Z') };
docs[U + 'buts/v'] = { compte: 'Vacances', montant: 1500, date: '2027-06', createdAt: T0 };
docs[U + 'recurring/str'] = { type: 'depense', label: 'Streaming', amount: 13.99, urssaf: false, start: '2026-01', end: null, createdAt: T0 }; docs[U + 'jours/str'] = { jour: 12, createdAt: T0 }; docs[U + 'categories/streaming'] = { cat: 'abonnements', createdAt: T0 };
docs[U + 'dettes/can'] = { label: 'Canapé', total: 960, mensualite: 80, start: '2026-06', jour: 10, createdAt: T0 };
docs[U + 'budgets/courses'] = { montant: 450, createdAt: T0 }; docs[U + 'budgets/loisirs'] = { montant: 180, createdAt: T0 };
// Qui a payé quoi pour les deux, en octobre seulement.
docs[U + 'avances/loy'] = { paliers: [{ des: '2026-10', membre: 'camille', at: T0 }], createdAt: T0 };
docs[U + 'avances/ele'] = { paliers: [{ des: '2026-10', membre: 'alex', at: T0 }], createdAt: T0 };
for (const [k, d] of Object.entries(docs)) if (k.includes('/entries/') && d.month === '2026-10' && ['Courses', 'Restaurant'].includes(d.label)) docs[U + 'avances/' + k.split('/').pop()] = { membre: d.label === 'Courses' ? 'alex' : 'camille', mois: '2026-10', createdAt: d.createdAt };
// Noté le 22 : les courses d'Alex.
export const COURSES = { [U + 'entries/site1']: { type: 'depense', label: 'Courses', amount: 42.8, urssaf: false, date: '2026-10-22', month: '2026-10', createdAt: t('2026-10-22') }, [U + 'avances/site1']: { membre: 'alex', mois: '2026-10', createdAt: t('2026-10-22') } };
// Le solde du compte jour après jour, à rebours depuis celui noté le 20 : la courbe en haut du site.
export function jours() {
  const M = '2026-10', ops = [];
  for (const [k, d] of Object.entries(docs)) {
    const id = k.split('/').pop(), J = docs[U + 'jours/' + id], s = d.type === 'revenu' ? 1 : -1;
    if (k.includes('/entries/') && d.month === M) ops.push([+d.date.slice(8), d.label, s * d.amount]);
    if (k.includes('/recurring/')) ops.push([J ? J.jour : 1, d.label, s * d.amount]);
    if (k.includes('/epargne/') && d.month === M) ops.push([+d.date.slice(8), 'Épargne', -d.amount]);
    if (k.includes('/dettes/')) ops.push([d.jour, d.label, -d.mensualite]);
    if (k.includes('/urssaf/') && d.date && d.date.startsWith(M)) ops.push([+d.date.slice(8), 'URSSAF', -d.montant]);
  }
  const r = x => Math.round(x * 100) / 100, av = ops.filter(o => o[0] <= 20).reduce((a, o) => a + o[2], 0); let s = r(1386.4 - av); const L = [{ j: 0, solde: s, ops: [] }];
  for (let j = 1; j <= 31; j++) { const o = ops.filter(x => x[0] === j).map(x => [x[1], x[2]]); s = r(s + o.reduce((a, x) => a + x[1], 0)); L.push({ j, solde: s, ops: o }); }
  return L;
}
// node mois.mjs : les 31 barres de `#mois`, à coller dans site/index.html si le mois d'exemple change.
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const eur = n => Math.abs(n).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '\u202f') + '\u00a0€', L = jours().slice(1), max = Math.max(...L.map(l => l.solde));
  const classe = j => [j > 20 ? 'p' : j === 20 ? 'ce' : '', j === 1 || j === 31 || (j % 5 === 0 && j !== 30) ? 'nb' : ''].filter(Boolean).join(' '); // prévu, aujourd'hui, numéro visible au téléphone
  console.log(L.map(l => `<i${classe(l.j) && ` class="${classe(l.j)}"`} style="--s:${(l.solde / max).toFixed(3)}" data-s="${l.solde}" data-o="${l.ops.map(o => o[0] + ' ' + (o[1] < 0 ? '−' : '+') + eur(o[1])).join(', ') || 'Rien ne passe'}"><s></s><b>${l.j}</b></i>`).join(''));
}
