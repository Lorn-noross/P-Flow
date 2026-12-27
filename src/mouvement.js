// Patch 14 : mouvements « goutte d'eau » du thème de base (tous validés par le propriétaire le 26/12/2026).
// Tout est coupé par « Effets réduits » (motionOK). Chaque sorte a sa classe `mv-…` sur la page, lue par mouvement.css.
const SORTES = ['barre', 'ouvre', 'glisse', 'chiffres', 'doigt', 'listes', 'haut'];
let H = null; // outils de main.js : anim, springPts, springAnim, SPR, motionOK
// La goutte de la barre et la lumière sous le doigt sont du verre : seulement dans ce style. Les autres mouvements valent partout.
const VERRE = ['barre', 'doigt'];
export const mvOn = k => !!(H && H.motionOK() && (H.enVerre() || !VERRE.includes(k)));
export function mvSync() { const c = document.documentElement.classList; for (const k of SORTES) c.toggle('mv-' + k, mvOn(k)); if (H) qa('.view').forEach(oublie); } // thème ou style changé : les fonds copiés sont refaits
const q = (s, r) => (r || document).querySelector(s), qa = (s, r) => Array.from((r || document).querySelectorAll(s));
const born = (x, a, b) => Math.max(a, Math.min(b, x));
const ZERO = 0.01; // ce qui apparaît part de là, jamais de 0 : à 0, le téléphone ne le dessine pas d'avance et il manque sur les premières images
let TR = [];
export function initMouvement(h) {
  H = h;
  TR = [0, 1, 2, 3, 4, 5, 6].map(i => H.springPts(240 - i * 20, 23 - i * 0.7, 1, 0)); // chaque bloc suit le précédent, un peu plus mou
  mvSync(); barreInit(); doigtInit(); fenInit();
}

