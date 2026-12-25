// Patch 14 : mouvements « goutte d'eau » du thème de base (proposés au propriétaire le 25/12/2026, à valider idée par idée).
// Chaque idée se coupe à part (MV) : la démo compare avant et après. Tout est coupé par « Effets réduits » (motionOK).
export const MV = { barre: 1, ouvre: 1, glisse: 1, chiffres: 1, doigt: 1, listes: 1, haut: 1 };
let H = null; // outils de main.js : anim, springPts, springAnim, SPR, motionOK
// La goutte de la barre et la lumière sous le doigt sont du verre : seulement dans ce style. Les autres mouvements valent partout.
const VERRE = ['barre', 'doigt'];
export const mvOn = k => !!(H && MV[k] && H.motionOK() && (H.enVerre() || !VERRE.includes(k)));
export function mvSync() { const c = document.documentElement.classList; for (const k in MV) c.toggle('mv-' + k, mvOn(k)); }
const q = (s, r) => (r || document).querySelector(s), qa = (s, r) => Array.from((r || document).querySelectorAll(s));
const born = (x, a, b) => Math.max(a, Math.min(b, x));
let TR = [];
export function initMouvement(h) {
  H = h;
  TR = [0, 1, 2, 3, 4, 5, 6].map(i => H.springPts(240 - i * 20, 23 - i * 0.7, 1, 0)); // chaque bloc suit le précédent, un peu plus mou
  mvSync(); barreInit(); doigtInit();
  const pret = () => { if (mvOn('barre')) goutteEl(); }; // loupe préparée au repos, pas au premier toucher
  (window.requestIdleCallback || (f => setTimeout(f, 900)))(pret, { timeout: 3000 });
}

