// Le code reste dans le cadre de docs/carte-du-code.md (demande du propriétaire, 26/12/2026 : code propre, léger, sans morceaux qui se marchent
// dessus). Une exception se justifie ici, à côté de son nombre. `node tests/proprete.mjs`
import fs from 'node:fs'; import { parseAst } from 'vite';
const lis = f => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8'), F = Object.fromEntries(fs.readdirSync(new URL('../src/', import.meta.url)).filter(f => f.endsWith('.js')).map(f => [f, lis(f)]));
const nu = s => s.split('\n').map(l => l.replace(/^\s*\/\/.*$/, '').replace(/ \/\/ .*$/, '')).join('\n'); let faux = 0, n = 0;
const compte = (re, f) => (nu(F[f]).match(re) || []).length;
const max = (quoi, re, permis, pourquoi) => { for (const f in F) { const k = compte(re, f), m = permis[f] || 0; n++; if (k > m) { faux++; console.log('✗ ' + f + ' : ' + quoi + ', ' + k + ' au lieu de ' + m + ' au plus. ' + pourquoi); } } };
max('animation lancée sans anim()', /\.animate\(/g, { 'main.js': 3, 'pickers.js': 1, 'accueil.js': 1 }, 'Passer par anim() ou springAnim().'); // main : anim(), témoin, écran de démarrage
max('calque posé à la main', /\.willChange\s*=/g, { 'main.js': 1 }, 'Passer par calque().');
max('surveillance de la page', /new MutationObserver/g, { 'main.js': 2, 'mouvement.js': 1 }, 'Voir la liste dans docs/carte-du-code.md.');
max('surveillance de taille', /new ResizeObserver/g, { 'main.js': 5, 'mouvement.js': 1 }, 'Voir la liste dans docs/carte-du-code.md.');
max('clic joué à la place du doigt', /\.click\(\)/g, { 'main.js': 2, 'mouvement.js': 2, 'accueil.js': 1 }, 'Pendant un appui, seulement anticipe() : sinon le vrai clic tombe sur ce qui vient d\'arriver dessous.');
max('minuterie sans fin', /setInterval\(/g, { 'main.js': 1 }, 'Aucune minuterie qui tourne au repos.');
// Écrans : jamais réécrits d'un bloc
const M = nu(F['main.js']); for (const f of ['renderMois', 'renderCascade', 'renderUrssaf', 'renderFinCard', 'renderEpCard', 'renderDetteCard', 'renderBudgetCard', 'renderNote', 'renderRepere', 'renderRepAnnee', 'renderParts', 'renderFixes', 'renderAnnee', 'renderAnneeBottom', 'renderChart']) {
  n++; const i = M.indexOf('function ' + f + '('); if (i < 0) { faux++; console.log('✗ ' + f + ' introuvable : mettre cette liste à jour'); continue; } const j = M.indexOf('\n}\n', i), c = M.slice(i, j);
  if (/\.innerHTML\s*=/.test(c)) { faux++; console.log('✗ ' + f + ' réécrit son contenu avec innerHTML : utiliser pose()'); }
}
// Barre du bas : une seule fonction la change
n++; const ecrit = (M.match(/setAttribute\('aria-current', 'page'\)/g) || []).length; if (ecrit > 3) { faux++; console.log('✗ aria-current écrit à ' + ecrit + ' endroits (3 : barre du bas, colonne de gauche, réglages)'); }
n++; if ((M.match(/bar\.dataset\.view = |\.tabbar'\)\.dataset\.view = /g) || []).length !== 1) { faux++; console.log('✗ l\'onglet de la barre du bas ne se change que dans versOnglet()'); }
// Mouvements : jamais une propriété qui fait redessiner ou recalculer la page
for (const f of ['main.js', 'mouvement.js', 'pickers.js']) { n++; const L = nu(F[f]).split('\n').filter(l => /\b(anim|springAnim|animFen)\(/.test(l) && /[{,]\s*(filter|clipPath|boxShadow|height|width|top|left|backgroundColor|borderRadius)\s*:/.test(l.replace(/style\.\w+|getBoundingClientRect[^;]*/g, '')) && !/cssText/.test(l)); if (L.length) { faux++; console.log('✗ ' + f + ' anime une propriété lourde : ' + L[0].trim().slice(0, 160)); } }
// Aucun nom utilisé sans exister (27/12/2026 : un interrupteur retiré, une ligne oubliée au bout d'un texte trop long, et l'appli ne démarrait plus).
// La construction ne le voit pas. Noms du navigateur : NAV.
const NAV = new Set('window document navigator location history localStorage sessionStorage screen innerWidth innerHeight scrollX scrollY scrollTo scrollBy visualViewport matchMedia getComputedStyle requestAnimationFrame cancelAnimationFrame requestIdleCallback cancelIdleCallback addEventListener removeEventListener dispatchEvent open caches Node NodeFilter Element HTMLElement SVGElement Image Option DOMParser FileReader File CSS KeyframeEffect Animation DocumentTimeline MutationObserver ResizeObserver IntersectionObserver PointerEvent MouseEvent KeyboardEvent TouchEvent CustomEvent Capacitor google arguments undefined getSelection CSSTransition CSSAnimation DOMMatrixReadOnly __PFLOW_TEST__ __APP_VERSION__ __APP_BUILD__ __PAGES_URL__ __NOTES_VERSION__ __NOTES__'.split(' '));
for (const f in F) {
  const la = new Set(), vu = new Map(), motif = p => { if (!p) return; const t = p.type; if (t === 'Identifier') la.add(p.name); else if (t === 'ObjectPattern') p.properties.forEach(q => motif(q.value || q.argument)); else if (t === 'ArrayPattern') p.elements.forEach(motif); else if (t === 'AssignmentPattern') motif(p.left); else if (t === 'RestElement') motif(p.argument); };
  (function va(x, haut, cle) {
    const t = x.type; if (t === 'VariableDeclarator') motif(x.id); else if (/Function|^Class/.test(t)) { motif(x.id); (x.params || []).forEach(motif); } else if (t === 'CatchClause') motif(x.param); else if (/^Import.*Specifier$/.test(t)) la.add(x.local.name);
    else if (t === 'Identifier' && !((cle === 'property' && !haut.computed) || (cle === 'key' && !haut.computed) || /^(Import|Export).*Specifier$|^LabeledStatement$|^(Break|Continue)Statement$|^MetaProperty$/.test(haut.type)) && !vu.has(x.name)) vu.set(x.name, F[f].slice(0, x.start).split('\n').length);
    for (const k in x) for (const c of [x[k]].flat()) if (c && typeof c.type === 'string') va(c, x, k);
  })(parseAst(F[f]), {}, '');
  const L = [...vu].filter(([k]) => !la.has(k) && !NAV.has(k) && !(k in globalThis)); n++;
  if (vu.size < 3 || L.length) { faux++; console.log('✗ ' + f + ' : ' + (L.map(([k, l]) => k + ' (ligne ' + l + ')').join(', ') || 'aucun nom lu') + ', utilisé sans exister'); }
}
console.log(faux ? faux + ' écart(s) sur ' + n + ' contrôles' : n + ' contrôles, code dans le cadre'); process.exitCode = faux ? 1 : 0;