/* ---------- 0. l'écran se prépare pendant l'appui ---------- */
// Vidéo du propriétaire (26/12/2026) : 260 à 330 ms entre l'appui et le premier mouvement. Un doigt reste posé 70 à 100 ms : ce temps sert à
// dessiner la suite. Dès l'appui, ce qui est sous le doigt bouge (`vite`) ; juste après cette image, le « clic » est joué d'avance et tout est
// dessiné, invisible ; au lâcher, tout part. Doigt annulé (geste du téléphone) : retour en arrière.
// Seulement la barre du bas : elle ne défile pas, un appui y est toujours voulu.
// Un appui = un seul clic (vidéo du propriétaire, 26/12/2026, APK de test 4 : « ça fait un double clic »). Le vrai clic arrive au lâcher et tombe sur
// ce qui se trouve alors sous le doigt : une fois la fenêtre ouverte, un de ses champs. `pris` : cet appui a déjà été joué, son vrai clic ne compte
// pas, où qu'il tombe. Au doigt, il est refusé à la source (`touchend`) : ni clic, ni curseur, ni clavier.
const ANT = { o: null, pris: false };
function anticipe(b, e, annule) {
  const o = ANT.o = { b, id: e.pointerId, annule, fait: false, fini: false }; o.tenu = new Promise(ok => { o.lache = ok; });
  requestAnimationFrame(() => setTimeout(() => { if (o.fini || !b.isConnected || b.disabled) return; o.fait = true; H.lot(o.tenu); b.click(); }, 0));
  return o;
}
function lacheAppui(ok) { // doigt levé (ok) ou geste annulé ; un toucher plus court qu'une image est joué ici, sans attendre le vrai clic
  const o = ANT.o; if (!o) return; ANT.o = null; o.fini = true; o.lache(); ANT.pris = true;
  if (!ok) { if (o.fait) quandPose(() => o.annule(true)); else o.annule(false); return; }
  if (!o.fait && o.b.isConnected && !o.b.disabled) { o.fait = true; H.lot(); o.b.click(); }
}
addEventListener('click', e => {
  if (ANT.o && !ANT.o.fait && ANT.o.b.contains(e.target)) { ANT.o.fini = true; ANT.o.lache(); ANT.o = null; } // le vrai clic est déjà là : rien à jouer d'avance
  if (ANT.pris && e.isTrusted && e.detail) { ANT.pris = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true); // souris (detail 0 : clavier, toujours accepté)
addEventListener('pointerdown', () => { ANT.pris = false; }, true); // nouvel appui
addEventListener('pointerup', e => { const o = ANT.o; if (o && e.pointerId === o.id) { const b = document.elementFromPoint(e.clientX, e.clientY), r = o.b.getBoundingClientRect(); lacheAppui(!b || o.b.contains(b) || Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width * 0.9); } });
addEventListener('pointercancel', e => { if (ANT.o && e.pointerId === ANT.o.id) lacheAppui(false); });

/* ---------- 1. barre du bas : la goutte glisse, se gonfle, et l'icône qu'elle touche grossit ---------- */
// Vidéo du propriétaire (26/12/2026, APK de test 2) : une loupe de verre passait au-dessus des icônes. Elle recalculait tout ce qui était dessous à
// chaque image (texte en double, « + » et icônes effacés un instant), et partait dès le toucher, avant que l'écran suivant soit dessiné (image
// figée, puis retour en arrière). Maintenant : aucun filtre, seulement des calques fixes déplacés et agrandis (goutte, icônes), et un seul départ,
// au même instant que les écrans. La goutte est dans trois enveloppes : un toucher en plein vol ajoute un trajet dans la suivante sans couper
// celui d'avant, donc jamais de saut, quel que soit le temps que met le téléphone à démarrer.
const B = { x: null, v: 0, to: 0, w: 0, L: 0, l: 0, lv: 0, raf: 0, t: 0, drag: null, W: [], i: 0, vols: [], dx: 0, tabs: null, pr: null };
const barre = () => q('.tabbar'), onglets = () => qa('.tabbar button[data-view]'), actif = () => q('.tabbar button[aria-current="page"]');
function pas(o, dt, tenu) { // un pas de ressort ; tenue par le doigt : plus ferme et soulevée
  const k = tenu ? 520 : 250, c = tenu ? 40 : 24, up = tenu || Math.abs(o.x - B.to) > B.w * 0.4 ? 1 : 0;
  while (dt > 1e-6) {
    const h = Math.min(dt, 0.004); dt -= h;
    o.v += (-k * (o.x - B.to) - c * o.v) * h; o.x += o.v * h;
    o.lv += (-320 * (o.l - up) - (up ? 30 : 26) * o.lv) * h; o.l += o.lv * h;
  }
}
const forme1 = (x, v, l) => { // étirée par la vitesse, gonflée quand elle se soulève, sans jamais sortir de la barre
  const s = 1 + Math.min(0.24, Math.abs(v) / 3600), z = 1 + 0.07 * Math.max(0, l), place = 1 + 2 * Math.max(0, Math.min(x, B.L - x - B.w) - 2) / B.w;
  return 'scale(' + Math.min(z * s, place).toFixed(4) + ',' + (z / Math.sqrt(s)).toFixed(4) + ')';
};
// Goutte de verre (demande du propriétaire, 26/12/2026 : « il fait beaucoup moins liquid glass »). Elle passe au-dessus des icônes et les grossit,
// comme une vraie loupe, mais sans aucun filtre : elle contient deux copies de la barre, dessinées une fois pour toutes. Au cœur, agrandie ; sur le
// bord, agrandie encore plus et irisée, comme un verre bombé. Quand la goutte avance, les copies reculent d'autant dans leurs propres
// enveloppes : chaque trajet a son aller et son retour, lancés ensemble, donc l'image dans la goutte reste toujours en face de la vraie.
const VERRES = [{ z: 1.5, c: 'tl-bord' }, { z: 1.22, c: 'tl-coeur' }], LARGE = 1.24, HAUT = 8;
const gonfle = l => 0.8 + 0.2 * Math.max(0, l); // posée, elle a la taille du fond de l'onglet
const zoomV = (V, l) => 'scale(' + ((1 + (V.z - 1) * born(l, 0, 1)) / gonfle(l) / V.z).toFixed(4) + ')'; // posée, la copie a la taille des vraies icônes : aucun dédoublement
const formeL = (v, l) => { const s = 1 + Math.min(0.24, Math.abs(v) / 3600), z = gonfle(l); return 'scale(' + (z * s).toFixed(4) + ',' + (z / Math.sqrt(s)).toFixed(4) + ')'; };
// Pleine dès qu'elle se soulève : à moitié transparente, on verrait la copie et la vraie icône en même temps (texte en double).
const voirL = l => +born(l * 7, ZERO, 1).toFixed(3), voirI = l => +born(1 - l * 3, ZERO, 1).toFixed(3);
function enveloppes(dans, classe) { const L = []; let box = dans; for (let k = 0; k < 3; k++) { const w = elt('mv-w' + (k ? '' : classe || '')); box.appendChild(w); box = w; L.push(w); } return L; }
function lentille() { // construite au repos, refaite seulement si la barre change de taille
  const bar = barre(); if (!B.G) {
    const g = B.G = { W: enveloppes(bar, ' mv-haut'), el: elt('tab-lens'), V: [] }; g.W[0].setAttribute('aria-hidden', 'true'); g.W[2].appendChild(g.el);
    VERRES.forEach(o => { const clip = elt(o.c), zoom = elt('tl-zoom'); clip.appendChild(zoom); g.el.appendChild(clip); const W = enveloppes(zoom), pos = elt('tl-pos'); W[2].appendChild(pos); g.V.push({ z: o.z, clip, zoom, W, pos }); });
    g.el.appendChild(elt('tl-verre'));
  }
  const g = B.G, h = bar.offsetHeight, fab = q('.fab', bar), F = fab && bar.dataset.view !== 'reglages' && fab.offsetWidth ? fab : null, key = [B.w.toFixed(1), h, B.L, !!F].join();
  if (g.key === key) return g; g.key = key; const w = g.w = B.w * LARGE, H1 = g.h = h + HAUT;
  g.el.style.cssText = 'width:' + w + 'px;height:' + H1 + 'px;top:' + -HAUT / 2 + 'px';
  g.V.forEach(V => { // les copies restent les mêmes éléments : seule la place de leurs icônes change (Réglages : barre plus étroite, sans « + »)
    let k = V.k; if (!k) {
      k = V.k = document.createElement('div'); k.className = 'tl-copie'; const aj = (cls, e) => { const c = document.createElement('span'); c.className = cls; c.innerHTML = e.innerHTML; k.appendChild(c); };
      onglets().forEach(b => aj('tl-o', b)); if (fab) { aj('tl-fab', q('svg', fab).parentElement); qa('.mv-l,.mv-onde', k).forEach(e => e.remove()); } V.pos.replaceChildren(k);
    }
    onglets().forEach((b, i) => { const { x, w: l } = placeOnglet(b), c = k.children[i].style; c.left = x + 'px'; c.width = l + 'px'; });
    const c = k.querySelector('.tl-fab'); if (c) { c.style.visibility = F ? '' : 'hidden'; if (F) { c.style.left = F.offsetLeft + 'px'; c.style.top = F.offsetTop + 'px'; } }
    k.style.cssText = 'zoom:' + V.z + ';width:' + B.L + 'px;height:' + h + 'px'; V.zoom.style.transformOrigin = w / 2 + 'px ' + H1 / 2 + 'px'; V.pos.style.top = H1 / 2 - V.z * h / 2 + 'px';
  });
  return g;
}
function lentillePose(x) { const g = lentille(); g.el.style.left = x + (B.w - g.w) / 2 + 'px'; g.V.forEach(V => { V.pos.style.left = g.w / 2 - V.z * (x + B.w / 2) + 'px'; }); return g; } // en face de l'onglet, rien d'animé
const enVol = a => a.playState === 'running' || a.playState === 'paused';
// Place exacte d'un onglet, au dixième de pixel (offsetLeft arrondit) et sans tenir compte de ce qui bouge.
export function placeOnglet(b) {
  const g = b.parentElement, c = getComputedStyle(g), K = c.gridTemplateColumns.split(' ').map(parseFloat), i = Array.from(g.children).filter(e => e.tagName === 'BUTTON').indexOf(b), e = parseFloat(c.columnGap) || 0;
  const x = K.slice(0, i).reduce((s, w) => s + w + e, parseFloat(c.paddingLeft) || 0), w = K[i];
  return Math.abs(x - b.offsetLeft) <= 1 && Math.abs(w - b.offsetWidth) <= 1 ? { x, w } : { x: b.offsetLeft, w: b.offsetWidth };
}
const milieu = b => b.offsetLeft + b.offsetWidth / 2;
// Ce qu'il reste des trajets d'avant, à l'instant t (secondes) : ils finissent leur course dans leurs enveloppes.
const reste = t => B.vols.reduce((s, V) => { const f = (Math.max(0, V.a.currentTime || 0) / 1000 + t) * 60, i = Math.floor(f); return s + (i >= 0 && i < V.D.length - 1 ? V.D[i] + (V.D[i + 1] - V.D[i]) * (f - i) : 0); }, 0);
function barreEls() {
  const ind = q('.tab-ind'); if (!ind) return null;
  if (!B.W.length) { const b = ind.nextSibling, p = ind.parentElement, W = enveloppes(p); p.insertBefore(W[0], b); W[2].appendChild(ind); B.W = W; }
  return ind;
}
function barreRepos() { // posée, sans rien en cours
  const ind = barreEls(); if (!ind) return; if (B.raf) { cancelAnimationFrame(B.raf); B.raf = 0; }
  const g = B.G; B.vols = []; [ind, ...B.W, ...onglets(), ...(g ? [g.el, ...g.W, ...g.V.flatMap(V => [V.zoom, ...V.W, ...qa('.tl-o', V.pos)])] : [])].forEach(e => e.getAnimations().forEach(a => { if (!(a instanceof CSSTransition)) a.cancel(); }));
  B.v = B.l = B.lv = 0; ind.style.left = B.x + 'px'; ind.style.transform = ind.style.opacity = ''; onglets().forEach(b => { b.style.transform = ''; });
  if (g) { g.el.style.transform = g.el.style.opacity = ''; g.V.forEach(V => { V.zoom.style.transform = V.W[0].style.transform = ''; }); }
  if (mvOn('barre')) lentillePose(B.x);
}
function barreVol() { // toute la course, calculée d'avance puis confiée au processeur graphique
  const ind = barreEls(); if (!ind) return; if (B.raf) { cancelAnimationFrame(B.raf); B.raf = 0; } if (!H.estVite()) H.lot(); // au doigt, elle part tout de suite, sans attendre l'écran
  B.vols = B.vols.filter(V => enVol(V.a));
  const x0 = B.x, l0 = B.vols.length ? Math.max(B.l, 0.5) : B.l, o = { x: x0, v: B.v, l: l0, lv: B.lv }, T = [Object.assign({}, o)], tabs = onglets(), M = B.tabs, SM = H.SPR.glisse, pr = B.pr; B.tabs = B.pr = null;
  while (T.length < 110) { pas(o, 1 / 60, false); T.push(Object.assign({}, o)); if (Math.abs(o.x - B.to) < 0.3 && Math.abs(o.v) < 6 && Math.abs(o.l) < 0.01 && Math.abs(o.lv) < 0.1 && (!M || T.length >= SM.length)) break; }
  Object.assign(T[T.length - 1], { x: B.to, v: 0, l: 0, lv: 0 }); const max = B.L - B.w - 3; T.forEach((t, i) => { const r = reste(i / 60); t.x = born(t.x + r, 3, Math.max(3, max)) - r; }); // jamais hors de la barre, même deux trajets à la fois
  const L = T.length - 1, opt = { duration: L / 60 * 1000, easing: 'linear' }, w = B.W[B.i = (B.i + 1) % B.W.length];
  // Sa place est dans `left`, seul le chemin restant est animé : si la barre change de largeur en route, on corrige `left` sans toucher au mouvement.
  const g = lentillePose(B.to); ind.style.left = B.to + 'px'; ind.style.transform = ind.style.opacity = g.el.style.transform = g.el.style.opacity = ''; g.V.forEach(V => { V.zoom.style.transform = V.W[0].style.transform = ''; }); const D = T.map(t => t.x - B.to);
  const retour = g.V.map(V => V.W[B.i]); [w, g.W[B.i], ...retour].forEach(e => e.getAnimations().forEach(a => a.cancel()));
  const chemin = (e, k) => H.anim(e, D.map(d => ({ transform: 'translateX(' + (d * k).toFixed(2) + 'px)' })), opt);
  const a = chemin(w, 1); chemin(g.W[B.i], 1); retour.forEach((e, i) => chemin(e, -g.V[i].z)); // l'aller de la goutte, le retour des copies
  H.anim(ind, T.map(t => ({ transform: forme1(t.x, t.v, t.l), opacity: voirI(t.l) })), opt); H.anim(g.el, T.map(t => ({ transform: formeL(t.v, t.l), opacity: voirL(t.l) })), opt);
  g.V.forEach(V => H.anim(V.zoom, T.map(t => ({ transform: zoomV(V, t.l) })), opt));
  tabs.forEach((b, i) => {
    const p0 = pr && pr.b === b ? pr.s : 1, dec = j => (M && M[i] ? 'translateX(' + (M[i] * (SM[j] ? SM[j].x : 0)).toFixed(2) + 'px) ' : ''); b.style.transition = ''; b.style.transform = '';
    const K = T.map((t, j) => ({ transform: dec(j) + 'scale(' + (1 + (p0 - 1) * Math.exp(-j / 5)).toFixed(4) + ')' })); if (K.some(k => k.transform !== K[0].transform)) H.anim(b, K, opt);
    if (M && Math.abs(M[i]) > 0.5) g.V.forEach(V => { const c = V.pos.firstChild.children[i]; if (c) H.anim(c, T.map((t, j) => ({ transform: dec(j) || 'none' })), opt); }); // la barre change de largeur : les copies suivent
  });
  const f = M && q('.fab', barre()); if (f) { // Réglages : le « + » rentre avant que la barre se resserre, et ne revient qu'une fois la place faite
    const non = { transform: 'scale(.01)', opacity: ZERO }, oui = { transform: 'scale(1)', opacity: 1 }, part = barre().dataset.view === 'reglages'; f.style.transition = 'none';
    const af = H.anim(f, part ? [{ ...oui, easing: 'ease-in' }, { ...non, offset: 0.22 }, non] : [non, { ...non, offset: 0.26, easing: 'cubic-bezier(.3,1.4,.5,1)' }, { ...oui, offset: 0.8 }, oui], opt), fo = () => { f.style.transition = ''; }; if (af) af.finished.then(fo, fo); else fo();
  }
  if (a) B.vols.push({ a, D }); B.x = B.to; B.v = B.l = B.lv = 0;
}
function barreTick(t) { // seul le doigt qui tire passe par ici : l'appli n'a rien d'autre à faire à ce moment-là
  const dt = Math.min(0.034, (t - B.t) / 1000 || 0.016), ind = q('.tab-ind'), g = B.G; B.t = t; pas(B, dt, true); const d = B.x - parseFloat(ind.style.left), tx = 'translateX(' + d.toFixed(2) + 'px) ';
  ind.style.transform = tx + forme1(B.x, B.v, B.l); ind.style.opacity = voirI(B.l); g.el.style.transform = tx + formeL(B.v, B.l); g.el.style.opacity = voirL(B.l);
  g.V.forEach(V => { V.zoom.style.transform = zoomV(V, B.l); V.W[0].style.transform = 'translateX(' + (-d * V.z).toFixed(2) + 'px)'; }); B.raf = B.drag ? requestAnimationFrame(barreTick) : 0;
}
// Appelée par positionIndicator : renvoie vrai si la goutte s'en charge.
export function barrePlace(x, w, anime) {
  if (!mvOn('barre')) { if (B.W.length) { B.x = x; barreRepos(); } B.x = null; return false; }
  if (B.drag && B.drag.bouge && !anime) { B.w = w; return true; } // tenue par le doigt : elle se posera au lâcher
  B.w = w; B.L = barre().clientWidth; const vol = B.vols.some(V => enVol(V.a)), change = B.to == null || Math.abs(B.to - x) > 0.05; B.to = x;
  if (B.x != null && !anime && vol) { B.x = x; barreEls().style.left = x + 'px'; lentillePose(x); return true; } // la barre a changé de largeur pendant le mouvement
  if (B.x == null || !anime) { B.x = x; barreRepos(); return true; }
  if (change || B.x !== x || B.tabs) barreVol();
  return true;
}
// La barre change de largeur (Réglages) : son origine se décale de dx, chaque onglet de T[i]. Tout part dans le même trajet que la goutte.
export const barreDecale = (dx, T) => { if (B.x == null || !dx) return; B.x += dx; B.to = null; B.tabs = T || null; };
function barreInit() {
  const bar = barre(); if (!bar) return;
  bar.addEventListener('touchend', e => { if (ANT.pris && e.cancelable) { ANT.pris = false; e.preventDefault(); } }, { passive: false }); // voir ANT
  const pres = x => onglets().reduce((a, b) => (Math.abs(milieu(b) - x) < Math.abs(milieu(a) - x) ? b : a));
  const vise = b => { onglets().forEach(o => o.classList.toggle('vise', o === b)); bar.classList.toggle('tire', !!b); };
  const suit = d => {
    const a = d.T[0][0].offsetLeft, z = d.T[d.T.length - 1][0].offsetLeft, x = d.x - d.g - B.w / 2;
    B.to = x < a ? a - Math.min(9, (a - x) * 0.2) : x > z ? z + Math.min(9, (x - z) * 0.2) : x;
    vise(pres(B.to + B.w / 2));
  };
  const leve = d => { // la goutte se soulève et suit le doigt
    if (!d.bouge) { d.bouge = true; clearTimeout(d.long); if (B.pr) { B.pr.b.style.transition = 'transform .12s ease-out'; B.pr.b.style.transform = ''; B.pr = null; } lacheAppui(true); B.x += reste(0); const l = B.vols.length ? 1 : 0; barreRepos(); B.l = l; d.T = onglets().map(b => [b, milieu(b)]); d.g = bar.getBoundingClientRect().left; B.t = performance.now(); B.raf = requestAnimationFrame(barreTick); }
    suit(d);
  };
  const relache = () => { if (!B.pr) return; const { b, s } = B.pr; B.pr = null; b.style.transition = ''; b.style.transform = ''; H.vite(() => H.springAnim(b, H.SPR.glisse, p => 'scale(' + (1 + (s - 1) * p).toFixed(4) + ')')); };
  bar.addEventListener('pointerdown', e => {
    const b = e.target.closest('button[data-view]'); if (!b || e.button > 0 || !H.motionOK()) return;
    const v = mvOn('barre'), change = b !== actif();
    if (change) { // la goutte part tout de suite vers l'onglet touché ; l'écran se prépare pendant ce temps
      const de = bar.dataset.view; H.vite(() => H.versOnglet(b.dataset.view)); anticipe(b, e, fait => (fait ? H.setView(de) : H.vite(() => H.versOnglet(de))));
    }
    if (!v) return;
    // Doigt gardé posé : la goutte vient dessous. En deux temps : un lâcher resté en attente pendant que l'écran se dessinait passe d'abord.
    const d = B.drag = { id: e.pointerId, x0: e.clientX, x: e.clientX, bouge: false }; d.long = setTimeout(() => { d.long = setTimeout(() => { if (B.drag === d) leve(d); }, 40); }, 350);
    if (!change) { if (B.pr) relache(); B.pr = { b, s: 0.92 }; b.style.transition = 'transform .09s cubic-bezier(.2,.6,.4,1)'; b.style.transform = 'scale(.92)'; } // déjà là : l'icône s'enfonce
  });
  addEventListener('pointermove', e => {
    const d = B.drag; if (!d || e.pointerId !== d.id) return;
    d.x = e.clientX; if (!d.bouge && Math.abs(d.x - d.x0) < 9) return;
    leve(d);
  });
  const fin = ok => e => {
    const d = B.drag; if (!d || e.pointerId !== d.id) return;
    B.drag = null; clearTimeout(d.long); if (!d.bouge) { if (B.pr && ok) setTimeout(relache, 90); else relache(); return; } // simple toucher : le « clic » qui suit fait tout partir ensemble
    const b = ok ? pres(B.to + B.w / 2) : actif(); vise(null); ANT.pris = true; H.lot(); if (b !== actif()) { H.setView(b.dataset.view); return; } // pas de « clic » ici : le départ groupé s'ouvre à la main
    B.to = placeOnglet(b).x; barreVol();
  };
  addEventListener('pointerup', fin(true)); addEventListener('pointercancel', fin(false));
}

/* ---------- 2. tout s'ouvre depuis ce qu'on touche, et y retourne ---------- */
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
export const voile = sheet => { const F = FEN.get(sheet); return F && mvOn('ouvre') ? F.v : null; };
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
const couches = b => { H.segs(b); pieces(b).forEach(H.calque); };
// À l'arrivée d'un écran, encore invisible : chaque morceau reçoit son calque et chaque choix son fond, une fois pour toutes. Ensuite, plus rien
// ne change de calque tant qu'on le voit : changer un morceau ne fait jamais redessiner les autres.
const TROP = 60; // longue liste : au-delà, les lignes restent ensemble (autant de calques à gérer pour rien)
function pret(v) { if (!v) return; H.segs(v); if (mvOn('listes')) qa(BLOC, v).forEach(b => { if (montre(b)) pieces(b).slice(0, TROP).forEach(H.calque); }); }
function oublie(v) { qa('.mv-ch', v).forEach(e => { if (!e.parentElement._roule) e.remove(); }); qa('.mv-attend', v).forEach(e => e.classList.remove('mv-attend')); qa('.mv-dos,.mv-g,.mv-env', v).forEach(e => e.remove()); qa('.mv-sansdos', v).concat(v).forEach(e => { e.classList.remove('mv-sansdos'); e._dos = null; }); } // écran quitté : rien ne traîne
function range(back, sheet) { qa('.mv-c', back).forEach(x => x.remove()); sheet.style.transformOrigin = ''; }
export const enMouvement = back => !!(back && back._vol);
const boite = (O, B) => ({ x: O.left - B.left, y: O.top - B.top, w: O.width, h: O.height });
// Joue le trajet P = [{ t, a, b }…] : bulle, contenu, voile, verre. sens : 1 ouvre, -1 ferme. de : état de départ (fermée en pleine ouverture).
// Tout est programmé d'un coup, jusqu'au retour du verre : à la fin du mouvement, la page n'a plus rien à faire.
function vole(back, sheet, el, O, P, sens, de, dy) {
  const W = FEN.get(sheet); if (!W) return null; H.lot(); cadre(sheet);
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
    if (c2) H.anim(c2, [{ opacity: ZERO }, { opacity: 1, offset: 0.03 }, { opacity: 0 }], { duration: 190, easing: 'linear', fill: 'both' }); // invisible tant que le doigt est posé : le bouton reste en vue
    fondu(v, ZERO, 1, 280); fondu(g, ZERO, 1, D * 0.25, D * 0.75); V.b = bulle(el, O, 1, 0);
    // la bulle pleine reste sous le verre, puis s'efface : on passe de l'une à l'autre sans le voir
    // (une seule animation par élément : deux à la fois sur l'opacité, et le téléphone les calcule lui-même au lieu de la carte graphique)
    const Z = D + 270, x = H.anim(c1, [{ opacity: ZERO, offset: 0 }, { opacity: 1, offset: (c2 ? 5 : 140) / Z }, { opacity: 1, offset: (D + 30) / Z, easing: 'ease-out' }, { opacity: 0, offset: 1 }], { duration: Z, easing: 'linear', fill: 'both' }), ote = () => { c1.remove(); if (c2) c2.remove(); }; if (x) x.finished.then(ote, ote);
  } else {
    const pose = P.find(p => Math.min(p.a, p.b) > 0.93) || P[P.length - 1], fin = Math.min(pose.t * 1000, D - 150); // la bulle touche le bouton : il réapparaît par-dessus
    fondu(v, de ? born(de.t / 280, 0, 1) : 1, 0, D * 0.75); fondu(g, gop, 0, 80); V.b = bulle(el, O, -1, fin);
    const f0 = Math.max(fin + 60, 270), Z = f0 + 90, c0 = de ? born(1 - de.t / 190, ZERO, 1) : ZERO;
    H.anim(c1, [{ opacity: 1, offset: 0 }, { opacity: 1, offset: f0 / Z }, { opacity: 0, offset: 1 }], { duration: Z, easing: 'linear', fill: 'both' });
    if (c2) H.anim(c2, [{ opacity: c0, offset: 0 }, { opacity: c0, offset: 70 / Z }, { opacity: 1, offset: 260 / Z }, { opacity: 1, offset: f0 / Z }, { opacity: 0, offset: 1 }], { duration: Z, easing: 'linear', fill: 'both' });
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
// Dans un dessin, un nom peut servir ailleurs (découpe, dégradé) : on le change des deux côtés. Sans lui, la courbe verte passait au rouge.
let NOM = 0;
const anonyme = c => {
  qa('svg', c).concat(c.matches('svg') ? [c] : []).forEach(v => { const L = qa('[id]', v); if (!L.length) return; const k = '-c' + ++NOM, M = new Map(L.map(x => ['url(#' + x.id + ')', 'url(#' + x.id + k + ')'])); L.forEach(x => { x.setAttribute('data-nom', x.id + k); x.removeAttribute('id'); }); qa('[clip-path],[fill],[stroke],[mask]', v).forEach(x => ['clip-path', 'fill', 'stroke', 'mask'].forEach(a => { const n = M.get(x.getAttribute(a)); if (n) x.setAttribute(a, n); })); });
  [c, ...qa('[id],[data-act],[data-id]', c)].forEach(x => ['id', 'data-act', 'data-id'].forEach(n => x.removeAttribute(n))); qa('[data-nom]', c).forEach(x => { x.id = x.dataset.nom; x.removeAttribute('data-nom'); }); return c;
};
// Le bouton lui-même : une copie, à sa place exacte, qui s'efface dans la bulle (ou en ressort). Rangée dans des enveloppes sans boîte aux
// mêmes classes que ses parents, elle garde son style. Renvoie de quoi tout remettre en place.
function bulle(el, O, sens, dl) {
  const c = anonyme(el.cloneNode(true)); qa('.mv-l,.mv-onde', c).forEach(x => x.remove()); c.style.transform = '';
  const k = el.offsetWidth ? O.width / el.offsetWidth : 1, plus = el.matches('.fab'), large = O.width > 120;
  c.classList.add('mv-b'); c.setAttribute('aria-hidden', 'true'); c.inert = true; c.style.cssText = 'opacity:' + ZERO + ';left:' + (O.left + O.width / 2 - O.width / k / 2) + 'px;top:' + (O.top + O.height / 2 - O.height / k / 2) + 'px;width:' + O.width / k + 'px;height:' + O.height / k + 'px';
  let E = c, fini = false; for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const w = anonyme(p.cloneNode(false)); w.style.cssText = 'display:contents'; w.appendChild(E); E = w; }
  E.classList.add('mv-env'); document.body.appendChild(E); const ote = () => { fini = true; E.remove(); if (sens < 0) el.style.visibility = ''; };
  if (sens > 0) { // le bouton reste sous le doigt jusqu'au départ ; la copie le remplace à cet instant, à la taille où il en est
    H.auDepart(() => {
      if (fini) return; const z = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1; el.style.visibility = 'hidden'; [el, ...qa('svg,.mv-onde', el)].forEach(y => y.getAnimations().forEach(x => x.cancel()));
      const a = H.anim(c, [{ transform: 'scale(' + z.toFixed(4) + ')', opacity: 1 }, { transform: 'scale(' + (z * (large ? 1 : plus ? 1.5 : 1.12)).toFixed(4) + ')', opacity: 0 }], { duration: large ? 200 : plus ? 230 : 140, easing: plus ? 'cubic-bezier(.3,0,.6,1)' : 'ease-out', fill: 'both' });
      if (plus) H.anim(q('svg', c), [{ transform: 'rotate(90deg) scale(1.15)' }, { transform: 'rotate(180deg) scale(1.3)' }], { duration: 230, easing: 'ease-out', fill: 'both' }); // un quart de tour : le signe reste un « + »
      if (a) a.finished.then(ote, ote); else ote();
    }); return ote;
  }
  el.style.visibility = 'hidden';
  const a = H.anim(c, [{ transform: large ? 'none' : 'scale(.86)', opacity: ZERO }, { transform: 'scale(1)', opacity: 1 }], { duration: 130, delay: dl, easing: 'ease-out', fill: 'both' });
  if (plus && a) a.finished.then(() => { ote(); rebond(el); }, () => {}); // la bulle est rentrée : le « + » rebondit et finit son tour
  return ote;
}
// Le « + » (demande du propriétaire, 26/12/2026 : « du grossissement, des animations, pour que ça fasse plus fluide »). À l'appui, il gonfle comme
// une goutte et tourne d'un quart de tour, une onde part autour de lui ; au retour de la fenêtre, il rebondit.
const TOUR = (d, z) => 'rotate(' + d.toFixed(1) + 'deg) scale(' + z.toFixed(4) + ')';
function gonflePlus(f) {
  const P = H.springPts(430, 19, 1, 0), v = q('svg', f), o = q('.mv-onde', f);
  H.vite(() => {
    H.springAnim(f, P, p => 'scale(' + (1 + GONFLE * (1 - p)).toFixed(4) + ')'); H.springAnim(v, P, p => TOUR(90 * (1 - p), 1 + 0.15 * (1 - p)));
    H.anim(o, [{ transform: 'scale(.9)', opacity: 0.55 }, { transform: 'scale(1.75)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.15,.6,.3,1)' });
  });
  f.style.transition = 'none'; f.style.transform = 'scale(' + (1 + GONFLE) + ')'; v.style.transform = TOUR(90, 1.15);
}
function rebond(f) { const P = H.springPts(300, 11, 0, 1), v = q('svg', f), R = H.springPts(150, 15, 1, 0); f.style.transition = f.style.transform = v.style.transform = ''; H.vite(() => { H.springAnim(f, P, p => 'scale(' + (1 + 0.15 * p).toFixed(4) + ')'); H.springAnim(v, R, p => TOUR(-90 * p, 1)); }); }
const GONFLE = 0.22;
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

/* ---------- 3. les écrans et les mois glissent ensemble ---------- */
const BLOCS = '.hero,.card,.page-intro,.set-list,.set-foot';
const vus = (racine, sel) => qa(sel || BLOCS, racine).filter(e => { if (e.parentElement.closest(BLOCS + ',.mv-passe')) return false; const r = e.getBoundingClientRect(); return r.height && r.bottom > 40 && r.top < innerHeight; });
// Mouvement en cours : rien ne se dessine ni ne se calcule avant qu'il soit fini. Ce qui peut attendre (bas de l'écran Année, données reçues,
// photo de la page) passe par `quandPose`. C'est ce qui figeait l'image sur le téléphone du propriétaire (26/12/2026).
// `lot()` (main.js) ouvre et ferme chaque mouvement avec `enCours`.
let MVT = 0, PAS = 0; const FILE = [];
export function enCours(p) { MVT++; let f = 0; const fin = () => { if (f++ || --MVT) return; setTimeout(() => { if (MVT) return; if (PAS === 0) memorise(false); while (FILE.length && !MVT) FILE.shift()(); }, 30); }; p.then(fin, fin); }
export const enPassage = () => MVT > 0;
export const blocsCaches = () => !!q('.view:not([hidden]) .mv-attend');
export const quandPose = f => { if (MVT) FILE.push(f); else f(); };
// Un seul départ : le nouvel écran est dessiné d'abord (`fait`), l'ancien toujours affiché et immobile ; puis l'ancien part, le nouveau arrive et la
// goutte glisse, au même instant. L'attente ne se voit pas, puisque rien ne bougeait encore. change : un autre écran prend la place, l'ancien
// sert lui-même de reste ; sinon son contenu est réécrit, on en garde une copie.
let RESTE = null;
export function passage(el, dir, fait, vite, change) {
  if (RESTE) RESTE();
  if (!mvOn('glisse') || !el || !el.offsetWidth) { fait(false); return; }
  H.lot();
  const c = getComputedStyle(el), m = c.transform.match(/-?[\d.]+(e-?\d+)?/g), x = m ? +m[m.length === 16 ? 12 : 4] || 0 : 0, op = +c.opacity, R = el.getBoundingClientRect(), st = el.style, loin = vite ? innerWidth * 0.6 : 34; let G = null, fin = null;
  if (change) { // jamais retiré de la page entre les deux : il garde son calque, déjà dessiné
    G = el; st.setProperty('display', c.display, 'important'); st.position = 'absolute'; st.width = R.width + 'px'; st.pointerEvents = 'none'; el.inert = true;
    fin = () => { ['display', 'position', 'left', 'top', 'width', 'pointer-events'].forEach(n => st.removeProperty(n)); el.inert = false; oublie(el); };
  } else {
    G = document.createElement('div'); G.className = 'mv-passe'; G.inert = true; G.setAttribute('aria-hidden', 'true');
    vus(el).forEach(e => { const r = e.getBoundingClientRect(), k = e.cloneNode(true); k.style.cssText += ';position:absolute!important;margin:0!important;transform:none;left:' + (r.left - R.left) + 'px;top:' + (r.top - R.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px'; let E = k; for (let p = e.parentElement; p && p !== el; p = p.parentElement) { const w = p.cloneNode(false); w.style.cssText = 'display:contents'; w.appendChild(E); E = w; } G.appendChild(E); });
    qa('.mv-l', G).forEach(e => e.remove());
    fin = () => G.remove();
  }
  const ote = RESTE = () => { if (RESTE === ote) RESTE = null; if (!fin) return; const f = fin; fin = null; f(); };
  try { fait(true); } catch (e) { ote(); throw e; } // jamais d'ancien écran laissé par-dessus, même après une erreur
  const N = (change ? el.parentElement : el).getBoundingClientRect(), g = G.style; g.left = R.left - x - N.left + 'px'; g.top = R.top - N.top + 'px'; if (!change) { g.width = R.width + 'px'; el.appendChild(G); }
  const b = H.anim(G, [{ transform: 'translateX(' + x + 'px)', opacity: op }, { transform: 'translateX(' + (x - dir * loin) + 'px)', opacity: 0 }], { duration: vite ? 220 : 170, easing: 'cubic-bezier(.3,.2,.5,1)', fill: 'forwards' });
  if (b) b.finished.then(() => { ote(); b.cancel(); }, ote); else ote();
  // Une fois posé, la photo de l'ancien écran est jetée. Avant, elle servait encore pendant près d'une seconde : des données arrivées à ce moment-là
  // (année pas encore chargée) refaisaient voir l'ancienne année d'un coup, montant en double (vidéo du 27/12/2026).
  PAS++; const fp = () => { if (!--PAS) memorise(false); }; if (MVT) FILE.push(fp); else Promise.resolve().then(fp);
}
// Le nouvel écran se dessine un bloc par image, encore invisible : jamais tout d'un coup, ce qui figerait la goutte en route. Ce qui est sous l'écran
// attend que tout soit posé. `mv-attend` : découpé à rien (mouvement.css), donc rien à dessiner, mais toujours là pour le reste du code (didacticiel,
// lecteur d'écran) ; caché avec `visibility`, le didacticiel sautait ces cartes.
function parBloc(v, E) {
  const D = qa(BLOCS, v).filter(e => !E.includes(e) && montre(e) && !e.parentElement.closest(BLOCS)), libre = H.retient(); if (!libre) return;
  const cache = L => L.forEach(e => e.classList.add('mv-attend')), un = (L, fin) => { let i = 0, t = 0; const f = n => { const lent = t && n - t > 34; t = n; if (i >= L.length) { fin(); return; } do L[i++].classList.remove('mv-attend'); while (lent && i < L.length); requestAnimationFrame(f); }; requestAnimationFrame(f); }; // téléphone lent : le reste d'un coup, attendre coûterait plus que dessiner
  // Le doigt fait défiler avant la fin : tout est montré d'un coup, jamais de trou dans la page (la remontée en haut du nouvel écran ne compte pas).
  const t0 = performance.now(), vite = e => { if (e.type === 'scroll' && performance.now() - t0 < 150) return; D.forEach(e => e.classList.remove('mv-attend')); fini(); }, fini = () => ['scroll', 'touchmove', 'wheel', 'keydown'].forEach(t => removeEventListener(t, vite, true)); ['scroll', 'touchmove', 'wheel', 'keydown'].forEach(t => addEventListener(t, vite, { capture: true, passive: true }));
  cache(E); cache(D); un(E, () => { libre(); quandPose(() => un(D, fini)); });
}
export function arrive(racine, dir, loin, sel) {
  pret(racine); const E0 = vus(racine, sel); parBloc(racine, E0);
  const E = E0.slice(0, 7), D = Math.max(...TR.slice(0, E.length || 1).map(P => P[P.length - 1].t)); // tous finissent ensemble : rien à redessiner tant que ça bouge
  E.forEach((e, i) => { // un seul mouvement par bloc : glissement et apparition ensemble
    const P = TR[i], d = (loin || 46) + i * 22, dl = 0.03 + i * 0.016; // l'ancien écran s'efface d'abord : deux textes ne se superposent presque pas
    H.anim(e, [...P.map(p => ({ transform: 'translateX(' + (dir * d * p.x).toFixed(2) + 'px)', opacity: +born((p.t - dl) / 0.17, ZERO, 1).toFixed(3), offset: p.t / D })), { transform: 'translateX(0px)', opacity: 1, offset: 1 }], { duration: Math.round(D * 1000), easing: 'linear' });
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
  qa('.mv-ch', el).forEach(x => x.remove()); el.appendChild(lay); el.classList.add('mv-roule');
  const fin = () => { if (el._roule !== fin) return; el._roule = null; anims.forEach(x => x && x.cancel()); lay.style.opacity = 0; if (el.classList.contains('mv-roule')) el.classList.remove('mv-roule'); }; // cachés seulement : les retirer redessinerait le montant (ils partent au prochain roulement)
  el._roule = fin;
  // Le vrai texte est redessiné sous les chiffres arrivés, qui ne s'en vont qu'une fois qu'il est là : le montant n'est jamais vide un instant.
  const fi = Math.max(0, ...anims.filter(Boolean).map(x => x.effect.getComputedTiming().endTime)), z = H.anim(lay, [{ opacity: 1 }, { opacity: 1 }], { duration: fi + 140 }); anims.push(z);
  Promise.all(anims.filter(x => x && x !== z).map(x => x.finished)).then(() => { if (el._roule === fin) el.classList.remove('mv-roule'); }, () => {});
  if (z) z.finished.then(fin, () => {}); else fin();
  return true;
}

/* ---------- 5. le verre réagit au doigt ---------- */
// À l'appui, la lumière s'allume en 90 ms puis attend : rien ne bouge pendant que l'appli prépare la suite.
const DOIGT = '.fab,.btn,.row,.icon-btn,.uc-line,.set-list button,.top-row,.bg-row,.note-card,.chip,.pop-list button,.mtitle';
function doigtInit() {
  const fab = q('.tabbar .fab'); if (fab) fab.appendChild(elt('mv-onde')); // l'onde du « + », dessinée une fois pour toutes
  let cur = null;
  const lache = () => {
    if (!cur) return; const { i, box, gel } = cur; cur = null; // relâché en plein mouvement : tout repart de là où il en est à l'écran
    const ici = e => { const c = getComputedStyle(e), m = new DOMMatrixReadOnly(c.transform), z = Math.hypot(m.a, m.b), o = +c.opacity; e.getAnimations().forEach(a => a.cancel()); return { x: m.e, y: m.f, z, o, t: Math.atan2(m.b, m.a) * 180 / Math.PI }; };
    H.vite(() => {
      const l = ici(i), a = H.anim(i, [{ opacity: l.o, transform: 'scale(' + l.z.toFixed(3) + ')' }, { opacity: 0, transform: 'scale(1.15)' }], { duration: 380, easing: 'ease-out', fill: 'forwards' });
      if (a) a.finished.then(() => box.remove(), () => box.remove()); else box.remove();
      if (!gel) return; const v = gel.matches('.fab') && q('svg', gel), g = ici(gel), w = v && ici(v); gel.style.transform = gel.style.transition = ''; if (v) v.style.transform = '';
      if (gel.style.visibility === 'hidden') return; H.springAnim(gel, H.springPts(300, 15, 1, 0), p => 'translate(' + (g.x * p).toFixed(2) + 'px,' + (g.y * p).toFixed(2) + 'px) scale(' + (1 + (g.z - 1) * p).toFixed(4) + ')');
      if (v) H.springAnim(v, H.springPts(220, 17, 1, 0), p => TOUR(w.t * p, 1 + (w.z - 1) * p));
    });
  };
  document.addEventListener('pointerdown', e => {
    if (!mvOn('doigt') || e.button > 0) return; lache();
    const b = e.target.closest('.quick button'), t = b ? q('.qi', b) : e.target.closest(DOIGT); if (!t || t.disabled || t.closest('.tabbar button[data-view]')) return;
    const r = t.getBoundingClientRect(), d = Math.min(420, Math.max(r.width, r.height) * 1.7), box = document.createElement('i'), i = document.createElement('i');
    box.className = 'mv-l'; box.setAttribute('aria-hidden', 'true'); if (getComputedStyle(t).position === 'static') t.style.position = 'relative';
    i.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
    box.appendChild(i); t.appendChild(box);
    H.anim(i, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(.75)' }], { duration: 90, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
    const plus = t.matches('.fab'), gel = t.matches('.qi,.fab,.pill .icon-btn') ? t : null;
    cur = { i, box, gel, x0: e.clientX, y0: e.clientY, id: e.pointerId, d };
    if (plus) { gonflePlus(t); cur.s = GONFLE; if (e.pointerType !== 'mouse') anticipe(t, e, fait => { if (fait) H.fermer(); }); }
    else if (gel) { const s = gel.matches('.icon-btn') ? 0.14 : 0.16; gel.style.transition = 'transform .09s cubic-bezier(.2,.8,.2,1)'; gel.style.transform = 'scale(' + (1 + s) + ')'; cur.s = s; }
  }, { passive: true });
  document.addEventListener('pointermove', e => { // comme du gel : le bouton s'étire vers le doigt
    if (!cur || e.pointerId !== cur.id || !cur.gel) return;
    const m = v => 15 * (1 - Math.exp(-Math.max(0, Math.abs(v) - 7) / 90)) * Math.sign(v), // 7 px de marge : un pouce qui roule ne décale pas le bouton
      x = m(e.clientX - cur.x0), y = m(e.clientY - cur.y0);
    cur.gel.getAnimations().forEach(a => a.cancel()); cur.gel.style.transition = 'none'; cur.gel.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + (1 + cur.s) + ')';
  }, { passive: true });
  // Elle s'éteint avec le « clic », dans la même image que ce qu'il déclenche (un seul départ) ; sans clic, juste après.
  document.addEventListener('click', () => { if (!ANT.o) lache(); }, true); addEventListener('pointercancel', lache); // clic joué d'avance : le doigt est encore là
  addEventListener('pointerup', e => { const c = cur; if (c && e.pointerId === c.id) setTimeout(() => { if (cur === c) lache(); }, 90); });
}

/* ---------- 6. rien ne coupe net ---------- */
// Exigence du propriétaire (25/12/2026) : aucun changement brusque, nulle part. Au lieu d'animer chaque endroit à la main, on compare la page
// juste avant et juste après tout changement (MutationObserver : avant l'affichage). Une carte ou une fenêtre s'agrandit ou se réduit
// progressivement, ce qui apparaît grossit en douceur, ce qui part rétrécit, le reste glisse à sa nouvelle place. Transform et opacité seulement.
const BLOC = '.hero,.card,.page-intro,.set-list,.set-foot,.mini';
const PIECE = '.row,.group-head,.card-head,.seg,.field,.check,.btn-row,.sheet-head,.sheet-actions,.bg-row,.top-row,.ring-row,.color-head,.uc-line,.uc-ask,.hint,.error,.preview,.stack-s,.chart-wrap,.ring-wrap,.tbl-wrap,.hero-top,.hero-sub,.big,.quick,.minis,.fonds,.accents,.cal-head,.cal-grid,.cal-months,.days-grid,.mini-legend,.chart-legend,.chart-head,.pc-row,.caf-r,.qt .r,.rp-line,.rp-bar,.fix-main,.an-leg,.btn,h3,p,label,dl>div,.set-list>button';
const VIF = { memo: new Map(), mo: null, cle: '', saisie: -1e6, saute: false, t: -1e6, t0: -1e6, pre: [] };
const gros = e => e.matches('.chart-wrap,.ring-wrap,.tbl-wrap,.cal-grid,.days-grid'); // un graphique : fondu enchaîné, l'ancien tient jusqu'à ce que le nouveau soit là
const montre = e => e.offsetHeight > 0 && e.offsetWidth > 0;
function pieces(box) {
  const out = [], va = e => { for (const k of e.children) { if (/(^| )mv-/.test(k.className && k.className.baseVal === undefined ? k.className : '') || k.classList.contains('seg-ind') || !montre(k) || k.matches(BLOC)) continue; if (k.matches(PIECE) || !k.querySelector(PIECE)) out.push(k); else va(k); } };
  va(box); return out;
}
const ecart = (e, box) => { let x = 0, y = 0, n = e; while (n && n !== box) { x += n.offsetLeft; y += n.offsetTop; const p = n.offsetParent; if (!p || !box.contains(p)) { if (p !== box) { const b = haut(box), o = haut(n); return { x: o.x - b.x, y: o.y - b.y }; } break; } n = p; } return { x, y }; };
const haut = e => { let x = 0, y = 0; while (e) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return { x, y }; };
const signe = e => (e.matches('.big,.hero-mode') || e.querySelector('.big') ? '' : e.matches('.chart-wrap,.ring-wrap') ? e.innerHTML.length : e.textContent) + '|' + qa('input[placeholder]', e).map(i => i.placeholder).join() + (e.className || '') + '|' + qa('[hidden]', e).length;
const nomDe = e => (e.id ? '#' + e.id : e.dataset.id ? e.dataset.act + e.dataset.id : null);
// Où l'on regarde : l'écran affiché et chaque fenêtre ouverte.
function lieux() {
  const L = []; const v = q('.view:not([hidden])'); if (v && !q('#app').hidden) qa(BLOC, v).forEach(b => { if (montre(b) && !b.closest('.mv-passe') && !(b.matches('.mini') && !b.closest('.hero,.card'))) L.push([b, 'v']); });
  for (const [b, f] of [['#sheet-bg', '#sheet'], ['#panel-bg', '#panel']]) { const B0 = q(b); if (B0 && !B0.hidden && !B0.dataset.closing && !B0._vol) L.push([q(f), 'f']); }
  qa('.pop').forEach(p => { if (!p.getAnimations().some(a => a.playState === 'running')) L.push([p, 'f']); });
  return L;
}
function photo(copies) {
  const m = new Map(), H0 = innerHeight;
  for (const [b, g] of lieux()) {
    const p = g === 'v' ? haut(b) : null, r = b.getBoundingClientRect(), vu = r.bottom > -150 && r.top < H0 + 150;
    m.set(b, { g, id: nomDe(b), x: p ? p.x : r.left, y: p ? p.y : r.top, w: b.offsetWidth, h: b.offsetHeight, s: b.scrollTop, P: !vu ? [] : pieces(b).map(e => { const d = ecart(e, b); return { e, k: nomDe(e), x: d.x, y: d.y, w: e.offsetWidth, h: e.offsetHeight, t: signe(e), b: e.matches('.seg') ? Array.from(e.children).filter(x => x.tagName === 'BUTTON' && x.offsetWidth).map(x => [x, x.offsetLeft + x.offsetWidth / 2]) : null, c: copies && d.y + r.top < H0 + 60 && d.y + r.top + e.offsetHeight > -60 ? copie(e, b) : null }; }) });
  }
  return m;
}
// Copie d'un élément, dans des enveloppes sans boîte aux mêmes classes que ses parents : elle garde son style une fois rangée à part.
function copie(e, box) { const c = e.cloneNode(true); c._env = []; for (let p = e.parentElement; p && p !== box; p = p.parentElement) { const w = p.cloneNode(false); w.removeAttribute('id'); w.style.cssText = 'display:contents'; c._env.push(w); } anonyme(c); qa('.mv-l,.mv-ch', c).forEach(x => x.remove()); c.classList.remove('mv-roule'); return c; }
const repos = () => { clearTimeout(VIF.r); VIF.r = setTimeout(() => (window.requestIdleCallback || (f => f()))(() => { if (!enPassage()) memorise(false); }, { timeout: 1500 }), 900); }; // la photo de repos ne se prend jamais en plein mouvement
const memorise = copies => { if (mvOn('listes')) VIF.memo = photo(copies); };
// Pendant l'appui sur un bouton de l'écran : une copie de chaque morceau visible et du fond de chaque carte est posée à sa place, invisible (1 %).
// Au lâcher, si quelque chose change, la copie, déjà dessinée, prend la place de l'ancien à l'image près. Sinon elle est retirée.
function prepare() {
  if (!mvOn('listes') || enPassage()) return; ranger(); memorise(true); VIF.t0 = performance.now();
  VIF.memo.forEach((m, b) => { if (m.g !== 'v') return; if (m.P.length && !b._dos) poseDos(b); m.P.forEach(u => { if (u.c && !u.e.matches('.seg,.hero-mode')) VIF.pre.push(poseCopie(b, u.c, u, 0)); }); });
}
function ranger() { clearTimeout(VIF.rp); const L = VIF.pre; VIF.pre = []; L.forEach(([E, c]) => { if (!c._sert) E.remove(); }); }
function poseCopie(b, c, u, dy) {
  c.className += ' mv-g'; c.setAttribute('aria-hidden', 'true'); c.inert = true;
  c.style.cssText += ';left:' + (u.x - b.clientLeft) + 'px;top:' + (u.y + dy - b.clientTop) + 'px;width:' + (u.w + 1) + 'px;height:' + u.h + 'px;opacity:' + ZERO + ';will-change:transform,opacity';
  const E = (c._env || []).reduce((n, w) => { w.appendChild(n); return w; }, c); if (E !== c) E.className += ' mv-env'; b.appendChild(E); return [E, c];
}
const cale = e => { const t = getComputedStyle(e).transform; if (t === 'none') return 0; const m = t.match(/-?[\d.]+(e-?\d+)?/g); return m ? +m[m.length === 16 ? 13 : 5] || 0 : 0; };
function compare() {
  H.lot(); // rien ne part avant que la page changée soit dessinée
  const M = VIF.memo, N = photo(false), saisie = performance.now() - VIF.saisie < 120, S = H.SPR.douce, T = S[S.length - 1].t, D = Math.round(T * 1000);
  // Un seul mouvement à la fois par élément (deux, et c'est l'appli qui les calcule, pas la carte graphique) : le nouveau reprend d'où en est l'ancien.
  const glisse = (e, dy) => {
    const d = dy + cale(e); if (Math.abs(d) < 0.7) return; const L = e.getAnimations().filter(a => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)), o = L.length ? +getComputedStyle(e).opacity : 1; L.forEach(a => a.cancel());
    H.anim(e, S.map(p => Object.assign({ transform: 'translateY(' + (d * p.x).toFixed(2) + 'px)', offset: p.t / T }, o < 0.99 ? { opacity: +born(o + (1 - o) * p.t / 0.2, ZERO, 1).toFixed(3) } : null)), { duration: D, easing: 'linear' });
  };
  const nait = (e, dy, tard) => { if (e.getAnimations().length) return; e.style.transformOrigin = '50% 0'; const a = H.anim(e, S.map(p => ({ transform: 'translateY(' + ((dy || 0) * p.x).toFixed(2) + 'px) scale(' + (1 - 0.1 * p.x).toFixed(4) + ')', opacity: +born((p.t - 0.04 - (tard || 0)) / 0.2, ZERO, 1).toFixed(3), offset: p.t / T })), { duration: D, easing: 'linear' }); const fo = () => { e.style.transformOrigin = ''; }; if (a) a.finished.then(fo, fo); };
  const part = (box, c, u, dy) => { if (!c) return; const s = getComputedStyle(box); if (s.position === 'static') box.style.position = 'relative';
    const E = c.isConnected ? c.closest('.mv-env') || c : poseCopie(box, c, u, dy)[0]; c._sert = true; if (dy) c.style.top = u.y + dy - box.clientTop + 'px';
    const a = u.fixe ? H.anim(c, S.map(p => ({ transform: 'translateY(' + (-(u.va || 0) * (1 - p.x)).toFixed(2) + 'px)', opacity: +born(1 - p.t / (gros(c) ? 0.24 : 0.13), 0, 1).toFixed(3), offset: p.t / T })), { duration: D, easing: 'linear', fill: 'forwards' }) : H.anim(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.92)' }], { duration: 180, easing: 'cubic-bezier(.4,0,.7,1)', fill: 'forwards' }), ote = () => quandPose(() => E.remove()); if (a) a.finished.then(ote, ote); else ote(); };
  N.forEach((n, b) => {
    let o = M.get(b); if (!o && n.id) for (const x of M.values()) if (x.id === n.id) { o = x; break; }
    if (!o) { if (n.g === 'v' && M.size && !b.matches('.mini')) nait(b, 0); return; } // nouvelle carte
    const dy = o.y - n.y, dh = o.h !== n.h; // la boîte : sa place, puis sa taille
    if (n.g === 'v') glisse(b, dy);
    const g = n.g === 'f' && verre(b); if (g) {
      qa('.mv-c', b.parentElement).forEach(x => x.remove()); couches(b);
      if (b.scrollHeight <= b.clientHeight + 1) { b.style.overflow = 'visible'; clearTimeout(b._ov); b._ov = setTimeout(() => { b.style.overflow = ''; }, D + 40); } // elle rétrécit : ce qui part au-dessus n'est pas coupé
    }
    if ((dh && Math.abs(o.h - n.h) > 1) || (b._dos && b._dos._va)) (g ? etire : dos)(b, o, n, S, T, D);
    const base = n.g === 'v' ? 0 : o.y - n.y; // fenêtre calée en bas : son haut a bougé, pas ce qu'elle contient
    if (o.s || b.scrollTop) return;
    const reste = new Set(o.P), par = new Map(o.P.map(u => [u.e, u])), parK = new Map(o.P.filter(u => u.k).map(u => [u.k, u])), Q = [];
    n.P.forEach(u => { const a = par.get(u.e) || (u.k && parK.get(u.k)); if (a && reste.has(a)) { reste.delete(a); Q.push([u, a]); } else Q.push([u, null]); });
    Q.forEach(q2 => { if (q2[1]) return; const u = q2[0]; for (const a of reste) if (a.t === u.t && a.h === u.h) { reste.delete(a); q2[1] = a; return; } });
    Q.forEach(q2 => { if (q2[1]) return; const u = q2[0]; for (const a of reste) if (!a.k && !u.k && a.e.tagName === u.e.tagName && Math.abs(a.y + base - u.y) < 30) { reste.delete(a); q2[1] = a; return; } });
    let d = base;
    Q.forEach(([u, a]) => {
      if (!a) { nait(u.e, d, n.h > o.h ? 0.2 * born((u.y + u.h - o.h) / (n.h - o.h), 0, 1) : 0); return; } // pas avant que la carte ait grandi jusque-là
      d = a.y + base - u.y; glisse(u.e, d);
      if (a.t === u.t && a.c && !u.c) u.c = a.c; // inchangé : sa copie resservira si la suite du rendu le modifie (graphiques dessinés après)
      if (a.b && u.b && a.b.length !== u.b.length) u.b.forEach(([x, c]) => { const v = a.b.find(z => z[0] === x || z[0].textContent === x.textContent); if (!v) { nait(x, 0); return; } const dx = v[1] - c; if (Math.abs(dx) > 1) H.anim(x, S.map(p => ({ transform: 'translateX(' + (dx * p.x).toFixed(2) + 'px)', offset: p.t / T })), { duration: D, easing: 'linear' }); });
      if (a.t !== u.t && !saisie && a.c && !u.e.matches('.big,.seg,.hero-mode') && !u.e.querySelector('.big')) { // même place, autre contenu : fondu de l'un à l'autre
        part(b, a.c, Object.assign({}, a, { fixe: true, va: d }), base); if (!u.e.getAnimations().some(x => x.effect.getKeyframes().some(k => k.opacity != null && k.opacity !== '1'))) H.anim(u.e, [{ opacity: ZERO }, { opacity: 1 }], { duration: gros(u.e) ? 200 : 170, delay: gros(u.e) ? 0 : 40, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'backwards' });
      }
    });
    if (!saisie || reste.size < 4) reste.forEach(u => part(b, u.c, u, base));
  });
  pret(q('.view:not([hidden])')); VIF.memo = N; VIF.t = performance.now(); quandPose(ranger); repos();
}
// La fenêtre : son verre est déjà un calque à part (`verre`), il s'étire de l'ancienne taille à la nouvelle.
function etire(b, o, n, S, T, D) {
  const F = FEN.get(b), g = F.g, cs = getComputedStyle(g).transform, m = (cs.match(/-?[\d.]+(e-?\d+)?/g) || [1, 0, 0, 1, 0, 0]).map(Number), av = F.r, h0 = (av ? av.h : o.h) * (cs === 'none' ? 1 : m[3]), y0 = (av ? av.y : o.y) + (cs === 'none' ? 0 : m[5]);
  g.getAnimations().forEach(a => { if (a.effect.getKeyframes().some(k => k.transform)) a.cancel(); }); cadre(b); const k = h0 / F.r.h, y = y0 - F.r.y;
  H.anim(g, S.map(p => ({ transform: 'translateY(' + (y * p.x).toFixed(2) + 'px) scaleY(' + (1 + (k - 1) * p.x).toFixed(5) + ')', offset: p.t / T })), { duration: D, easing: 'linear' });
}
// Fond de la carte ou de la fenêtre, sur un calque à part : lui seul change de taille (le texte n'est jamais étiré). Deux fonds se relaient :
// l'ancien, déjà dessiné, s'étire jusqu'à la nouvelle taille ; le nouveau se dessine dessous, invisible, et prend la place à la fin.
function poseDos(b) {
  const cs = getComputedStyle(b); if ((cs.backgroundColor === 'rgba(0, 0, 0, 0)' && cs.backgroundImage === 'none') || b.scrollTop) return null;
  const f = b._dos = document.createElement('i'), st = f.style; f.className = 'mv-dos'; f.setAttribute('aria-hidden', 'true');
  st.background = cs.background; st.border = cs.border; st.borderRadius = cs.borderRadius; st.boxShadow = cs.boxShadow; if (b.matches('.pop')) st.backdropFilter = st.webkitBackdropFilter = cs.backdropFilter;
  st.inset = '-' + cs.borderTopWidth + ' -' + cs.borderRightWidth + ' -' + cs.borderBottomWidth + ' -' + cs.borderLeftWidth; b.prepend(f); return f;
}
function dos(b, o, n, S, T, D) {
  const f = b._dos && b._dos.isConnected ? b._dos : (b.classList.remove('mv-sansdos'), poseDos(b)); if (!f) return;
  let h0 = parseFloat(f.style.height) || o.h, k0 = 1, y0 = n.g === 'v' ? 0 : o.y - n.y; // déjà en mouvement : on repart de la taille affichée à cet instant
  if (f._va) { const m = (getComputedStyle(f).transform.match(/-?[\d.]+(e-?\d+)?/g) || [1, 0, 0, 1, 0, 0]).map(Number); k0 = m[3]; y0 += m[5]; f.getAnimations().forEach(a => a.cancel()); }
  let g = f._va; if (!g) { b.classList.remove('mv-sansdos'); g = f._va = poseDos(b); if (!g) return; b._dos = f; }
  f.style.height = h0 + 'px'; f.style.bottom = 'auto'; f.style.opacity = 1; b.classList.add('mv-sansdos');
  const k1 = n.h / h0, a = H.anim(f, S.map(p => ({ transform: 'translateY(' + (y0 * p.x).toFixed(2) + 'px) scaleY(' + (k1 + (k0 - k1) * p.x).toFixed(5) + ')', offset: p.t / T })), { duration: D, easing: 'linear', fill: 'forwards' });
  const fin = () => { if (b._dos !== f || !f._va) return; g.style.opacity = 1; b._dos = g; f.remove(); }; if (a) a.finished.then(fin, () => {}); else fin();
}
const nous = r => { const L = [...r.addedNodes, ...r.removedNodes]; return r.type === 'childList' ? L.length && L.every(n => n.nodeType === 1 && (/(^| )(mv-|seg-ind)/.test(n.getAttribute('class') || '')) || n.nodeType === 8) || !!(r.target.closest && r.target.closest('.big,.mv-g,.mv-ch,.mt2')) : r.type === 'characterData' ? !r.target.parentElement || !!r.target.parentElement.closest('.big,.mv-g') : !!r.target.closest('.mv-g'); };
export function listesInit(cle) {
  VIF.lis = cle; VIF.cle = cle();
  const opt = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] };
  VIF.mo = new MutationObserver(R => {
    if (!mvOn('listes')) return;
    if (R.every(nous)) return;
    qa('.view:not([hidden]) .mv-sansdos').forEach(b => { if (!b._dos || !b._dos.isConnected) b.classList.remove('mv-sansdos'); }); // carte réécrite d'un bloc : elle reprend son fond
    const c = VIF.lis(); if (c !== VIF.cle || VIF.saute || PAS) { VIF.cle = c; VIF.saute = false; if (!PAS) { pret(q('.view:not([hidden])')); memorise(false); } FEN.forEach((F, s0) => { if (!F.b.hidden && mvOn('ouvre')) couches(s0); }); repos(); return; }
    compare();
  });
  [q('.main'), q('#sheet'), q('#panel')].forEach(e => e && VIF.mo.observe(e, opt));
  VIF.suis = p => VIF.mo.observe(p, opt);
  // La photo « avant », avec une copie de ce qui est à l'écran, est prise au toucher, avant que quoi que ce soit ne change.
  addEventListener('click', e => { if (e.target.closest && e.target.closest('.tabbar,[data-act="prev-month"],[data-act="next-month"],[data-act="prev-year"],[data-act="next-year"]')) return; if (performance.now() - VIF.t > 60 && !(VIF.pre.length && performance.now() - VIF.t0 < 900)) memorise(true); if (VIF.pre.length) VIF.rp = setTimeout(() => quandPose(ranger), 700); }, true);
  // Seulement les boutons qui changent l'écran sur place (choix, dépliants), et si le doigt ne fait pas défiler : une ligne touchée en défilant ne coûte rien.
  let av = 0; const stop = () => { clearTimeout(av); av = 0; };
  addEventListener('pointerdown', e => { stop(); const b = e.button > 0 ? null : e.target.closest && e.target.closest('.view .seg button,.view [aria-expanded],.view [aria-pressed]'), x = e.clientX, y = e.clientY; if (!b || b.closest('.row:not([aria-expanded])')) return; VIF.x = x; VIF.y = y; av = setTimeout(prepare, 24); }, { capture: true, passive: true });
  addEventListener('pointermove', e => { if (av && Math.hypot(e.clientX - VIF.x, e.clientY - VIF.y) > 8) stop(); }, { capture: true, passive: true }); addEventListener('click', stop, true);
  addEventListener('pointercancel', () => { stop(); VIF.rp = setTimeout(() => quandPose(ranger), 60); });
  addEventListener('pointerup', () => { clearTimeout(VIF.rp); if (VIF.pre.length) VIF.rp = setTimeout(() => quandPose(ranger), 900); }, true);
  addEventListener('input', () => { VIF.saisie = performance.now(); }, true);
  addEventListener('resize', () => { clearTimeout(VIF.r); VIF.r = setTimeout(() => memorise(false), 200); });
  pret(q('.view:not([hidden])')); memorise(false);
}
export const suisPop = p => { if (VIF.suis && mvOn('listes')) { couches(p); VIF.suis(p); setTimeout(() => memorise(false), 520); } };
export const sauteVif = () => { VIF.saute = true; };

/* ---------- 7. le montant se range en haut quand on défile ---------- */
export function hautInit() {
  const el = q('#hero-amount'); if (!el || !window.IntersectionObserver) return;
  new IntersectionObserver(es => { const e = es[es.length - 1]; document.documentElement.classList.toggle('mv-h', !e.isIntersecting && e.boundingClientRect.top < 80 && e.boundingClientRect.height > 0); }, { rootMargin: '-52px 0px 0px 0px', threshold: 0 }).observe(el);
}
