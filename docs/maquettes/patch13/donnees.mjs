// Foyer FICTIF pour les images du patch 13 (Camille, auto-entrepreneur ; Alex, salarié) : aucune donnée réelle. « Aujourd'hui » = 22 octobre 2026.
const U = 'users/uid-test/', docs = {}, pad = n => String(n).padStart(2, '0'), t = d => Date.parse(d + 'T08:00:00Z');
export const TODAY = '2026-10-22', CUR = '2026-10', TAUX = 21.2;
export const PERSONNES = [{ id: 'camille', nom: 'Camille', teinte: 'rose', pro: true }, { id: 'alex', nom: 'Alex', teinte: 'turquoise', pro: false }];
export const QUI = {}; // identifiant du document -> personne ; absent = commun (future collection `qui`)
let n = 0, e = 0;
const T0 = t('2026-01-01');
docs[U + 'meta/settings'] = { pro: true, taux: { 2026: TAUX }, periodicite: 'mensuelle', createdAt: T0, epargne: true, dataVersion: 1, rappelSolde: [], sauvegarde: { drive: false, frequence: 'mensuelle', derniere: t(TODAY) } };
const put = (col, id, o, qui) => { docs[U + col + '/' + id] = o; if (qui) QUI[id] = qui; };
const ent = (type, label, amount, date, qui, urssaf = false) => { n++; put('entries', 'x' + n, { type, label, amount, urssaf, date, month: date.slice(0, 7), createdAt: t(date) + n }, qui); };
const rec = (id, type, label, amount, jour, qui) => { put('recurring', id, { type, label, amount, urssaf: false, start: '2026-01', end: null, createdAt: T0 }, qui); docs[U + 'jours/' + id] = { jour, createdAt: T0 }; };
const ep = (op, label, amount, date, qui) => { e++; put('epargne', 's' + e, { op, label, amount, date, month: date.slice(0, 7), createdAt: t(date) + e }, qui); };

rec('sal', 'revenu', 'Salaire', 1780, 2, 'alex');
rec('loy', 'depense', 'Loyer', 820, 5);
rec('ele', 'depense', 'Électricité', 96, 8);
rec('net', 'depense', 'Internet', 30, 24);
rec('mc', 'depense', 'Forfait mobile', 13, 28, 'camille');
rec('ass', 'depense', 'Assurance auto', 46, 15, 'alex');
rec('mut', 'depense', 'Mutuelle', 38, 3, 'alex');

// Janvier à septembre : montants inventés, un peu différents chaque mois.
const f1 = [980, 1120, 890, 1240, 1060, 1180, 720, 1310, 1150], f2 = [640, 520, 710, 480, 690, 610, 0, 560, 740], extra = [210, 340, 165, 420, 260, 310, 890, 230, 380];
for (let i = 0; i < 9; i++) {
  const m = '2026-' + pad(i + 1), k = i * 7 % 5;
  ent('revenu', 'Facture', f1[i], m + '-06', 'camille', true); if (f2[i]) ent('revenu', 'Facture', f2[i], m + '-19', 'camille', true);
  ent('depense', 'Courses', 178 + k * 9, m + '-04'); ent('depense', 'Courses', 192 + (i % 4) * 11, m + '-17');
  ent('depense', 'Restaurant', 48 + k * 6, m + '-12');
  ent('depense', i === 6 ? 'Vacances' : i % 2 ? 'Bricolage' : 'Garage', extra[i], m + '-20', i % 3 === 1 ? 'alex' : '');
  ent('depense', 'Essence', 58 + k * 3, m + '-09', 'camille'); ent('depense', 'Essence', 61, m + '-23', 'alex');
  ent('depense', 'Vêtements', 42 + k * 11, m + '-14', i % 2 ? 'alex' : 'camille');
  ep('depot', 'Vacances', 100, m + '-07'); ep('depot', 'Livret A', 150, m + '-07', 'alex'); ep('depot', 'Livret A', 100, m + '-08', 'camille');
  const pm = '2026-' + pad(i + 2);
  docs[U + 'urssaf/' + m] = { payee: true, date: pm + '-15', montant: Math.round((f1[i] + f2[i]) * TAUX) / 100, createdAt: t(pm + '-15') };
}
// Octobre 2026
ent('revenu', 'Facture', 1250, CUR + '-06', 'camille', true); ent('revenu', 'Facture', 640, CUR + '-16', 'camille', true);
[['Courses', 112.4, 3], ['Courses', 84.15, 9], ['Courses', 96.3, 14], ['Courses', 78.65, 20], ['Restaurant', 62, 10], ['Cinéma', 25, 11],
  ['Essence', 64, 4, 'camille'], ['Essence', 58.5, 13, 'alex'], ['Vêtements', 64.9, 18, 'camille'], ['Pharmacie', 14.2, 14, 'camille'], ['Sport', 29, 5, 'alex'], ['Anniversaire', 45, 17, 'alex']]
  .forEach(([l, a, d, q]) => ent('depense', l, a, CUR + '-' + pad(d), q));
