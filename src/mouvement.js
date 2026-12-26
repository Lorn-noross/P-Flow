// Patch 14 : la fenêtre du + (et les panneaux) part du bouton comme une bulle, et ce qu'elle contient change en douceur.
// Le reste de l'appli (écrans, barre du bas, mois, montants, menus) garde ses animations d'avant : les nouvelles, essayées dans les APK de
// test 1 et 2, bloquaient l'image ~100 ms en plein mouvement sur le téléphone du propriétaire (vidéos du 26/12/2026). Ne pas les remettre
// sans les avoir mesurées sur un vrai téléphone. Tout est coupé par « Effets réduits » (motionOK).
export const MV = { ouvre: 1, listes: 1, haut: 1 }; // coupés un par un par les tests
let H = null; // outils de main.js : anim, springPts, SPR, motionOK, enVerre
export const mvOn = k => !!(H && MV[k] && H.motionOK());
export function mvSync() { const c = document.documentElement.classList; for (const k in MV) c.toggle('mv-' + k, mvOn(k)); }
const q = (s, r) => (r || document).querySelector(s), qa = (s, r) => Array.from((r || document).querySelectorAll(s));
const born = (x, a, b) => Math.max(a, Math.min(b, x));
const ZERO = 0.01; // ce qui apparaît part de là, jamais de 0 : à 0, le téléphone ne le dessine pas d'avance et il manque sur les premières images
export function initMouvement(h) { H = h; mvSync(); fenInit(); }

