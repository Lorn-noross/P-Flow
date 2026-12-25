// Aucune couleur claire ne doit passer dans un thème sombre, ni l'inverse : chaque couleur du thème est comparée avec et sans le nouveau
// look, dans toutes les combinaisons (clair, sombre, noir absolu × couleurs × fonds), puis le haut de l'écran est mesuré en défilant.
import { chromium } from 'playwright';
const U = 'file://' + (process.env.APPLI || '/tmp/demo/appli.html'), b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: 'dark' }), p = await c.newPage(); p.on('pageerror', e => console.log('ERREUR', e.message));
await p.addInitScript(() => { window.__m = []; addEventListener('message', e => window.__m.push(e.data)); }); await p.goto(U); await p.waitForFunction(() => window.__m.some(x => x.pret)); await p.evaluate(() => __MV__({ look: '2' })); await p.waitForTimeout(500);
const r = await p.evaluate(() => {
  const d = document.documentElement, noms = new Set(), out = [], e = document.createElement('i'); document.body.append(e);
  for (const f of document.styleSheets) for (const g of f.cssRules) { const lis = x => { if (x.style && /:root/.test(x.selectorText || '')) for (const n of x.style) if (n.startsWith('--')) noms.add(n); if (x.cssRules) [...x.cssRules].forEach(lis); }; lis(g); }
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
  const lum = n => { e.style.color = 'rgb(1,2,3)'; e.style.color = 'var(' + n + ')'; const v = getComputedStyle(e).color; if (v === 'rgb(1, 2, 3)' || !getComputedStyle(d).getPropertyValue(n).trim()) return null; g.clearRect(0, 0, 1, 1); g.fillStyle = v; g.fillRect(0, 0, 1, 1); const [r, v2, b, a] = g.getImageData(0, 0, 1, 1).data; return a < 40 ? null : (0.299 * r + 0.587 * v2 + 0.114 * b) / 255; };
  const set = (a, v) => (v == null ? d.removeAttribute(a) : d.setAttribute(a, v)); let n = 0;
  for (const [s, noir] of [['light', null], ['light', ''], ['dark', null], ['dark', '']]) for (const ac of [null, 'violet', 'rouge', 'ambre', 'vert', 'graphite']) for (const fo of [null, 'aurore', 'halo', 'lumiere', 'crepuscule', 'soie', 'uni']) {
    set('data-scheme', s); set('data-noir', noir); set('data-accent', ac); set('data-fond', fo);
    set('data-look', null); const A = {}; noms.forEach(k => A[k] = lum(k)); set('data-look', '2');
    noms.forEach(k => { if (/gradient|inset|blur|px/.test(getComputedStyle(d).getPropertyValue(k))) return; const x = lum(k); if (x == null || A[k] == null) return; n++; if (Math.abs(x - A[k]) > 0.3) out.push([s, noir == null ? '' : 'noir', ac || 'bleu', fo || 'reflets', k, A[k].toFixed(2) + ' → ' + x.toFixed(2)].join(' ')); });
  }
  e.remove(); return { n, out };
});
console.log(r.n, 'couleurs comparées,', r.out.length, 'anormales'); [...new Set(r.out.map(x => x.replace(/^(\S+ \S*) \S+ \S+/, '$1')))].slice(0, 20).forEach(x => console.log('  ', x));
// Défilement : le haut de l'écran (derrière l'heure et les pilules) garde la clarté du thème.
let ko = 0, tot = 0; const P = {};
for (const [th, noir] of [['clair', 0], ['sombre', 0], ['sombre', 1]]) for (const fond of ['', 'halo', 'soie', 'uni']) for (const acc of ['', 'graphite']) {
  await p.emulateMedia({ colorScheme: th === 'clair' ? 'light' : 'dark' });
  await p.evaluate(([n, f, a, t]) => { const d = document.documentElement, s = (k, v) => (v == null ? d.removeAttribute(k) : d.setAttribute(k, v)); s('data-scheme', t === 'clair' ? 'light' : 'dark'); s('data-noir', n ? '' : null); s('data-fond', f || null); s('data-teinte', f === 'uni' ? 'neutre' : null); s('data-accent', a || null); scrollTo({ top: 640, behavior: 'instant' }); }, [noir, fond, acc, th]); await p.waitForTimeout(350);
  const nom = [th, noir ? 'noir' : 'normal', fond || 'reflets', acc || 'bleu'].join('_'), img = (await p.screenshot({ clip: { x: 0, y: 0, width: 390, height: 9 } })).toString('base64');
  const l = await p.evaluate(async i => { const m = new Image(); m.src = 'data:image/png;base64,' + i; await m.decode(); const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const g = c.getContext('2d'); g.drawImage(m, 0, 0); const D = g.getImageData(0, 0, c.width, c.height).data; let t = 0; for (let i = 0; i < D.length; i += 4) t += 0.299 * D[i] + 0.587 * D[i + 1] + 0.114 * D[i + 2]; return t / (D.length / 4) / 255; }, img);
  tot++; if (th === 'clair' ? l < 0.75 : l > 0.25) { ko++; console.log('   haut anormal :', nom, l.toFixed(2)); }
  if (process.env.OUT && nom === 'sombre_noir_reflets_bleu') await p.screenshot({ path: process.env.OUT });
}
console.log(tot, 'réglages défilés,', ko, 'hauts anormaux');
process.exitCode = r.out.length || ko || !r.n || !tot ? 1 : 0; await b.close();
