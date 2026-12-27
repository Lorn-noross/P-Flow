// Foyer à plusieurs (patch 13) : lecture du réglage et part de chacun. Calcul pur, rien n'est enregistré ici.
// Réglage facultatif `foyer` (`users/{uid}/meta/settings`, toujours écrit avec `merge`) :
//   { partage: 'egal' | 'revenus', membres: { id: { nom, couleur, pro, activite (patch 17, facultatif : activite.js), taux: { 'AAAA': % }, off, createdAt, retire, retour, proFin, proDebut } } }
// `membres` est un objet (pas une liste) : modifier une personne n'écrase ni les autres, ni un champ ajouté plus tard.
// `off` : retirée du foyer, mais gardée (« Annuler », et ses opérations la retrouvent si elle revient).
// `retire`, `retour`, `proFin`, `proDebut` (dates en ms, facultatives) : partie, revenue, plus auto-entrepreneur, devenue
// auto-entrepreneur (absent = depuis toujours). Une opération sans « Qui ? »
// va à la première personne présente quand elle a été notée : le passé ne change jamais de nom.
// `taux` : seulement si son taux URSSAF n'est pas celui du compte (deux auto-entrepreneurs). Versement libératoire compris.
// Qui a payé ou gagné quoi : `users/{uid}/qui/{id de l'opération, du fixe ou de la dette}` = { membre: id | 'commun', createdAt }.
import { r2 } from './calcul.js';
export const NOM_MAX = 24, MEMBRES_MAX = 6, COMMUN = 'commun';
export const PARTAGES = ['egal', 'revenus'];
const MID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export const nomPropre = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOM_MAX).trim();
// Réglage lu dans Firestore ou dans une copie, jamais cru sur parole : ce qui est abîmé est ignoré.
export function normFoyer(f, couleurs) {
  const out = { partage: 'egal', membres: [] };
  if (!f || typeof f !== 'object') return out;
  if (PARTAGES.includes(f.partage)) out.partage = f.partage;
  const ms = f.membres && typeof f.membres === 'object' && !Array.isArray(f.membres) ? f.membres : {};
  for (const id of Object.keys(ms)) {
    const m = ms[id], nom = m && typeof m === 'object' && typeof m.nom === 'string' ? nomPropre(m.nom) : '';
    if (!nom || !MID_RE.test(id) || id === COMMUN || id === '__proto__') continue;
    const taux = {};
    if (m.taux && typeof m.taux === 'object') for (const y of Object.keys(m.taux)) { const v = m.taux[y]; if (/^\d{4}$/.test(y) && typeof v === 'number' && v >= 0 && v < 100) taux[y] = v; }
    out.membres.push({ id, nom, couleur: couleurs.includes(m.couleur) ? m.couleur : couleurs[0], pro: m.pro === true, activite: ['vente', 'services', 'liberal'].includes(m.activite) ? m.activite : null, taux, off: m.off === true, createdAt: Number(m.createdAt) || 0, retire: Number(m.retire) || 0, retour: Number(m.retour) || 0, proFin: Number(m.proFin) || 0, proDebut: Number(m.proDebut) || 0 });
  }
  out.membres.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  return out;
}
// À qui va un revenu sans « Qui ? », noté le `c` (ms) : la première personne présente ce jour-là ; soumis à l'URSSAF : le premier
// auto-entrepreneur de ce jour-là. '' = personne (commun).
const la = (m, c) => (m.off ? c < (m.retire || Infinity) : !(m.retire && c >= m.retire && c < m.retour));
export function parDefaut(membres, c, urssaf) {
  // Auto-entrepreneur à la date c : depuis `proDebut`, ou avant `proFin` (arrêté, puis peut-être repris plus tard).
  const pro = m => { const d = m.proDebut || 0, f = m.proFin || 0; return m.pro ? c >= d || c < f : c < f && (c >= d || d > f); };
  const L = membres.filter(m => la(m, c));
  if (!L.length) return '';
  return ((urssaf && L.find(pro)) || L[0]).id;
}
// Personnes du foyer à la date c (ms) : déjà ajoutées, pas encore parties (patch 17). Une dépense avancée se partage entre celles-là : ajouter ou
// retirer quelqu'un ne change jamais ce qui était déjà dû.
export const presents = (membres, c) => membres.filter(m => la(m, c) && m.createdAt <= c).map(m => m.id);
// Taux propre à une personne pour l'année y (repris de la dernière année réglée avant, sinon de la première), ou null.
export function tauxPropre(m, y) {
  const ks = Object.keys((m && m.taux) || {}).map(Number).sort((a, b) => a - b);
  if (!ks.length) return null;
  const avant = ks.filter(k => k <= y);
  return m.taux[avant.length ? avant[avant.length - 1] : ks[0]];
}
// Partage un montant selon des poids, au centime : la dernière part (non nulle) prend l'arrondi, le total est toujours juste.
export function repartir(total, poids) {
  const p = poids.map(x => Math.max(0, Number(x) || 0)), s = p.reduce((a, b) => a + b, 0);
  const w = s > 0 ? p : p.map(() => 1), S = s > 0 ? s : p.length;
  const last = w.map(x => x > 0).lastIndexOf(true);
  const out = w.map((x, i) => (i === last ? 0 : r2(total * x / S)));
  if (last >= 0) out[last] = r2(total - out.reduce((a, b) => a + b, 0));
  return out;
}
// Part de chacun pour un mois. ids : personnes du foyer ; lignes : [{ t: 'rev' | 'dep' | 'ep', a (épargne reprise : négatif),
// qui: id ou '' (commun), u: URSSAF estimée }] ; urssaf : total du mois (estimé, ou réellement payé).
// Pour chacun : nets = ses revenus nets (+ sa part des revenus communs), commun, perso, ep, reste ; part = sa part du commun.
// La somme des restes est toujours le reste du foyer.
export function partsMois(ids, partage, lignes, urssaf) {
  const P = ids.map(id => ({ id, rev: 0, est: 0, perso: 0, ep: 0 })), C = { rev: 0, est: 0, perso: 0, ep: 0 };
  for (const l of lignes) {
    const o = P.find(p => p.id === l.qui) || C;
    if (l.t === 'rev') { o.rev += l.a; o.est += l.u || 0; } else if (l.t === 'ep') o.ep += l.a; else o.perso += l.a;
  }
  // URSSAF réellement payée : répartie comme l'estimation. Payée sans aucun chiffre d'affaires noté : commune.
  const est = P.concat(C).map(p => p.est), urs = est.some(x => x > 0) ? repartir(urssaf, est) : est.map((x, i) => (i === est.length - 1 ? r2(urssaf) : 0));
  P.concat(C).forEach((p, i) => { p.net = r2(r2(p.rev) - urs[i]); p.perso = r2(p.perso); p.ep = r2(p.ep); });
  const poids = partage === 'revenus' ? P.map(p => Math.max(0, p.net)) : P.map(() => 1), s = poids.reduce((a, b) => a + b, 0);
  const net = repartir(C.net, poids), dep = repartir(C.perso, poids), ep = repartir(C.ep, poids);
  return P.map((p, i) => {
    const nets = r2(p.net + net[i]), e = r2(p.ep + ep[i]);
    return { id: p.id, nets, commun: dep[i], perso: p.perso, ep: e, reste: r2(nets - dep[i] - p.perso - e), part: s > 0 ? poids[i] / s : 1 / P.length };
  });
}
// Cumul de plusieurs mois (écran Année) : la part du commun change d'un mois à l'autre, elle n'est pas donnée.
export function partsTotal(mois) {
  const out = new Map();
  for (const P of mois) for (const p of P) { const o = out.get(p.id) || { id: p.id, nets: 0, commun: 0, perso: 0, ep: 0, reste: 0 }; for (const k of ['nets', 'commun', 'perso', 'ep', 'reste']) o[k] = r2(o[k] + p[k]); out.set(p.id, o); }
  return Array.from(out.values());
}
