// Le code reste dans le cadre de docs/carte-du-code.md (demande du propriétaire, 26/12/2026 : code propre, léger, sans morceaux qui se marchent
// dessus). Une exception se justifie ici, à côté de son nombre. `node tests/proprete.mjs`
import fs from 'node:fs';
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
console.log(faux ? faux + ' écart(s) sur ' + n + ' contrôles' : n + ' contrôles, code dans le cadre'); process.exitCode = faux ? 1 : 0;