/* ---------- 1. barre du bas : la goutte se soulève, suit le doigt et grossit ce qu'elle survole ---------- */
const B = { x: null, v: 0, to: 0, w: 0, l: 0, lv: 0, raf: 0, t: 0, drag: null, clic: 0, el: null, key: '', vol: null, dec: false };
const barre = () => q('.tabbar'), onglets = () => qa('.tabbar button[data-view]'), actif = () => q('.tabbar button[aria-current="page"]');
function goutteEl() {
  const bar = barre(); if (!bar) return null;
  if (!B.el) { B.el = document.createElement('i'); B.el.className = 'tab-lens'; B.el.setAttribute('aria-hidden', 'true'); bar.appendChild(B.el); }
  const w = Math.round(B.w * 1.24), h = bar.offsetHeight + 8, key = w + 'x' + h;
  if (B.w && B.key !== key) { B.key = key; B.f = ''; B.el.style.width = w + 'px'; B.el.style.height = h + 'px'; B.el.style.marginLeft = (B.w - w) / 2 + 'px'; }
  if (B.w && B.f !== key && document.documentElement.classList.contains('lg')) { B.f = key; const id = loupe(w, h); if (id) B.el.style.setProperty('--loupe', 'url(#' + id + ')'); }
  return B.el;
}
// Loupe : le centre grossit (×1,2), le bord bombé replie ce qui l'entoure, avec un très léger arc-en-ciel (les trois couleurs
// ne sont pas déviées pareil). Une seule carte par taille de barre.
function loupe(w, h) {
  if (!document.documentElement.classList.contains('lg')) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (!g) return null;
  const im = g.createImageData(w, h), D = im.data, r = h / 2, ax = w / 2 - r, b = h * 0.44, M = 17;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2, qx = Math.max(0, Math.abs(px) - ax), L = Math.hypot(qx, py) || 1, d = r - L;
    const nx = Math.sign(px) * qx / L, ny = py / L, s = born(d / b, 0, 1), k = Math.pow(1 - s, 2.6) * 12, z = 0.17 * s * s * (3 - 2 * s);
    const dx = -px * z - nx * k, dy = -py * z - ny * k, i = (y * w + x) * 4;
    D[i] = 128 + born(dx / M, -1, 1) * 127; D[i + 1] = 128 + born(dy / M, -1, 1) * 127; D[i + 2] = 128; D[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const id = 'loupe', old = document.getElementById(id); if (old) old.closest('svg').remove();
  const s = (nom, k, n) => '<feDisplacementMap in="SourceGraphic" in2="m" scale="' + (2 * M * k).toFixed(1) + '" xChannelSelector="R" yChannelSelector="G"/><feColorMatrix type="matrix" values="' + n + '" result="' + nom + '"/>';
  const box = document.createElement('div');
  box.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="' + id + '" x="0" y="0" width="' + w + '" height="' + h + '" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">' +
    '<feImage href="' + c.toDataURL('image/png') + '" x="0" y="0" width="' + w + '" height="' + h + '" preserveAspectRatio="none" result="m"/>' +
    s('cr', 0.95, '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0') + s('cv', 1, '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0') + s('cb', 1.05, '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0') +
    '<feBlend in="cr" in2="cv" mode="screen" result="rg"/><feBlend in="rg" in2="cb" mode="screen"/><feGaussianBlur stdDeviation="0.35"/></filter></svg>';
  document.body.appendChild(box.firstChild);
  return id;
}
const pose = (x, v, l) => { // aspect de la goutte pour une position, une vitesse et une hauteur données
  const s = 1 + Math.min(0.24, Math.abs(v) / 3600), p = 1 / Math.sqrt(s), h = Math.max(0, l), z = 0.72 + 0.28 * h, tx = 'translateX(' + x.toFixed(2) + 'px)';
  return [{ transform: tx, opacity: +born(1 - h * 1.5, 0, 1).toFixed(3) }, { transform: tx + ' scale(' + (z * s).toFixed(4) + ',' + (z * p).toFixed(4) + ')', opacity: +born(h * 2.2, 0, 1).toFixed(3) }];
};
function pas(o, dt, tenu) { // un pas de ressort ; tenue par le doigt : plus ferme et soulevée
  const k = tenu ? 520 : 250, c = tenu ? 40 : 24, up = tenu || Math.abs(o.x - B.to) > B.w * 0.4 ? 1 : 0;
  while (dt > 1e-6) {
    const h = Math.min(dt, 0.004); dt -= h;
    o.v += (-k * (o.x - B.to) - c * o.v) * h; o.x += o.v * h;
    o.lv += (-320 * (o.l - up) - (up ? 30 : 26) * o.lv) * h; o.l += o.lv * h;
  }
}
const calme = (o, l) => Math.abs(o.x - B.to) < 0.3 && Math.abs(o.v) < 6 && Math.abs(o.l - l) < 0.01 && Math.abs(o.lv) < 0.1;
function barreDraw() {
  const ind = q('.tab-ind'), el = goutteEl(); if (!ind || !el) return;
  const [a, b] = pose(B.x, B.v, B.l); ind.style.transformOrigin = ''; Object.assign(ind.style, a); Object.assign(el.style, b);
}
// Où en est la goutte en ce moment (elle peut être en plein vol) : point de départ du mouvement suivant, sans à-coup.
function barreLis() {
  if (B.vol) {
    const V = B.vol; B.vol = null; const f = born((V.a.currentTime || 0) / 1000 * 60, 0, V.T.length - 1), i = Math.floor(f), m = V.T[i], n = V.T[Math.min(i + 1, V.T.length - 1)], r = f - i;
    for (const k of ['x', 'v', 'l', 'lv']) B[k] = m[k] + (n[k] - m[k]) * r;
    barreDraw(); V.a.cancel(); V.b.cancel();
  }
  if (B.raf) { cancelAnimationFrame(B.raf); B.raf = 0; }
}
// Retour du propriétaire (25/12/2026, « micro-freeze ») : toute la course est calculée d'avance puis confiée au processeur graphique
// (Web Animations, transform et opacité). L'appli peut préparer l'écran suivant : la goutte ne s'arrête pas. Seul le doigt qui tire passe par barreTick.
function barreVol(tenu) {
  barreLis(); const ind = q('.tab-ind'), el = goutteEl(); if (!ind || !el) return;
  const o = { x: B.x, v: B.v, l: B.l, lv: B.lv }, T = [Object.assign({}, o)];
  while (T.length < 110) { pas(o, 1 / 60, tenu); T.push(Object.assign({}, o)); if (calme(o, tenu ? 1 : 0)) break; }
  Object.assign(T[T.length - 1], { x: B.to, v: 0, l: tenu ? 1 : 0, lv: 0 });
  const K = T.map(t => pose(t.x, t.v, t.l)), opt = { duration: (T.length - 1) / 60 * 1000, easing: 'linear', fill: 'forwards' };
  const a = H.anim(ind, K.map(k => k[0]), opt), b = H.anim(el, K.map(k => k[1]), opt); if (!a || !b) { Object.assign(B, T[T.length - 1]); barreDraw(); return; }
  const V = B.vol = { a, b, T, tenu, to: B.to };
  a.finished.then(() => { if (B.vol !== V) return; B.vol = null; Object.assign(B, V.T[V.T.length - 1]); barreDraw(); if (!tenu) ind.style.opacity = ''; a.cancel(); b.cancel(); }, () => {});
}
function barreTick(t) {
  const dt = Math.min(0.034, (t - B.t) / 1000 || 0.016); B.t = t;
  pas(B, dt, true); barreDraw(); B.raf = B.drag ? requestAnimationFrame(barreTick) : 0;
}
const barreSuit = () => { if (B.raf) return; barreLis(); B.t = performance.now(); B.raf = requestAnimationFrame(barreTick); };
// Appelée par positionIndicator : renvoie vrai si la goutte s'en charge.
export function barrePlace(x, w, anime) {
  if (!mvOn('barre')) { barreLis(); if (B.el) B.el.style.opacity = 0; B.x = x; B.v = B.l = B.lv = 0; const i = q('.tab-ind'); if (i) i.style.opacity = ''; return false; }
  const change = B.to !== x || B.dec; B.w = w; B.to = x; B.dec = false;
  if (B.x == null || !anime) { if (B.x == null || (!B.vol && !B.raf) || change) { barreLis(); B.x = x; B.v = B.l = B.lv = 0; barreDraw(); q('.tab-ind').style.opacity = ''; } return true; }
  if (!B.vol || B.vol.tenu || change) barreVol(false);
  return true;
}
export const barreDecale = dx => { if (B.x == null || !dx) return; barreLis(); B.x += dx; B.dec = true; };
function barreInit() {
  const bar = barre(); if (!bar) return;
  const pres = x => onglets().reduce((a, b) => (Math.abs(b.offsetLeft + b.offsetWidth / 2 - x) < Math.abs(a.offsetLeft + a.offsetWidth / 2 - x) ? b : a));
  const vise = b => { onglets().forEach(o => o.classList.toggle('vise', o === b)); bar.classList.toggle('tire', !!b); };
  bar.addEventListener('pointerdown', e => {
    const b = e.target.closest('button[data-view]'); if (!b || e.button > 0 || !mvOn('barre')) return;
    B.drag = { id: e.pointerId, x0: e.clientX, bouge: false }; B.to = b.offsetLeft; barreVol(true);
  });
  addEventListener('pointermove', e => {
    const d = B.drag; if (!d || e.pointerId !== d.id) return;
    if (!d.bouge && Math.abs(e.clientX - d.x0) < 9) return;
    d.bouge = true; barreSuit();
    const T = onglets(), a = T[0].offsetLeft, z = T[T.length - 1].offsetLeft, x = e.clientX - bar.getBoundingClientRect().left - B.w / 2;
    B.to = x < a ? a - Math.min(9, (a - x) * 0.2) : x > z ? z + Math.min(9, (x - z) * 0.2) : x;
    vise(pres(B.to + B.w / 2));
  });
  const fin = ok => e => {
    const d = B.drag; if (!d || e.pointerId !== d.id) return;
    B.drag = null; const b = pres(B.to + B.w / 2); vise(null);
    if (ok && d.bouge) { B.clic = performance.now(); if (b !== actif()) { H.setView(b.dataset.view); return; } }
    if (ok && !d.bouge) barreVol(false); // simple toucher : le « clic » qui suit change d'écran
    setTimeout(() => { const a = actif(); if (a && !B.drag && (B.to !== a.offsetLeft || !B.vol)) { B.to = a.offsetLeft; barreVol(false); } }, ok && !d.bouge ? 90 : 0);
  };
  addEventListener('pointerup', fin(true)); addEventListener('pointercancel', fin(false));
  bar.addEventListener('click', e => { if (performance.now() - B.clic < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
}

/* ---------- 2. tout s'ouvre depuis ce qu'on touche, et y retourne ---------- */
let tap = null;
document.addEventListener('click', e => { const el = e.target.closest('button,.row,[data-act]'); if (el) tap = { el: q('.qi', el) || el, t: performance.now() }; }, true);
const rayon = el => { const r = getComputedStyle(el).borderTopLeftRadius, b = el.getBoundingClientRect(); return Math.min(/%/.test(r) ? b.width / 2 : parseFloat(r) || 0, b.width / 2, b.height / 2); };
const retrouve = o => (o.el.isConnected ? o.el : o.id ? q('.view:not([hidden]) [data-act="' + o.act + '"][data-id="' + CSS.escape(o.id) + '"]') : null);
// Place de l'élément touché dans la fenêtre (au plus près) et décalage pour que les deux se superposent.
function siege(O, R) {
  const cx = born(O.left + O.width / 2 - R.left, O.width / 2, R.width - O.width / 2), cy = born(O.top + O.height / 2 - R.top, O.height / 2, R.height - O.height / 2);
  return { t: cy - O.height / 2, l: cx - O.width / 2, b: R.height - cy - O.height / 2, r: R.width - cx - O.width / 2, dx: O.left + O.width / 2 - R.left - cx, dy: O.top + O.height / 2 - R.top - cy };
}
function forme(g, r0, bas, dy0) { // p : 1 = l'élément touché, 0 = la fenêtre ; s'élargit d'abord, monte ensuite
  return p => {
    const y = Math.max(0, p), x = Math.pow(y, 1.75), r = 28 + (r0 - 28) * y + 90 * y * (1 - y), b = bas ? Math.min(r, 160 * y) : r, f = v => v.toFixed(1) + 'px ';
    return { clipPath: 'inset(' + f(g.t * y) + f(g.r * x) + f(g.b * y) + f(g.l * x) + 'round ' + f(r) + f(r) + f(b) + f(b) + ')', transform: 'translate(' + (g.dx * x).toFixed(1) + 'px,' + (g.dy * y + (dy0 || 0) * (1 - y) + (p < 0 ? 260 * p : 0)).toFixed(1) + 'px)' };
  };
}
function teinte(sheet, el, g, O) {
  const t = document.createElement('i'), c = el.cloneNode(true), cs = getComputedStyle(el), bgc = cs.backgroundColor;
  t.className = 'mv-t'; t.style.backgroundColor = /rgba\(.*, ?0(\.\d+)?\)|transparent/.test(bgc) ? 'var(--surface)' : bgc; t.style.backgroundImage = cs.backgroundImage; // la matière du bouton, dans tous les styles
  c.removeAttribute('id'); qa('.mv-l', c).forEach(x => x.remove()); c.style.cssText = 'position:absolute;margin:0;visibility:visible;background:none;box-shadow:none;border-color:transparent;transform:none;backdrop-filter:none;-webkit-backdrop-filter:none;left:' + g.l + 'px;top:' + (g.t + sheet.scrollTop) + 'px;width:' + O.width + 'px;height:' + O.height + 'px';
  t.appendChild(c); sheet.appendChild(t); return t;
}
// Le flou du verre ne se calcule pas pendant que la forme change (Chromium) : un fond plein, derrière le contenu, le remplace et s'efface après.
function plein(sheet) { if (!H.enVerre()) return document.createElement('i'); /* fenêtres pleines dans les autres styles : rien à remplacer */ const f = document.createElement('i'); f.className = 'mv-f'; f.style.height = sheet.scrollHeight + 'px'; sheet.prepend(f); return f; }
const visibles = sheet => Array.from(sheet.children).filter(k => k.offsetHeight && !/^mv-/.test(k.className));
export function ouvre(back, sheet) {
  (back._mv && back._mv.anims || []).forEach(a => a && a.cancel()); qa('.mv-t,.mv-f', sheet).forEach(x => x.remove());
  if (back._mv) { const e = retrouve(back._mv); if (e) e.style.visibility = ''; back._mv = null; }
  if (!mvOn('ouvre') || !tap || performance.now() - tap.t > 700 || !tap.el.isConnected || sheet.contains(tap.el)) return null;
  const el = tap.el, O = el.getBoundingClientRect(), R = sheet.getBoundingClientRect();
  if (!O.width || O.bottom < 0 || O.top > innerHeight || O.width > R.width) return null;
  const g = siege(O, R), f = forme(g, rayon(el), innerWidth < 700), pts = H.springPts(300, 30, 1, 0), T = pts[pts.length - 1].t, kids = visibles(sheet);
  const a = H.anim(sheet, pts.map(p => Object.assign(f(p.x), { offset: p.t / T })), { duration: Math.round(T * 1000), easing: 'linear' }); if (!a) return null;
  const pl = plein(sheet), oter = () => { const x = H.anim(pl, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }); if (x) x.finished.then(() => pl.remove(), () => pl.remove()); else pl.remove(); };
  a.finished.then(oter, () => pl.remove());
  const t = teinte(sheet, el, g, O), h = H.anim(t, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'cubic-bezier(.3,0,.4,1)', fill: 'forwards' });
  h.finished.then(() => t.remove(), () => t.remove());
  kids.forEach((k, i) => { H.anim(k, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 100 + Math.min(i, 8) * 18, easing: 'ease-out', fill: 'backwards' }); H.springAnim(k, H.SPR.glisse, p => 'translateY(' + (20 + Math.min(i, 8) * 5) * p + 'px)'); });
  back._mv = { el, act: el.dataset.act, id: el.dataset.id, anims: [] }; el.style.visibility = 'hidden';
  return a;
}
export function ferme(back, sheet, fromY) {
  const o = back._mv; back._mv = null; if (!o) return null;
  const el = retrouve(o); if (el) el.style.visibility = ''; if (o.el !== el) o.el.style.visibility = '';
  const O = el && el.getBoundingClientRect();
  if (!mvOn('ouvre') || !O || !O.width || O.bottom < 60 || O.top > innerHeight - 20 || o.perdu) return null;
  const R0 = sheet.getBoundingClientRect(), R = { left: R0.left, top: R0.top, width: R0.width, height: R0.height }, g = siege(O, R), f = forme(g, rayon(el), innerWidth < 700, fromY), n = 20;
  el.style.visibility = 'hidden';
  const e = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), a = H.anim(sheet, Array.from({ length: n + 1 }, (_, i) => f(e(i / n))), { duration: 300, easing: 'linear', fill: 'forwards' });
  if (!a) { el.style.visibility = ''; return null; }
  qa('.mv-t,.mv-f', sheet).forEach(x => x.remove()); const pl = plein(sheet);
  const kids = visibles(sheet).map(k => H.anim(k, [{ opacity: 1 }, { opacity: 0 }], { duration: 130, easing: 'ease-in', fill: 'forwards' }));
  const t = teinte(sheet, el, g, O); H.anim(t, [{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1, offset: 0.85 }, { opacity: 1 }], { duration: 300, fill: 'both' });
  const fin = () => { kids.forEach(k => k && k.cancel()); t.remove(); pl.remove(); const x = retrouve(o); el.style.visibility = ''; if (x) { x.style.visibility = ''; H.springAnim(x, H.SPR.rebond, p => 'scale(' + (1 + 0.07 * p).toFixed(4) + ')'); } };
  a.finished.then(fin, fin);
  return a;
}
export const sansRetour = back => { if (back._mv) back._mv.perdu = true; }; // élément supprimé : la fenêtre redescend

