// Petits calculs communs à toute l'appli (patch 17) : une seule façon d'arrondir. Avant, trois fichiers avaient la leur, et le même
// montant pouvait tomber à un centime d'écart d'un écran à l'autre.
// Au centime le plus proche, un demi-centime monte toujours (1,005 → 1,01), même quand l'ordinateur le garde en 1,00499999… ;
// un montant négatif s'arrondit comme son contraire ; jamais « −0 ». Pas utilisé par importer.js : ses arrondis servent à
// reconnaître une ligne déjà importée, ils ne doivent pas changer.
export const r2 = n => { const x = Number(n) || 0, v = Math.round(Math.abs(x) * 100 + 1e-7) / 100; return x < 0 && v ? -v : v; };
// Retrouver un document par son identifiant dans une liste lue dans Firestore. L'index est fait une fois par liste (chaque arrivée de
// données en crée une neuve) : l'écran Année parcourait toute la liste à chaque opération.
const INDEX = new WeakMap();
export function trouve(liste, id) {
  let m = INDEX.get(liste);
  if (!m) INDEX.set(liste, m = new Map(liste.map(x => [x.id, x])));
  return m.get(id) || null;
}

/* ---------- montant tapé, calcul et phrase (« courses 45 ») ---------- */
// Un nombre tapé en français : « 12,50 », « 1 250 », « 1.250 » (mille deux cent cinquante : trois chiffres après un point, c'est un millier, pas
// des centimes ; avant le patch 17, l'appli lisait 1,25 €) et « 1.250,40 ». `prix` : dans une multiplication ou une division, « 1.859 » est un prix au litre.
function nombre(s, prix) {
  s = s.replace(/[\s\u00a0\u202f]/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(s) && !/^0/.test(s) && !(prix && !s.includes(','))) s = s.replace(/\./g, '');
  s = s.replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
}
const SIGNES = { '+': '+', '-': '-', '\u2212': '-', '\u2013': '-', '*': '*', 'x': '*', 'X': '*', '\u00d7': '*', '/': '/', ':': '/', '\u00f7': '/' };
// « 12,50 + 8 », « 3 × 4,20 », « 45 − 10 ÷ 2 » : × et ÷ d'abord. Un signe en attente à la fin est ignoré (« 12,50 + » = 12,50).
// Petit lecteur maison, jamais `eval`. Renvoie { v, calcul } : v = NaN si ce n'est pas un montant ; calcul = il y a une opération.
export function calcule(t) {
  let s = String(t == null ? '' : t).replace(/[€%]/g, '').trim();
  const fin = s.replace(/[\s+\-\u2212\u2013*xX\u00d7/:\u00f7]+$/, ''); if (fin && fin !== s) s = fin;
  const L = s.split(/([+\-\u2212\u2013*xX\u00d7/:\u00f7])/), n = L.length;
  if (n > 41 || s.length > 200) return { v: NaN, calcul: true };
  const prix = L.some((x, i) => i % 2 && /[*/]/.test(SIGNES[x])), N = [], S = [];
  for (let i = 0; i < n; i += 2) {
    const v = nombre(L[i], prix); if (isNaN(v)) return { v: NaN, calcul: n > 1 };
    const o = i ? SIGNES[L[i - 1]] : '';
    if (o === '*') N[N.length - 1] *= v; else if (o === '/') N[N.length - 1] /= v; else { if (o) S.push(o); N.push(v); }
  }
  const v = N.reduce((a, b, i) => (i ? (S[i - 1] === '+' ? a + b : a - b) : b), 0);
  return { v: isFinite(v) ? r2(v) : NaN, calcul: n > 1 };
}
// « courses 45 », « courses 12 euros 50 » (dicté), « 45 € de courses » : { l: 'courses', a: 45 }, ou null. Seulement une proposition : une année
// (« Assurance 2026 ») ou un nombre collé à un mot ne sont pas des montants.
const NB = '(\\d+(?:[ \\u00a0\\u202f.]\\d{3})*(?:[.,]\\d{1,2})?)', EURO = '(?:€|euros?)';
const APRES = new RegExp('^(.*?\\S)[\\s\\u00a0]+(?:(?:à|a|pour|de)\\s+)?' + NB + '\\s*(?:(' + EURO + ')(?:\\s*(?:et\\s+)?(\\d{2})(?:\\s*(?:c|ct|cts|centimes?))?)?)?$', 'i');
const AVANT = new RegExp('^' + NB + '\\s*(?:(' + EURO + ')(?:\\s*(?:et\\s+)?(\\d{2})(?=\\s)(?:\\s*(?:c|ct|cts|centimes?)(?=\\s))?)?)?\\s+(?:(?:de|des|du|en|pour|chez)\\s+|d[\'’])?(\\D.*)$', 'i');
export function phrase(t) {
  t = String(t == null ? '' : t).trim().replace(/\s+/g, ' '); if (t.length > 120) return null;
  let m = t.match(APRES), l, n, e, c;
  if (m) [, l, n, e, c] = m; else { m = t.match(AVANT); if (!m) return null; [, n, e, c, l] = m; }
  if (!e && /^(19|20)\d\d$/.test(n)) return null;
  if (c && /[.,]\d{1,2}$/.test(n)) return null;
  const a = r2(nombre(n) + (c ? +c / 100 : 0)); l = l.replace(/[\s:,;-]+$/, '').trim();
  return a > 0 && /\p{L}/u.test(l) ? { l, a } : null;
}
