// Compte FICTIF pour les images du patch 12 : aucune donnée réelle. « Aujourd'hui » = 22 octobre 2026.
const U = 'users/uid-test/', docs = {}, pad = n => String(n).padStart(2, '0'), t = d => Date.parse(d + 'T08:00:00Z');
export const TODAY = '2026-10-22', CUR = '2026-10';
let n = 0, e = 0;
const ep = (op, label, amount, date) => { docs[U + 'epargne/s' + (++e)] = { op, label, amount, date, month: date.slice(0, 7), createdAt: t(date) + e }; };
const ent = (type, label, amount, date, urssaf = false) => { docs[U + 'entries/x' + (++n)] = { type, label, amount, urssaf, date, month: date.slice(0, 7), createdAt: t(date) + n }; };
docs[U + 'meta/settings'] = { pro: true, taux: { 2025: 21.2, 2026: 21.2 }, periodicite: 'mensuelle', createdAt: t('2025-01-01'), epargne: true, objectif: 200, dataVersion: 1, rappelSolde: [], sauvegarde: { drive: false, frequence: 'mensuelle', derniere: t(TODAY) } };
const rec = (id, type, label, amount, start, end, jour) => { docs[U + 'recurring/' + id] = { type, label, amount, urssaf: false, start, end, createdAt: t('2025-01-01') }; docs[U + 'jours/' + id] = { jour, createdAt: t('2025-01-01') }; };
rec('sal', 'revenu', 'Salaire', 980, '2025-01', null, 2);
rec('loy0', 'depense', 'Loyer', 605, '2025-01', '2025-12', 5);
rec('loy1', 'depense', 'Loyer', 620, '2026-01', null, 5);
rec('ele', 'depense', 'Électricité', 74, '2025-01', null, 8);
rec('net', 'depense', 'Internet', 30, '2025-01', null, 24);
rec('mob', 'depense', 'Forfait mobile', 13, '2025-01', null, 28);
rec('ass', 'depense', 'Assurance auto', 46, '2025-01', null, 15);
rec('mut', 'depense', 'Mutuelle', 38, '2025-01', null, 3);
// Mois passés : montants inventés, un peu différents chaque mois.
const fact = [710, 810, 890, 760, 940, 850, 1020, 550, 1000, 870, 830, 710, 790, 900, 1040, 860, 1180, 1050, 1220, 610, 1130];
const gros = { 2: 240, 5: 310, 10: 280, 13: 690, 15: 260, 16: 540, 18: 720, 20: 350 }; // garage, une fois de temps en temps
const div = [165, 120, 90, 210, 140, 95, 310, 420, 130, 148, 110, 260, 150, 105, 175, 130, 240, 160, 380, 460, 120];
for (let i = 0; i < 21; i++) {
  const y = 2025 + Math.floor(i / 12), m = y + '-' + pad(i % 12 + 1), k = i * 7 % 5;
  ent('revenu', 'Facture', fact[i], m + '-06', true);
  if (i !== 7 && i !== 19) ent('revenu', 'Facture', 300 + k * 40, m + '-19', true);
  ent('depense', 'Courses', 128 + k * 6, m + '-04'); ent('depense', 'Courses', 134 + (i % 4) * 8, m + '-17');
  if (gros[i]) ent('depense', 'Garage', gros[i], m + '-11');
  if (i < 18) ep('depot', 'Livret A', i < 12 ? 80 : 150, m + '-07');
  const base = fact[i] + (i !== 7 && i !== 19 ? 300 + k * 40 : 0), sv = i + 1, pm = (2025 + Math.floor(sv / 12)) + '-' + pad(sv % 12 + 1);
  docs[U + 'urssaf/' + m] = { payee: true, date: pm + '-15', montant: Math.round(base * 21.2) / 100, createdAt: t(pm + '-15') };
  ent('depense', 'Essence', 52 + k * 3, m + '-09'); ent('depense', 'Essence', 49, m + '-23');
  ent('depense', 'Restaurant', 28 + k * 5, m + '-12');
  ent('depense', i % 12 === 6 || i % 12 === 7 ? 'Vacances' : i % 3 ? 'Vêtements' : 'Bricolage', div[i], m + '-20');
  if (i % 2) ent('depense', 'Pharmacie', 12 + k * 3, m + '-14');
}
// Octobre 2026
[['Facture', 950, 6], ['Facture', 480, 16]].forEach(([l, a, d]) => ent('revenu', l, a, CUR + '-' + pad(d), true));
[['Courses', 72.4, 3], ['Courses', 58.1, 9], ['Courses', 81.25, 14], ['Courses', 56.65, 20], ['Essence', 64, 4], ['Essence', 48.3, 17],
  ['Restaurant', 34.5, 10], ['Anniversaire', 146, 17], ['Cinéma', 18, 11], ['Vêtements', 64.9, 8], ['Bricolage', 27.5, 13], ['Pharmacie', 14.2, 14]]
  .forEach(([l, a, d]) => ent('depense', l, a, CUR + '-' + pad(d)));