/* ---------- 3. les écrans et les mois glissent ensemble ---------- */
const BLOCS = '.hero,.card,.page-intro,.set-list,.set-foot';
const vus = (racine, sel) => qa(sel || BLOCS, racine).filter(e => { if (e.parentElement.closest(BLOCS)) return false; const r = e.getBoundingClientRect(); return r.height && r.bottom > 40 && r.top < innerHeight; });
// Retour du propriétaire (25/12/2026) : aucun à-coup. Au toucher, l'ancien écran part tout de suite, animé par le processeur graphique ;
// le nouveau est préparé juste après (`fait`), pendant que plus rien de visible ne dépend du calcul, puis ses blocs arrivent.
let PASSE = null;
export const enPassage = () => !!PASSE;
export function passage(el, dir, fait, vite) {
  if (PASSE) PASSE();
  if (!mvOn('glisse') || !el || !el.offsetWidth) { fait(false); return; }
  const cs = getComputedStyle(el), de = { transform: cs.transform === 'none' ? 'translateX(0px)' : cs.transform, opacity: cs.opacity };
  const a = H.anim(el, [de, { transform: 'translateX(' + -dir * (vite ? innerWidth * 0.55 : 34) + 'px)', opacity: 0 }], { duration: vite ? 150 : 110, easing: 'cubic-bezier(.25,.6,.5,1)', fill: 'forwards' });
  let t = 0; const va = PASSE = () => { if (PASSE !== va) return; PASSE = null; clearTimeout(t); fait(true); if (a) a.cancel(); };
  t = setTimeout(va, vite ? 100 : 70);
}
export function arrive(racine, dir, loin, sel) {
  vus(racine, sel).slice(0, 7).forEach((e, i) => { // un seul mouvement par bloc : glissement et apparition ensemble
    const P = TR[Math.min(i, TR.length - 1)], d = (loin || 46) + i * 22, T = P[P.length - 1].t, dl = i * 0.016;
    H.anim(e, P.map(p => ({ transform: 'translateX(' + (dir * d * p.x).toFixed(2) + 'px)', opacity: +born((p.t - dl) / 0.17, 0, 1).toFixed(3), offset: p.t / T })), { duration: Math.round(T * 1000), easing: 'linear' });
  });
}

