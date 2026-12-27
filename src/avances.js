// Qui doit combien à qui dans un foyer (patch 17). Calcul pur, sans écran ni base de données (testé seul par tests/avances.mjs).
// Rangé à part, jamais dans l'opération ni le fixe (les versions d'avant ignorent ces collections) :
// - `users/{uid}/avances/{id de l'opération}` = { membre, mois 'AAAA-MM', createdAt } : une dépense commune payée par quelqu'un ;
// - `users/{uid}/avances/{id du fixe}` = { paliers: [{ des 'AAAA-MM', membre, at }], createdAt } : qui le paie à partir de ce mois-là (le
//   passé ne change pas) ; membre 'commun' : payé avec l'argent commun, rien à rendre (absent : pareil) ;
// - `users/{uid}/remboursements/{id}` = { date 'AAAA-MM-JJ', lignes: [{ de, a, montant }], createdAt } : « C'est remboursé », tout ce qui était
//   compté ce jour-là est réglé.
import { r2 } from './calcul.js';
import { COMMUN, repartir } from './foyer.js';
const ID = /^[A-Za-z0-9_-]{1,128}$/, YM = /^\d{4}-(0[1-9]|1[0-2])$/, YMD = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const okId = v => typeof v === 'string' && ID.test(v), PALIERS_MAX = 240;
export const avanceOk = a => !!a && typeof a === 'object' && (a.paliers === undefined
  ? okId(a.membre) && YM.test(a.mois || '')
  : Array.isArray(a.paliers) && a.paliers.length > 0 && a.paliers.length <= PALIERS_MAX && a.paliers.every(p => p && okId(p.membre) && YM.test(p.des || '')));
export const rembOk = r => !!r && typeof r === 'object' && YMD.test(r.date || '') && Array.isArray(r.lignes) && r.lignes.length > 0 && r.lignes.length <= 30 &&
  r.lignes.every(l => l && okId(l.de) && okId(l.a) && typeof l.montant === 'number' && l.montant > 0 && l.montant <= 1e9);

// Qui paie le mois m : { membre, at (noté quand) }, ou null (argent commun).
export function payeur(a, m) {
  if (!avanceOk(a)) return null;
  let p = null;
  if (a.paliers === undefined) p = { membre: a.membre, at: Number(a.createdAt) || 0 };
  else for (const x of a.paliers) if (x.des <= m && (!p || x.des >= p.des)) p = { membre: x.membre, at: Number(x.at) || 0, des: x.des };
  return p && p.membre !== COMMUN ? p : null;
}
// Fixe payé par quelqu'un d'autre à partir du mois `des` : les paliers d'avant restent, ceux d'après partent.
export const avecPalier = (a, des, membre, at) => (a && avanceOk(a) && a.paliers ? a.paliers.filter(p => p.des < des) : []).concat({ des, membre, at });
// Dernier « C'est remboursé ».
export function dernierRemb(L) {
  let best = null;
  for (const r of L) if (rembOk(r) && (!best || r.date > best.date || (r.date === best.date && (Number(r.createdAt) || 0) > (Number(best.createdAt) || 0)))) best = r;
  return best;
}
// Déjà réglé : daté avant ou le jour du remboursement ET déjà noté à ce moment-là (une dépense oubliée, notée après, compte encore).
export const regle = (l, R) => !!R && l.date <= R.date && l.at <= (Number(R.createdAt) || 0);
// Premier mois où il peut rester quelque chose à régler (null : rien d'avancé).
export function depuisMois(avances, R) {
  let m = null;
  const voir = (mois, at) => { const x = R && at <= (Number(R.createdAt) || 0) && mois < R.date.slice(0, 7) ? R.date.slice(0, 7) : mois; if (!m || x < m) m = x; };
  for (const a of avances) { if (!avanceOk(a)) continue; if (a.paliers === undefined) voir(a.mois, Number(a.createdAt) || 0); else a.paliers.forEach(p => voir(p.des, Number(p.at) || 0)); }
  return m;
}
// Le moins de virements possible pour que tout le monde soit quitte : celui qui doit le plus rembourse celui à qui on doit le plus.
export function virements(soldes) {
  const doit = [], recoit = [], out = [];
  for (const [id, v] of soldes) if (v < -0.004) doit.push([id, -v]); else if (v > 0.004) recoit.push([id, v]);
  const tri = L => L.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  while (tri(doit).length && tri(recoit).length) {
    const v = r2(Math.min(doit[0][1], recoit[0][1])); out.push({ de: doit[0][0], a: recoit[0][0], montant: v });
    doit[0][1] = r2(doit[0][1] - v); recoit[0][1] = r2(recoit[0][1] - v);
    if (doit[0][1] < 0.005) doit.shift(); if (recoit[0][1] < 0.005) recoit.shift();
  }
  return out;
}
// lignes : dépenses communes avancées [{ date, amount, membre, at, poids: { id: part } }] ; R : dernier remboursement ; T : aujourd'hui.
// Renvoie { ops (pas encore réglées), gens: [{ id, paye, part }], du: [{ de, a, montant }] }. La somme des parts est le total avancé.
export function quittes(lignes, R, T) {
  const ops = lignes.filter(l => l.date <= T && !regle(l, R)), G = new Map(), g = id => { let x = G.get(id); if (!x) G.set(id, x = { id, paye: 0, part: 0 }); return x; };
  for (const l of ops) {
    const ids = Object.keys(l.poids), parts = repartir(l.amount, ids.map(i => l.poids[i]));
    g(l.membre).paye = r2(g(l.membre).paye + l.amount); ids.forEach((i, k) => { g(i).part = r2(g(i).part + parts[k]); });
  }
  const gens = Array.from(G.values());
  return { ops, gens, du: virements(gens.map(x => [x.id, r2(x.paye - x.part)])) };
}