/* ---------- 1. la fenêtre s'ouvre depuis ce qu'on touche, et y retourne ---------- */
// Une bulle (retour du propriétaire, 26/12/2026) : ronde, à la taille du bouton touché, elle s'étire petit à petit jusqu'à devenir la fenêtre ;
// à la fermeture, la fenêtre se resserre, redevient ronde et rentre dans le bouton. Sa forme n'est jamais redessinée (retour du 25/12/2026 :
// « elle saccade ») : quatre disques pour les coins et deux bandes, seulement déplacés et agrandis par le processeur graphique. Le contenu
// apparaît quand la bulle est assez grande pour lui. Le flou du verre est remplacé par un fond plein, puis revient en fondu.
let tap = null;
document.addEventListener('click', e => { const el = e.target.closest('button,.row,[data-act]'); if (el) tap = { el: q('.qi', el) || el, t: performance.now() }; }, true);
const retrouve = o => (o.el.isConnected ? o.el : o.id ? q('.view:not([hidden]) [data-act="' + o.act + '"][data-id="' + CSS.escape(o.id) + '"]') : null);
const elt = (cls, n) => { const i = document.createElement('i'); i.className = cls; i.setAttribute('aria-hidden', 'true'); for (let k = 0; k < (n || 0); k++) i.appendChild(document.createElement('i')); return i; };
const opaque = c => !/transparent|rgba\([^)]*, ?0?(\.\d+)?\)|\/ ?0?(\.\d+)?\)/.test(c);
const rayon = (el, w, h) => { const v = getComputedStyle(el).borderTopLeftRadius, n = parseFloat(v) || 0; return Math.min(v.includes('%') ? Math.min(w, h) * n / 100 : n, w / 2, h / 2); };
// Couleur pleine du bouton touché (null : il n'a pas de fond, la bulle apparaît alors en fondu sous lui).
function teinte(el) {
  if (el.matches('.fab,.btn.primary')) return 'var(--accent)';
  const cs = getComputedStyle(el), c = cs.getPropertyValue('--q').trim();
  if (c && el.matches('.qi') && document.documentElement.hasAttribute('data-look')) return document.documentElement.dataset.scheme === 'dark' ? 'color-mix(in srgb,' + c + ' 62%,var(--mv-fond))' : c;
  return opaque(cs.backgroundColor) ? cs.backgroundColor : null;
}
const R0 = 64; // rayon des disques, avant agrandissement (mouvement.css)
const six = f => { // les six morceaux d'un rectangle arrondi { x, y, w, h, r }
  const { x, y, w, h, r } = f, d = (a, b) => 'translate(' + a.toFixed(2) + 'px,' + b.toFixed(2) + 'px) scale(' + (r / R0).toFixed(4) + ')', b = (a, c, l, t) => 'translate(' + a.toFixed(2) + 'px,' + c.toFixed(2) + 'px) scale(' + Math.max(0, l / 100).toFixed(4) + ',' + Math.max(0, t / 100).toFixed(4) + ')';
  return [d(x + r, y + r), d(x + w - r, y + r), d(x + r, y + h - r), d(x + w - r, y + h - r), b(x + r, y - 0.5, w - 2 * r, h + 1), b(x - 0.5, y + r, w + 1, h - 2 * r)]; // un demi-pixel de plus : bandes et disques se rejoignent sans cran
};
// Forme entre le bouton o et la fenêtre f ; a et b : ce qu'il reste à parcourir en largeur et en hauteur (1 = bouton, 0 = fenêtre).
function forme(o, f, a, b) {
  const m = (u, v, k) => v + (u - v) * k, w = Math.max(2, m(o.w, f.w, a)), h = Math.max(2, m(o.h, f.h, b)), k = born(Math.max(a, b), 0, 1), l = Math.min(w, h) / 2;
  return { x: m(o.x, f.x, a), y: m(o.y, f.y, b), w, h, r: born(f.r + (l * o.rond - f.r) * k * k * (3 - 2 * k), 0, l) };
}
// Calques fixes (vidéo du propriétaire, 26/12/2026 : « ça clignote, comme s'il y avait des actualisations »). Quand un morceau animé rejoint
// son calque d'origine, ou qu'un fond apparaît sur une fenêtre déjà affichée, le téléphone redessine tout et montre une image vide. Donc rien
// ne change de calque tant que c'est à l'écran : le verre et le voile de chaque fenêtre sont des éléments à part, posés une fois pour toutes,
// et chaque champ garde son propre calque (`couches`). Pendant un mouvement, seuls transform et opacity changent.
const FEN = new Map();
export const verre = sheet => { const F = FEN.get(sheet); return F && mvOn('ouvre') ? F.g : null; };
function cadre(sheet) { // le verre suit la taille de sa fenêtre, dans la même image
  const F = FEN.get(sheet), b = F.b; if (b.hidden) return; const cs = getComputedStyle(sheet), w = parseFloat(cs.width), h = parseFloat(cs.height), B = b.getBoundingClientRect();
  F.r = { x: (B.width - w) / 2, y: getComputedStyle(b).alignItems === 'center' ? (B.height - h) / 2 : B.height - h, w, h }; const g = F.g.style;
  g.left = F.r.x + 'px'; g.top = F.r.y + 'px'; g.width = w + 'px'; g.height = h + 'px';
}
function fenInit() {
  for (const [b, f] of [['#sheet-bg', '#sheet'], ['#panel-bg', '#panel']]) {
    const B0 = q(b), S0 = q(f); if (!B0 || !S0) continue;
    const v = elt('mv-voile'), g = elt('sheet mv-verre'); B0.prepend(v, g); FEN.set(S0, { b: B0, g, v });
    if (window.ResizeObserver) { const o = new ResizeObserver(() => { if (mvOn('ouvre')) cadre(S0); }); o.observe(S0); o.observe(B0); }
  }
}
const couches = b => pieces(b).forEach(e => { if (e.style.willChange !== 'transform') e.style.willChange = 'transform'; });
function range(back, sheet) { qa('.mv-c', back).forEach(x => x.remove()); sheet.style.transformOrigin = ''; }
export const enMouvement = back => !!(back && back._vol);
const boite = (O, B) => ({ x: O.left - B.left, y: O.top - B.top, w: O.width, h: O.height });
// Joue le trajet P = [{ t, a, b }…] : bulle, contenu, voile, verre. sens : 1 ouvre, -1 ferme. de : état de départ (fermée en pleine ouverture).
// Tout est programmé d'un coup, jusqu'au retour du verre : à la fin du mouvement, la page n'a plus rien à faire.
function vole(back, sheet, el, O, P, sens, de, dy) {
  const W = FEN.get(sheet); if (!W) return null; cadre(sheet);
  const { g, v } = W, B = back.getBoundingClientRect(), n = W.r, cs = getComputedStyle(g), plein = opaque(cs.backgroundColor) && !H.enVerre() ? cs.backgroundColor : 'var(--mv-fond)', col = teinte(el);
  const gop = +cs.opacity; [g, v].forEach(e => e.getAnimations().forEach(a => a.cancel())); qa('.mv-c', back).forEach(x => x.remove());
  const o = boite(O, B), f = Object.assign({}, n); o.rond = rayon(el, o.w, o.h) / (Math.min(o.w, o.h) / 2);
  f.r = rayon(g, f.w, f.h); if (!parseFloat(cs.borderBottomLeftRadius)) f.h += f.r; // fenêtre posée en bas de l'écran : ses coins du bas restent dessous
  f.y += dy || 0; const dep = de ? de.f : f, T = P[P.length - 1].t, D = Math.round(T * 1000), F = P.map(p => forme(o, dep, p.a, p.b));
  const c1 = elt('mv-c', 6), c2 = col && elt('mv-c', 6); c1.style.color = plein; if (c2) c2.style.color = col;
  g.before(...[c1, c2].filter(Boolean)); sheet.style.transformOrigin = '0 0';
  // contenu : toujours entier dans la bulle, donc à l'échelle du plus petit côté
  const taille = k => Math.min(k.w / n.w, k.h / f.h, 1.02), vis = F.map((k, i) => (sens > 0 ? born((taille(k) - 0.5) / 0.36, ZERO, 1) : Math.min(de ? de.vis : 1, born(1 - P[i].t / 0.13, 0, 1))));
  const a = H.anim(sheet, F.map((k, i) => { const z = taille(k); return { transform: 'translate(' + (k.x + (k.w - n.w * z) / 2 - n.x).toFixed(2) + 'px,' + (k.y - n.y).toFixed(2) + 'px) scale(' + z.toFixed(4) + ')', opacity: +vis[i].toFixed(3), offset: P[i].t / T }; }), { duration: D, easing: 'linear', fill: sens > 0 ? 'none' : 'forwards' });
  if (!a) { range(back, sheet); return null; }
  const M = F.map(six), opt = { duration: D, easing: 'linear', fill: 'both' };
  for (const c of [c1, c2]) if (c) for (let i = 0; i < 6; i++) H.anim(c.children[i], M.map((m, j) => ({ transform: m[i], offset: P[j].t / T })), opt);
  const fondu = (e, a0, a1, d, dl) => H.anim(e, [{ opacity: a0 }, { opacity: a1 }], { duration: d, delay: dl || 0, easing: 'ease-in-out', fill: 'both' });
  const V = back._vol = { a, etat: () => { const i = born(Math.round((a.currentTime || 0) / D * (F.length - 1)), 0, F.length - 1); return { f: F[i], vis: vis[i], t: a.currentTime || 0 }; } };
  if (sens > 0) {
    if (c2) fondu(c2, 1, 0, 190); else fondu(c1, ZERO, 1, 140);
    fondu(v, ZERO, 1, 280); fondu(g, ZERO, 1, D * 0.25, D * 0.75); V.b = bulle(el, O, 1, 0);
    // la bulle pleine reste sous le verre, puis s'efface : on passe de l'une à l'autre sans le voir
    const x = H.anim(c1, [{ opacity: 1 }, { opacity: 0 }], { duration: 240, delay: D + 30, easing: 'ease-out', fill: 'forwards' }), ote = () => { c1.remove(); if (c2) c2.remove(); }; if (x) x.finished.then(ote, ote);
  } else {
    const pose = P.find(p => Math.min(p.a, p.b) > 0.93) || P[P.length - 1], fin = Math.min(pose.t * 1000, D - 150); // la bulle touche le bouton : il réapparaît par-dessus
    if (c2) fondu(c2, de ? born(1 - de.t / 190, ZERO, 1) : ZERO, 1, 190, 70);
    fondu(v, de ? born(de.t / 280, 0, 1) : 1, 0, D * 0.75); fondu(g, gop, 0, 80); V.b = bulle(el, O, -1, fin);
    [c1, c2].forEach(c => { if (c) H.anim(c, [{ opacity: 1 }, { opacity: 0 }], { duration: 90, delay: Math.max(fin + 60, 270), easing: 'linear', fill: 'forwards' }); });
  }
  return a;
}
// Trajet d'un ressort. La hauteur attend la largeur : la bulle reste ronde au début, puis devient la fenêtre (et l'inverse à la fermeture).
const trajet = (k, c, sens) => H.springPts(k, c, 1, 0).map(p => { const a = sens > 0 ? p.x : 1 - p.x; return { t: p.t, a, b: 1 - Math.pow(Math.max(0, 1 - a), 1.5) }; });
export function ouvre(back, sheet) {
  const W = FEN.get(sheet); if (W) [W.g, W.v].forEach(e => e.getAnimations().forEach(a => a.cancel()));
  if (mvOn('ouvre')) { couches(sheet); cadre(sheet); }
  if (back._vol) { if (back._vol.b) back._vol.b(); back._vol = null; } range(back, sheet);
  if (back._mv) { const e = retrouve(back._mv); if (e) e.style.visibility = ''; back._mv = null; }
  if (!mvOn('ouvre') || !tap || performance.now() - tap.t > 700 || !tap.el.isConnected || sheet.contains(tap.el)) return null;
  const el = tap.el, O = el.getBoundingClientRect();
  if (!O.width || O.bottom < 0 || O.top > innerHeight) return null;
  const a = vole(back, sheet, el, O, trajet(175, 24.5, 1), 1); if (!a) return null;
  const V = back._vol; back._mv = { el, act: el.dataset.act, id: el.dataset.id };
  a.finished.then(() => { if (back._vol !== V) return; back._vol = null; sheet.style.transformOrigin = ''; }, () => {});
  return a;
}
// Une copie n'est jamais prise pour l'original : ni nom, ni action.
const anonyme = c => { [c, ...qa('[id],[data-act],[data-id]', c)].forEach(x => ['id', 'data-act', 'data-id'].forEach(n => x.removeAttribute(n))); return c; };
// Le bouton lui-même : une copie, à sa place exacte, qui s'efface dans la bulle (ou en ressort). Rangée dans des enveloppes sans boîte aux
// mêmes classes que ses parents, elle garde son style. Renvoie de quoi tout remettre en place.
function bulle(el, O, sens, dl) {
  const c = anonyme(el.cloneNode(true));
  const k = el.offsetWidth ? O.width / el.offsetWidth : 1; // bouton encore gonflé par le doigt : la copie part de la même taille
  c.classList.add('mv-b'); c.setAttribute('aria-hidden', 'true'); c.inert = true; c.style.cssText = 'left:' + (O.left + O.width / 2 - O.width / k / 2) + 'px;top:' + (O.top + O.height / 2 - O.height / k / 2) + 'px;width:' + O.width / k + 'px;height:' + O.height / k + 'px';
  let E = c; for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const w = anonyme(p.cloneNode(false)); w.style.cssText = 'display:contents'; w.appendChild(E); E = w; }
  E.classList.add('mv-env'); document.body.appendChild(E); el.style.visibility = 'hidden';
  const s = 'scale(' + k.toFixed(4) + ')', large = O.width > 120;
  const a = H.anim(c, sens > 0 ? [{ transform: s, opacity: 1 }, { transform: 'scale(' + (k * (large ? 1 : 1.12)).toFixed(4) + ')', opacity: 0 }] : [{ transform: large ? 'none' : 'scale(.86)', opacity: ZERO }, { transform: 'scale(1)', opacity: 1 }], { duration: sens > 0 ? (large ? 200 : 140) : 130, delay: dl, easing: 'ease-out', fill: 'both' });
  const ote = () => { E.remove(); if (sens < 0) el.style.visibility = ''; }; if (sens > 0 && a) a.finished.then(ote, ote); else if (sens > 0) ote();
  return ote;
}
export function ferme(back, sheet, fromY) {
  const o = back._mv, W = back._vol; let de = null; back._mv = null;
  if (W) { de = W.etat(); if (W.b) W.b(); W.a.cancel(); back._vol = null; } // fermée en pleine ouverture : elle repart de la forme affichée
  if (!o) { range(back, sheet); return null; }
  const el = retrouve(o); if (el) el.style.visibility = ''; if (o.el !== el) o.el.style.visibility = '';
  const O = el && el.getBoundingClientRect();
  if (!mvOn('ouvre') || !O || !O.width || O.bottom < 40 || O.top > innerHeight - 10 || o.perdu) { range(back, sheet); return null; }
  const a = vole(back, sheet, el, O, trajet(200, 27, -1), -1, de, fromY); if (!a) return null;
  const V = back._vol, W2 = FEN.get(sheet), fin = () => { V.b(); if (back._vol !== V) return; back._vol = null; range(back, sheet); [W2.g, W2.v].forEach(e => e.getAnimations().forEach(x => x.cancel())); };
  a.finished.then(() => setTimeout(fin, 0), fin);
  return a;
}
export const sansRetour = back => { if (back._mv) back._mv.perdu = true; }; // élément supprimé : la fenêtre redescend