/* ---------- 4. les chiffres roulent un par un ---------- */
export function chiffres(el, a, b, sens, poser) {
  if (!mvOn('chiffres') || !el || !a || a === b) return false;
  if (el._roule) el._roule();
  const places = txt => {
    if (poser) poser(el, txt); else el.textContent = txt;
    const R = el.getBoundingClientRect(), g = document.createRange(), out = [], W = document.createTreeWalker(el, 4); let n;
    while ((n = W.nextNode())) { const pt = n.parentElement !== el; for (let i = 0; i < n.length; i++) { g.setStart(n, i); g.setEnd(n, i + 1); const r = g.getBoundingClientRect(); out.push({ c: n.data[i], x: r.left - R.left, pt }); } }
    out.v = Math.max(0, txt.indexOf(',')); return out;
  };
  const p0 = places(a), p1 = places(b), lay = document.createElement('i'), anims = [];
  lay.className = 'mv-ch'; lay.setAttribute('aria-hidden', 'true');
  const pose = (c, x, pt) => { const i = document.createElement('i'); i.dataset.c = c; if (pt) i.className = 'pt'; i.style.left = x + 'px'; lay.appendChild(i); return i; };
  const fond = (i, o0, o1, d, dl) => anims.push(H.anim(i, [{ opacity: o0 }, { opacity: o1 }], { duration: d, delay: dl, easing: 'ease-out', fill: 'both' }));
  const bouge = (i, fn, dl) => { const P = H.SPR.glisse, T = P[P.length - 1].t; anims.push(H.anim(i, P.map(p => ({ transform: fn(p.x), offset: p.t / T })), { duration: T * 1000, delay: dl, easing: 'linear', fill: 'both' })); };
  const pris = new Set(); let k = 0;
  p1.forEach((n, j) => {
    const i0 = p0.v + j - p1.v, o = p0[i0], neuf = pose(n.c, n.x, n.pt);
    if (o) pris.add(i0);
    if (o && o.c === n.c) { if (Math.abs(o.x - n.x) > 0.5) bouge(neuf, p => 'translateX(' + ((o.x - n.x) * p).toFixed(2) + 'px)', 0); return; }
    const dl = k++ * 26, dx = o ? o.x - n.x : 0;
    bouge(neuf, p => 'translate(' + (dx * p).toFixed(2) + 'px,' + (sens * 78 * p).toFixed(1) + '%)', dl); fond(neuf, 0, 1, 170, dl);
    if (o) { const v = pose(o.c, o.x, o.pt); bouge(v, p => 'translate(' + (-dx * (1 - p)).toFixed(2) + 'px,' + (-sens * 78 * (1 - p)).toFixed(1) + '%)', dl); fond(v, 1, 0, 150, dl); }
  });
  p0.forEach((o, i) => { if (!pris.has(i)) { const v = pose(o.c, o.x, o.pt); bouge(v, p => 'translateY(' + (-sens * 78 * (1 - p)).toFixed(1) + '%)', 0); fond(v, 1, 0, 150, 0); } });
  el.appendChild(lay); el.classList.add('mv-roule');
  const fin = () => { if (el._roule !== fin) return; el._roule = null; anims.forEach(x => x && x.cancel()); lay.remove(); el.classList.remove('mv-roule'); };
  el._roule = fin;
  Promise.all(anims.filter(Boolean).map(x => x.finished)).then(fin, () => {});
  return true;
}

