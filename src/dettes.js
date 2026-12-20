// Échéancier d'une dette (patch 10) : calcul pur, sans écran ni base de données (testé seul par tests/dettes.mjs).
// `users/{uid}/dettes/{id}` = { label, total (à rembourser, intérêts compris), mensualite, start 'AAAA-MM', jour (1 à 31,
// facultatif : le 1er), paliers (facultatif : [{ des 'AAAA-MM', mensualite }], mensualité changée en cours de route : le
// passé ne bouge pas), soldee (facultatif, 'AAAA-MM-JJ' : close à la main ce jour-là), createdAt }.
// `users/{uid}/dettes-versements/{id}` = { dette (id), montant, date 'AAAA-MM-JJ', createdAt } : remboursements en plus.
const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const YM = /^\d{4}-(0[1-9]|1[0-2])$/, YMD = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const pad = n => String(n).padStart(2, '0');
const nextM = m => { const y = +m.slice(0, 4), k = +m.slice(5, 7); return k === 12 ? (y + 1) + '-01' : y + '-' + pad(k + 1); };
const okAmt = v => typeof v === 'number' && isFinite(v) && v > 0 && v <= 1e9;
export const DETTE_MAX = 600; // 50 ans de mensualités au plus

export function detteOk(d) {
  return !!d && typeof d.label === 'string' && !!d.label.trim() && d.label.length <= 500 && okAmt(d.total) && okAmt(d.mensualite) && YM.test(d.start || '') &&
    (d.jour == null || (Number.isInteger(d.jour) && d.jour >= 1 && d.jour <= 31)) &&
    (d.paliers == null || (Array.isArray(d.paliers) && d.paliers.length <= DETTE_MAX && d.paliers.every(p => p && YM.test(p.des || '') && okAmt(p.mensualite)))) &&
    (d.soldee == null || YMD.test(d.soldee));
}
export const versementOk = v => !!v && typeof v.dette === 'string' && !!v.dette && okAmt(v.montant) && YMD.test(v.date || '');

// Mensualité en vigueur le mois m : la dernière changée avant ou ce mois-là, sinon celle de départ.
export function mensAt(d, m) {
  let des = '', v = d.mensualite;
  for (const p of d.paliers || []) if (p.des <= m && p.des >= des) { des = p.des; v = p.mensualite; }
  return v;
}
// Mensualité pour finir en n mois : arrondie au centime supérieur (la dernière est un peu plus petite).
export const mensPour = (total, n) => Math.ceil(Math.round(total * 100) / n - 1e-9) / 100;

// Déroulé complet : { lignes: [{ m, date, amount }], vers: [{ id, date, amount, createdAt }], fin, trop }.
// Un remboursement en plus passe avant la mensualité du même jour et raccourcit la dette (mensualité inchangée). La
// dernière mensualité prend ce qui reste. fin = date du dernier paiement (ou de la clôture à la main) ; trop = plus de 50 ans.
export function echeancier(d, versements) {
  // Close à la main : un remboursement prévu après la clôture ne compte plus (il revient si la dette est reprise).
  const vs = (versements || []).filter(v => versementOk(v) && v.dette === d.id && !(d.soldee && v.date > d.soldee))
    .sort((a, b) => a.date.localeCompare(b.date) || (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
  const lignes = [], vers = [];
  let R = r2(d.total), k = 0, n = 0;
  const plus = v => { const a = r2(Math.min(R, v.montant)); if (a > 0) { vers.push({ id: v.id, date: v.date, amount: a, createdAt: v.createdAt }); R = r2(R - a); } };
  for (let m = d.start; R > 0 && n < DETTE_MAX; m = nextM(m), n++) {
    const date = m + '-' + pad(Math.min(d.jour || 1, new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate()));
    while (k < vs.length && vs[k].date <= date) plus(vs[k++]);
    if (!(R > 0) || (d.soldee && date > d.soldee)) break;
    const a = r2(Math.min(R, mensAt(d, m)));
    lignes.push({ m, date, amount: a }); R = r2(R - a);
  }
  while (k < vs.length) plus(vs[k++]);
  const last = [lignes.length ? lignes[lignes.length - 1].date : '', vers.length ? vers[vers.length - 1].date : ''].sort()[1];
  return { lignes, vers, fin: R > 0 ? d.soldee || null : last || null, trop: R > 0 && !d.soldee };
}
// Reste à payer à la fin du jour `ref` (0 une fois close à la main), et ce qui a été payé jusque-là.
export function payeAu(e, ref) { return r2(e.lignes.concat(e.vers).reduce((a, x) => a + (x.date <= ref ? x.amount : 0), 0)); }
export function resteAu(d, e, ref) { return d.soldee && ref >= d.soldee ? 0 : Math.max(0, r2(d.total - payeAu(e, ref))); }