// Épargne
ep('solde', 'Livret A', 2300, '2026-06-30'); ep('solde', 'Vacances', 500, '2026-06-30'); ep('solde', 'LDDS', 300, '2026-06-30');
['07', '08', '09', '10'].forEach(m => ep('depot', 'Vacances', 100, '2026-' + m + '-06'));
docs[U + 'periodiques/lv'] = { type: 'epargne', label: 'Livret A', amount: 50, urssaf: false, freq: 'mois', start: '2026-07', end: null, createdAt: t('2026-07-01') };
docs[U + 'jours/lv'] = { jour: 7, createdAt: t('2026-07-01') };
// Compte courant et URSSAF payée
docs[U + 'soldes/a'] = { montant: 780, date: '2025-12-31', createdAt: t('2025-12-31') };
export default docs;
// Nouvelles données (futures collections budgets, buts, notes)
export const BUDGETS = { logement: { montant: 650 }, courses: { montant: 300 }, transport: { montant: 150 }, loisirs: { montant: 90, mois: { '2026-10': 230 } }, achats: { montant: 80 } };
export const CAT = { Loyer: 'logement', 'Électricité': 'energie', Courses: 'courses', Essence: 'transport', Restaurant: 'loisirs', Anniversaire: 'loisirs', 'Cinéma': 'loisirs', Vacances: 'loisirs', 'Vêtements': 'achats', Bricolage: 'achats', Pharmacie: 'sante', Garage: 'transport', Internet: 'abonnements', 'Forfait mobile': 'abonnements', 'Assurance auto': 'assurances', Mutuelle: 'assurances' };
export const CAT_LABEL = { logement: 'Logement', energie: 'Énergie', courses: 'Courses', transport: 'Transport', abonnements: 'Abonnements', assurances: 'Assurances', sante: 'Santé', loisirs: 'Loisirs', achats: 'Achats' };
export const BUTS = { 'Livret A': { montant: 3000 }, Vacances: { montant: 1500, date: '2027-06' } };
export const NOTE = 'Pneus à changer avant l\'hiver, devis à 210 €.\nMoins de restos en novembre : on garde pour Noël.';
// Dépenses du mois m : [{ label, cat, amount, day, fixe }]
export function depenses(m) {
  const out = [];
  for (const [k, d] of Object.entries(docs)) {
    if (d.type !== 'depense') continue;
    if (k.includes('/entries/') && d.month === m) out.push({ label: d.label, cat: CAT[d.label], amount: d.amount, day: +d.date.slice(8), fixe: false });
    if (k.includes('/recurring/') && d.start <= m && (!d.end || d.end >= m)) out.push({ label: d.label, cat: CAT[d.label], amount: d.amount, day: docs[k.replace('recurring', 'jours')].jour, fixe: true });
  }
  return out;
}