ep('depot', 'Vacances', 100, CUR + '-07'); ep('depot', 'Livret A', 150, CUR + '-07', 'alex'); ep('depot', 'Livret A', 100, CUR + '-08', 'camille');
docs[U + 'soldes/a'] = { montant: 420, date: '2025-12-31', createdAt: t('2025-12-31') };
export default docs;

// Toutes les lignes du mois m : [{ type, amount, urssaf, qui }]
export function lignes(m) {
  const out = [];
  for (const [k, d] of Object.entries(docs)) {
    const id = k.split('/').pop(), qui = QUI[id] || '';
    if (k.includes('/entries/') && d.month === m) out.push({ type: d.type, label: d.label, amount: d.amount, urssaf: d.urssaf, qui });
    if (k.includes('/recurring/') && d.start <= m && (!d.end || d.end >= m)) out.push({ type: d.type, label: d.label, amount: d.amount, urssaf: d.urssaf, qui });
    if (k.includes('/epargne/') && d.month === m && d.op === 'depot') out.push({ type: 'epargne', label: d.label, amount: d.amount, qui });
  }
  return out;
}
const r2 = x => Math.round(x * 100) / 100;
// Part de chacun pour un mois. mode : 'egal' (parts égales) ou 'revenus' (selon les revenus nets du mois).
export function parts(m, mode) {
  const L = lignes(m), urs = docs[U + 'urssaf/' + m];
  const P = PERSONNES.map(p => {
    const mine = (ty, f = () => true) => L.filter(l => l.type === ty && l.qui === p.id && f(l)).reduce((a, l) => a + l.amount, 0);
    const brut = mine('revenu', l => l.urssaf), u = p.pro ? (urs ? urs.montant : r2(brut * TAUX / 100)) : 0;
    return { id: p.id, brut: r2(brut), urssaf: u, nets: r2(brut - u + mine('revenu', l => !l.urssaf)), perso: r2(mine('depense')), epPerso: r2(mine('epargne')) };
  });
  const com = r2(L.filter(l => l.type === 'depense' && !l.qui).reduce((a, l) => a + l.amount, 0)), epc = r2(L.filter(l => l.type === 'epargne' && !l.qui).reduce((a, l) => a + l.amount, 0));
  const tot = P.reduce((a, p) => a + p.nets, 0);
  P.forEach((p, i) => { p.part = mode === 'revenus' ? p.nets / tot : 1 / P.length; const last = i === P.length - 1, prev = P.slice(0, i); p.commun = last ? r2(com - prev.reduce((a, q) => a + q.commun, 0)) : r2(com * p.part); p.epCom = last ? r2(epc - prev.reduce((a, q) => a + q.epCom, 0)) : r2(epc * p.part); });
  P.forEach(p => { p.ep = r2(p.epPerso + p.epCom); p.reste = r2(p.nets - p.perso - p.commun - p.ep); });
  return P;
}
// Cumul de janvier au mois en cours.
export function partsAnnee(mode) {
  const all = Array.from({ length: 10 }, (_, i) => parts('2026-' + pad(i + 1), mode));
  return PERSONNES.map((p, i) => { const o = { id: p.id }; for (const k of ['brut', 'urssaf', 'nets', 'perso', 'commun', 'ep', 'reste']) o[k] = r2(all.reduce((a, P) => a + P[i][k], 0)); return o; });
}
// Vue d'une seule personne (proposition B) : ses opérations et sa part du commun, dans la vraie appli.
export function docsDe(id) {
  const out = JSON.parse(JSON.stringify(docs)), k2 = 1 / PERSONNES.length, pro = PERSONNES.find(p => p.id === id).pro;
  for (const k of Object.keys(out)) {
    if (/\/(soldes|urssaf)\//.test(k)) { if (!pro || k.includes('/soldes/')) delete out[k]; continue; }
    if (!/\/(entries|recurring|epargne)\//.test(k)) continue;
    const q = QUI[k.split('/').pop()] || '';
    if (q && q !== id) delete out[k]; else if (!q) out[k].amount = out[k].amount * k2;
  }
  out[U + 'meta/settings'].pro = pro;
  return out;
}