/* ---------- 5. le verre réagit au doigt ---------- */
const DOIGT = '.fab,.btn,.row,.icon-btn,.uc-line,.set-list button,.top-row,.bg-row,.note-card,.chip,.pop-list button,.mtitle';
function doigtInit() {
  let cur = null;
  const lache = () => {
    if (!cur) return; const { i, box, gel, f } = cur; cur = null;
    const a = H.anim(i, [{ opacity: 1, transform: 'scale(.75)' }, { opacity: 0, transform: 'scale(1.15)' }], { duration: 420, easing: 'ease-out', fill: 'forwards' });
    if (a) a.finished.then(() => box.remove(), () => box.remove()); else box.remove();
    if (gel) { gel.style.transform = ''; gel.style.transition = ''; if (f) H.springAnim(gel, H.springPts(300, 15, 1, 0), p => 'translate(' + (f.x * p).toFixed(2) + 'px,' + (f.y * p).toFixed(2) + 'px) scale(' + (1 + f.s * p).toFixed(4) + ')'); }
  };
  document.addEventListener('pointerdown', e => {
    if (!mvOn('doigt') || e.button > 0) return; lache();
    const b = e.target.closest('.quick button'), t = b ? q('.qi', b) : e.target.closest(DOIGT); if (!t || t.disabled || t.closest('.tabbar button[data-view]')) return;
    const r = t.getBoundingClientRect(), d = Math.min(420, Math.max(r.width, r.height) * 1.7), box = document.createElement('i'), i = document.createElement('i');
    box.className = 'mv-l'; box.setAttribute('aria-hidden', 'true'); if (getComputedStyle(t).position === 'static') t.style.position = 'relative';
    i.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
    box.appendChild(i); t.appendChild(box);
    H.anim(i, [{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'scale(.75)' }], { duration: 260, delay: t.matches('.row') ? 40 : 0, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
    const gel = t.matches('.qi,.fab,.pill .icon-btn') ? t : null;
    cur = { i, box, gel, f: null, x0: e.clientX, y0: e.clientY, id: e.pointerId, d };
    if (gel) { const s = gel.matches('.icon-btn') ? 0.14 : 0.16; gel.style.transition = 'transform .16s cubic-bezier(.2,.8,.2,1)'; gel.style.transform = 'scale(' + (1 + s) + ')'; cur.s = s; cur.f = { x: 0, y: 0, s }; }
  }, { passive: true });
  document.addEventListener('pointermove', e => { // comme du gel : le bouton s'étire vers le doigt
    if (!cur || e.pointerId !== cur.id || !cur.gel) return;
    const m = v => 15 * (1 - Math.exp(-Math.abs(v) / 90)) * Math.sign(v), x = m(e.clientX - cur.x0), y = m(e.clientY - cur.y0);
    cur.f = { x, y, s: cur.s }; cur.gel.style.transition = 'none'; cur.gel.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + (1 + cur.s) + ')';
  }, { passive: true });
  addEventListener('pointerup', lache); addEventListener('pointercancel', lache);
}

/* ---------- 6. les lignes et les cartes se poussent ---------- */
let photo = null, repli = false;
export const listesRepli = v => { repli = v; };
const suivis = () => { const v = q('.view:not([hidden])'); return v ? vus(v).concat(qa('.row[data-id]', v)) : []; };
const cle = e => { const p = e.parentElement.closest('.card'); return e.dataset.id ? (p && p.id) + '|' + e.dataset.act + '|' + e.dataset.id : e.id || e.className; };
export function listesAvant(k) {
  photo = null; if (!k || !mvOn('listes')) return;
  const m = new Map(); suivis().forEach(e => { const r = e.getBoundingClientRect(); if (r.height && r.bottom > -200 && r.top < innerHeight + 200) m.set(cle(e), { r, e }); });
  photo = { k, m };
}
export function listesApres(k) {
  const o = photo, plis = repli; photo = null; repli = false;
  if (!o || o.k !== k || !o.m.size) return;
  const dy = new Map(), S = suivis(), R = S.map(e => e.getBoundingClientRect()), la = new Set();
  S.forEach((e, i) => {
    const c = cle(e), a = o.m.get(c), r = R[i]; la.add(c); if (!r.height) return;
    const p = e.dataset.id ? e.parentElement.closest('.card') : null, dp = p ? dy.get(p) || 0 : 0;
    if (a) { const d = a.r.top - r.top; if (!e.dataset.id) dy.set(e, d); if (Math.abs(d - dp) > 1 && r.top < innerHeight + 300) H.springAnim(e, H.SPR.glisse, q2 => 'translateY(' + ((d - dp) * q2).toFixed(2) + 'px)'); }
    else if (e.dataset.id && !plis && r.top < innerHeight && r.bottom > 0) {
      H.springAnim(e, H.SPR.glisse, q2 => 'translateY(' + (-14 * q2).toFixed(2) + 'px) scale(' + (1 - 0.06 * q2).toFixed(4) + ')');
      H.anim(e, [{ opacity: 0, backgroundColor: 'var(--accent-soft)' }, { opacity: 1, backgroundColor: 'var(--accent-soft)', offset: 0.2 }, { opacity: 1, backgroundColor: 'var(--accent-soft)', offset: 0.55 }, { opacity: 1, backgroundColor: 'transparent' }], { duration: 1300, easing: 'ease-out' });
    }
  });
  if (!plis) o.m.forEach((a, c) => { // ligne partie : elle s'efface là où elle était
    if (la.has(c) || !a.e.dataset.id || a.r.bottom < 0 || a.r.top > innerHeight) return;
    const g = a.e.cloneNode(true); g.className += ' mv-g'; g.style.cssText = 'left:' + a.r.left + 'px;top:' + a.r.top + 'px;width:' + a.r.width + 'px;height:' + a.r.height + 'px'; document.body.appendChild(g);
    const x = H.anim(g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.9)' }], { duration: 200, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }); x.finished.then(() => g.remove(), () => g.remove());
  });
}

/* ---------- 7. le montant se range en haut quand on défile ---------- */
export function hautInit() {
  const el = q('#hero-amount'); if (!el || !window.IntersectionObserver) return;
  new IntersectionObserver(es => { const e = es[es.length - 1]; document.documentElement.classList.toggle('mv-h', !e.isIntersecting && e.boundingClientRect.top < 80 && e.boundingClientRect.height > 0); }, { rootMargin: '-52px 0px 0px 0px', threshold: 0 }).observe(el);
}
