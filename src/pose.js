// Une seule façon de mettre à jour l'écran (contrôle du 26/12/2026). Avant, chaque rendu recréait tout le contenu de l'écran (environ 400 éléments
// pour un toucher qui en change dix) : le téléphone redessinait tout et l'affichait vide une image ou deux, d'où les « actualisations » vues par le
// propriétaire. `pose` compare le nouveau contenu à celui qui est affiché et ne touche qu'à ce qui a changé ; un élément inchangé reste le même.
// Les textes viennent toujours de `esc()` : `pose` ne protège rien de plus qu'`innerHTML`.
const AJOUT = /(^| )(mv-(dos|g|l|ch|passe|env|b|c)|seg-ind)( |$)/; // posés par les animations : ils ne sont pas dans le contenu, on n'y touche pas
const ETAT = /^(mv-|has-ind$)/; // classes posées par les animations sur un élément du contenu
const GARDE = /^(will-change|transform-origin|--lg)$/; // réglages de calque et de verre
const ajout = n => n.nodeType === 1 && AJOUT.test(n.getAttribute('class') || '');
const cle = n => (n.nodeType !== 1 ? '' : n.id ? '#' + n.id : n.dataset && (n.dataset.id || n.dataset.k) ? (n.dataset.act || '') + '|' + (n.dataset.id || n.dataset.k) : '');
const genre = n => (n.nodeType === 1 ? n.nodeName + ' ' + (n.getAttribute('class') || '').split(' ')[0] : n.nodeType);
const T = document.createElement('template');

function style(a, v) { // le style écrit par le contenu, sans perdre celui des animations
  if (a._st === v) return; const s = a.style, g = []; for (let i = 0; i < s.length; i++) if (GARDE.test(s[i])) g.push([s[i], s.getPropertyValue(s[i])]);
  s.cssText = v || ''; g.forEach(([k, x]) => s.setProperty(k, x)); a._st = v; if (!s.length) a.removeAttribute('style');
}
function attributs(a, b) {
  for (const { name, value } of b.attributes) {
    if (name === 'style') { if (a._st === undefined && a.getAttribute('style') === value) a._st = value; style(a, value); continue; }
    const v = name === 'class' ? value + (a.getAttribute('class') || '').split(' ').filter(c => ETAT.test(c)).map(c => ' ' + c).join('') : value;
    if (a.getAttribute(name) !== v) a.setAttribute(name, v);
  }
  for (const { name } of Array.from(a.attributes)) if (!b.hasAttribute(name) && name !== 'data-lg') {
    if (name === 'style') { if (a._st) style(a, ''); } else if (name === 'class') { const c = a.getAttribute('class').split(' ').filter(x => ETAT.test(x)).join(' '); if (c) a.setAttribute('class', c); else a.removeAttribute('class'); } else a.removeAttribute(name);
  }
}
function pareil(a, b) { // même élément, contenu peut-être différent
  if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
  if (a.nodeType !== 1) return;
  if (a.namespaceURI !== 'http://www.w3.org/1999/xhtml') { if (!a.isEqualNode(b)) a.replaceWith(b); return; } // dessin (icône, graphique) : d'un bloc
  attributs(a, b);
  if (a._txt != null && a._txt === b.textContent) return; // montant déjà mis en forme (centimes en petit)
  enfants(a, b);
}
function enfants(a, b, garde) {
  const passe = n => { while (n && (n === garde || ajout(n))) n = n.nextSibling; return n; }, C = new Map(), V = new Set();
  for (let n = passe(a.firstChild); n; n = passe(n.nextSibling)) { const c = cle(n); if (c && !C.has(c)) C.set(c, n); }
  for (const n of b.childNodes) { const c = cle(n); if (c) V.add(c); }
  let k = passe(a.firstChild);
  for (const n of Array.from(b.childNodes)) {
    const c = cle(n); let m = null;
    if (c) { m = C.get(c) || null; C.delete(c); if (m && m.nodeName !== n.nodeName) m = null; } else for (let z = k, i = 0; z && i < 4 && !m; z = passe(z.nextSibling), i++) if (!cle(z) && genre(z) === genre(n)) m = z;
    if (!m) { a.insertBefore(n, k); continue; }
    while (k && k !== m && !(cle(k) && V.has(cle(k)))) { const s = passe(k.nextSibling); k.remove(); k = s; } // ce qui est parti est retiré, le reste ne bouge pas
    if (k === m) k = passe(m.nextSibling); else a.insertBefore(m, k);
    pareil(m, n);
  }
  while (k) { const s = passe(k.nextSibling); k.remove(); k = s; }
}
export function pose(el, html, garde) { if (!el) return; T.innerHTML = html; enfants(el, T.content, garde); T.replaceChildren(); }
export const poseTexte = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