/* ---------- 2. dans une fenêtre, rien ne coupe net ---------- */
// Retour du propriétaire (25/12/2026) : « en passant de Dépense à Revenu ou Épargne, ça coupe net ». On compare la fenêtre juste avant et juste
// après tout changement (MutationObserver : avant l'affichage). Elle change de taille progressivement, ce qui apparaît grossit en douceur, ce
// qui part rétrécit, le reste glisse à sa nouvelle place. Transform et opacité seulement. Les écrans, eux, gardent leurs animations d'avant.
const PIECE = '.row,.group-head,.card-head,.seg,.field,.check,.btn-row,.sheet-head,.sheet-actions,.hint,.error,.preview,.stack-s,.tbl-wrap,.big,.rp-line,.rp-bar,.btn,h3,p,label,dl>div';
const VIF = { memo: new Map(), saisie: -1e6, t: -1e6 };
const montre = e => e.offsetHeight > 0 && e.offsetWidth > 0;
function pieces(box) {
  const out = [], va = e => { for (const k of e.children) { if (/(^| )mv-/.test(k.className && k.className.baseVal === undefined ? k.className : '') || k.classList.contains('seg-ind') || !montre(k)) continue; if (k.matches(PIECE) || !k.querySelector(PIECE)) out.push(k); else va(k); } };
  va(box); return out;
}
const ecart = (e, box) => { let x = 0, y = 0; for (let n = e; n && n !== box; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x, y }; };
const signe = e => (e.querySelector('.big') ? '' : e.textContent) + '|' + qa('input[placeholder]', e).map(i => i.placeholder).join() + (e.className || '');
const nomDe = e => (e.id ? '#' + e.id : e.dataset.id ? e.dataset.act + e.dataset.id : null);
const ouvertes = () => Array.from(FEN).filter(([, F]) => !F.b.hidden && !F.b.dataset.closing && !F.b._vol).map(([f]) => f);
function photo(copies) { // chaque fenêtre ouverte : sa taille, et la place de tout ce qu'elle contient
  const m = new Map(), H0 = innerHeight;
  for (const b of ouvertes()) {
    const r = b.getBoundingClientRect();
    m.set(b, { y: r.top, h: b.offsetHeight, s: b.scrollTop, P: pieces(b).map(e => { const d = ecart(e, b); return { e, k: nomDe(e), x: d.x, y: d.y, w: e.offsetWidth, h: e.offsetHeight, t: signe(e), b: e.matches('.seg') ? Array.from(e.children).filter(x => x.tagName === 'BUTTON' && x.offsetWidth).map(x => [x, x.offsetLeft + x.offsetWidth / 2]) : null, c: copies && d.y + r.top < H0 + 60 && d.y + r.top + e.offsetHeight > -60 ? copie(e, b) : null }; }) });
  }
  return m;
}
// Copie d'un élément, dans des enveloppes sans boîte aux mêmes classes que ses parents : elle garde son style une fois rangée à part.
function copie(e, box) { const c = anonyme(e.cloneNode(true)); c._env = []; for (let p = e.parentElement; p && p !== box; p = p.parentElement) { const w = p.cloneNode(false); w.removeAttribute('id'); w.style.cssText = 'display:contents'; c._env.push(w); } return c; }
const memorise = copies => { if (mvOn('listes')) VIF.memo = photo(copies); };
const cale = e => { const m = getComputedStyle(e).transform.match(/-?[\d.]+(e-?\d+)?/g); return m ? +m[m.length === 16 ? 13 : 5] || 0 : 0; };
function compare() {
  const M = VIF.memo, N = photo(false), saisie = performance.now() - VIF.saisie < 120, S = H.SPR.douce, T = S[S.length - 1].t, D = Math.round(T * 1000), ressort = (e, fn, fill) => H.anim(e, S.map(p => Object.assign(fn(p), { offset: p.t / T })), { duration: D, easing: 'linear', fill: fill || 'none' });
  const glisse = (e, dy) => { const d = dy + cale(e); if (Math.abs(d) >= 0.7) ressort(e, p => ({ transform: 'translateY(' + (d * p.x).toFixed(2) + 'px)' })); };
  const nait = (e, dy, tard) => { if (e.getAnimations().length) return; e.style.transformOrigin = '50% 0'; const a = ressort(e, p => ({ transform: 'translateY(' + ((dy || 0) * p.x).toFixed(2) + 'px) scale(' + (1 - 0.1 * p.x).toFixed(4) + ')', opacity: +born((p.t - 0.04 - (tard || 0)) / 0.2, ZERO, 1).toFixed(3) })); if (a) a.finished.then(() => { e.style.transformOrigin = ''; }, () => {}); };
  const part = (box, c, u, dy) => { // ce qui n'est plus là : une copie s'efface à la même place, ou en suivant ce qui la remplace (`va`)
    if (!c) return; c.className += ' mv-g'; c.setAttribute('aria-hidden', 'true'); c.inert = true;
    c.style.cssText += ';left:' + (u.x - box.clientLeft) + 'px;top:' + (u.y + dy - box.clientTop) + 'px;width:' + (u.w + 1) + 'px;height:' + u.h + 'px'; const E = c._env.reduce((n, w) => { w.appendChild(n); return w; }, c); if (E !== c) E.className += ' mv-env'; box.appendChild(E);
    const a = u.va != null ? ressort(c, p => ({ transform: 'translateY(' + (-u.va * (1 - p.x)).toFixed(2) + 'px)', opacity: +born(1 - p.t / 0.13, 0, 1).toFixed(3) }), 'forwards') : H.anim(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.92)' }], { duration: 180, easing: 'cubic-bezier(.4,0,.7,1)', fill: 'forwards' }), ote = () => E.remove(); if (a) a.finished.then(ote, ote); else ote();
  };
  N.forEach((n, b) => {
    couches(b); const o = M.get(b); if (!o) return;
    qa('.mv-c', b.parentElement).forEach(x => x.remove());
    if (b.scrollHeight <= b.clientHeight + 1) { b.style.overflow = 'visible'; clearTimeout(b._ov); b._ov = setTimeout(() => { b.style.overflow = ''; }, D + 40); } // elle rétrécit : ce qui part au-dessus n'est pas coupé
    if (Math.abs(o.h - n.h) > 1) etire(b, ressort);
    if (o.s || b.scrollTop) return;
    const base = o.y - n.y; // calée en bas : son haut a bougé, pas ce qu'elle contient
    const reste = new Set(o.P), par = new Map(o.P.map(u => [u.e, u])), parK = new Map(o.P.filter(u => u.k).map(u => [u.k, u])), Q = [];
    n.P.forEach(u => { const a = par.get(u.e) || (u.k && parK.get(u.k)); if (a && reste.has(a)) { reste.delete(a); Q.push([u, a]); } else Q.push([u, null]); });
    const trouve = ok => Q.forEach(c => { if (!c[1]) for (const a of reste) if (ok(a, c[0])) { reste.delete(a); c[1] = a; return; } });
    trouve((a, u) => a.t === u.t && a.h === u.h); trouve((a, u) => !a.k && !u.k && a.e.tagName === u.e.tagName && Math.abs(a.y + base - u.y) < 30);
    let d = base;
    Q.forEach(([u, a]) => {
      if (!a) { nait(u.e, d, n.h > o.h ? 0.2 * born((u.y + u.h - o.h) / (n.h - o.h), 0, 1) : 0); return; } // pas avant que la fenêtre ait grandi jusque-là
      d = a.y + base - u.y; glisse(u.e, d);
      if (a.t === u.t && a.c && !u.c) u.c = a.c; // inchangé : sa copie resservira si la suite du rendu le modifie
      if (a.b && u.b && a.b.length !== u.b.length) u.b.forEach(([x, c]) => { const v = a.b.find(z => z[0] === x || z[0].textContent === x.textContent); if (!v) { nait(x, 0); return; } const dx = v[1] - c; if (Math.abs(dx) > 1) ressort(x, p => ({ transform: 'translateX(' + (dx * p.x).toFixed(2) + 'px)' })); });
      if (a.t !== u.t && !saisie && a.c && !u.e.matches('.big,.seg') && !u.e.querySelector('.big')) { // même place, autre contenu : fondu de l'un à l'autre
        part(b, a.c, Object.assign({}, a, { va: d }), base); if (!u.e.getAnimations().some(x => x.effect.getKeyframes().some(k => k.opacity != null && k.opacity !== '1'))) H.anim(u.e, [{ opacity: ZERO }, { opacity: 1 }], { duration: 170, delay: 40, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'backwards' });
      }
    });
    if (!saisie || reste.size < 4) reste.forEach(u => part(b, u.c, u, base));
  });
  VIF.memo = N; VIF.t = performance.now(); clearTimeout(VIF.r); VIF.r = setTimeout(() => memorise(false), 650);
}
// Le verre de la fenêtre est déjà un calque à part (`verre`) : il s'étire de l'ancienne taille à la nouvelle.
function etire(b, ressort) {
  const F = FEN.get(b), g = F.g, t = getComputedStyle(g).transform, m = (t.match(/-?[\d.]+(e-?\d+)?/g) || [1, 0, 0, 1, 0, 0]).map(Number), av = F.r; if (!av) return cadre(b);
  const fige = t !== 'none', h0 = av.h * (fige ? m[3] : 1), y0 = av.y + (fige ? m[5] : 0); // changée en plein mouvement : on repart de la taille affichée
  g.getAnimations().forEach(a => { if (a.effect.getKeyframes().some(k => k.transform)) a.cancel(); }); cadre(b); const k = h0 / F.r.h, y = y0 - F.r.y;
  ressort(g, p => ({ transform: 'translateY(' + (y * p.x).toFixed(2) + 'px) scaleY(' + (1 + (k - 1) * p.x).toFixed(5) + ')' }));
}
const nous = r => { const L = [...r.addedNodes, ...r.removedNodes]; return r.type === 'childList' ? L.length && L.every(n => n.nodeType === 1 && /(^| )(mv-|seg-ind)/.test(n.getAttribute('class') || '') || n.nodeType === 8) || !!r.target.closest('.big,.mv-g') : r.type === 'characterData' ? !r.target.parentElement || !!r.target.parentElement.closest('.big,.mv-g') : !!r.target.closest('.mv-g'); };
export function listesInit() {
  const mo = new MutationObserver(R => { if (mvOn('listes') && !R.every(nous) && ouvertes().length) compare(); });
  FEN.forEach((F, f) => mo.observe(f, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] }));
  // La photo « avant », avec une copie de ce qui est à l'écran, est prise au toucher, avant que quoi que ce soit ne change.
  addEventListener('click', () => { if (ouvertes().length && performance.now() - VIF.t > 60) memorise(true); }, true);
  addEventListener('input', () => { VIF.saisie = performance.now(); }, true);
  addEventListener('resize', () => { clearTimeout(VIF.r); VIF.r = setTimeout(() => memorise(false), 200); });
}

/* ---------- 3. le montant se range en haut quand on défile ---------- */
export function hautInit() {
  const el = q('#hero-amount'); if (!el || !window.IntersectionObserver) return;
  new IntersectionObserver(es => { const e = es[es.length - 1]; document.documentElement.classList.toggle('mv-h', !e.isIntersecting && e.boundingClientRect.top < 80 && e.boundingClientRect.height > 0); }, { rootMargin: '-52px 0px 0px 0px', threshold: 0 }).observe(el);
}
