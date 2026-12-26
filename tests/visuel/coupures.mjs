// Chasse aux coupures : pour chaque geste, l'image juste avant et la toute première image du mouvement (animations figées à 0) doivent être
// presque identiques. Une grande zone qui change d'un coup = quelque chose qui coupe net.
// Fenêtres et réglages d'apparence seulement : les écrans gardent leurs animations de la 0.2.3 (retour du 26/12/2026).
// node tests/visuel/coupures.mjs [filtre] [sombre|clair] ; OUT=dossier pour les images des coupures
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const RE = new RegExp(process.argv[2] || '.'), TH = process.argv[3] || 'sombre', OUT = process.env.OUT || '/tmp/coup'; mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const V = v => `document.querySelector('.tabbar [data-view="${v}"]').click()`, C = s => `(()=>{const e=[...document.querySelectorAll(${JSON.stringify(s)})].find(x=>x.getClientRects().length);if(!e)throw new Error('absent : '+${JSON.stringify(s)});e.click()})()`, Y = (s, t = 300) => `(()=>{const e=[...document.querySelectorAll(${JSON.stringify(s)})].find(x=>x.getClientRects().length);if(!e)throw new Error('absent : '+${JSON.stringify(s)});scrollTo({top:scrollY+e.getBoundingClientRect().top-${t},behavior:'instant'})})()`;
const PLUS = C('.fab'), R = s => [V('reglages'), C(`[data-act="sub"][data-sub="${s}"]`)];
const G = { // nom : [préparation…, geste]
  'saisie : revenu': [PLUS, C('#type-seg [data-type="revenu"]')], 'saisie : épargne': [PLUS, C('#type-seg [data-type="epargne"]')], 'saisie : dette': [PLUS, C('#type-seg [data-type="dette"]')], 'saisie : dette → dépense': [PLUS, C('#type-seg [data-type="dette"]'), C('#type-seg [data-type="depense"]')],
  'saisie : épargne → solde': [PLUS, C('#type-seg [data-type="epargne"]'), C('#op-seg [data-op="solde"]')], 'saisie : chaque mois': [PLUS, C('#freq-seg [data-f="mois"]')], 'saisie : semaine': [PLUS, C('#freq-seg [data-f="semaine"]')], 'saisie : durée': [PLUS, C('#type-seg [data-type="dette"]'), C('#know-seg [data-k="duree"]')],
  'saisie : erreur': [PLUS, C('#f-save')], 'saisie : supprimer ?': [Y('#lists', 120), C('#lists .row[data-act="edit-entry"]'), C('#f-delete')],
  'apparence : thème clair': [...R('apparence'), C('[data-act="theme"]:nth-child(2),#theme-seg button:nth-child(2)')], 'apparence : accent': [...R('apparence'), C('[data-act="accent"][data-a="vert"]')], 'apparence : noir absolu': [...R('apparence'), `(()=>{const c=[...document.querySelectorAll('#sub-apparence input[type=checkbox]')].find(x=>x.getClientRects().length);c.click()})()`], 'apparence : fond': [...R('apparence'), Y('#fonds', 200), C('#fonds [data-t="aurore"]')], 'apparence : relief': [...R('apparence'), Y('#styles', 200), C('#styles [data-t="relief"]')],
  'panneau : budget': [Y('.bg-row', 200), C('.bg-row')], 'panneau : dette': [Y('#dt-card', 200), C('#dt-card .row')], 'panneau : dette → rembourser': [Y('#dt-card', 200), C('#dt-card .row'), C('#panel [data-act^="dv"],#panel .btn')], 'panneau : épargne': [Y('#ep-card', 200), C('#ep-card .row')], 'solde : mettre à jour': [C('#hero-sub .link')], 'solde : signe': [C('#hero-sub .link'), C('#panel .seg button[aria-pressed="false"]')],
};
const cmp = (p, a, z) => p.evaluate(async ([a, z]) => { // moyenne par carrés de 10 px, au mieux à un pixel près : un arrondi de position ne compte pas
  const img = async i => { const m = new Image(); m.src = 'data:image/png;base64,' + i; await m.decode(); return m; }, A0 = await img(a), B0 = await img(z), W = Math.round(A0.width / 10), Ht = Math.round(A0.height / 10);
  const lis = (m, dy) => { const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; c.getContext('2d').drawImage(m, 0, dy); const d = document.createElement('canvas'); d.width = W; d.height = Ht; const g = d.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, Ht); return g.getImageData(0, 0, W, Ht).data; };
  const A = lis(A0, 0), B = [0, 1, -1].map(d => lis(B0, d)); let n = 0, x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
  for (let i = 0; i < A.length; i += 4) { const d = Math.min(...B.map(b => Math.max(Math.abs(A[i] - b[i]), Math.abs(A[i + 1] - b[i + 1]), Math.abs(A[i + 2] - b[i + 2])))); if (d > 24) { n++; const k = i / 4, x = k % W, y = (k / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  return [n / (A.length / 4) * 100, x0 * 10, y0 * 10, x1 * 10 + 10, y1 * 10 + 10]; }, [a.toString('base64'), z.toString('base64')]);
const J = Object.entries(G).filter(([k]) => RE.test(k)); let mauvais = 0, bons = 0; const L = [];
const un = async ([nom, suite]) => {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: TH === 'clair' ? 'light' : 'dark' }), p = await c.newPage(); p.on('pageerror', e => L.push('ERREUR ' + nom + ' ' + e.message));
  await p.addInitScript(() => { window.__m = []; addEventListener('message', e => window.__m.push(e.data)); }); await p.goto('file://' + (process.env.APPLI || '/tmp/demo/appli.html')); await p.waitForFunction(() => window.__m.some(x => x.pret)); await p.evaluate(m => __MV__(m === 'avant' ? { ouvre: 0, listes: 0, haut: 0, look: '' } : { look: '2' }), process.env.MODE || ''); await p.waitForTimeout(500);
  try {
    for (const x of suite.slice(0, -1)) { await p.evaluate(x => (0, eval)(x), x); await p.waitForTimeout(1150); }
    await p.evaluate(() => { document.documentElement.classList.add('bg-hold'); document.activeElement && document.activeElement.blur(); const s = document.createElement('style'); s.textContent = '.glow{visibility:hidden}'; document.head.append(s); }); await p.waitForTimeout(250);
    const av = await p.screenshot();
    await p.evaluate(x => { const o = Element.prototype.animate; Element.prototype.animate = function (...z) { const r = o.apply(this, z); r.pause(); r.currentTime = 0; return r; }; const fige = () => document.getAnimations().forEach(a => { if ((a.constructor.name === 'CSSTransition' || String(a.effect && a.effect.pseudoElement).startsWith('::view-transition')) && a.playState === 'running') { a.pause(); a.currentTime = 0; } }); const f = () => { fige(); if (performance.now() - t0 < 400) requestAnimationFrame(f); }, t0 = performance.now(); if (document.startViewTransition) { const v = document.startViewTransition.bind(document); document.startViewTransition = f => { window.__fondu = 1; return v(f); }; } (0, eval)(x); fige(); requestAnimationFrame(f); }, suite.at(-1));
    await p.waitForTimeout(230); const ap = await p.screenshot(), [pc, x0, y0, x1, y1] = await cmp(p, av, ap), fondu = await p.evaluate(() => !!window.__fondu), mal = pc > 1.6 && !fondu; /* fondu : toute la page passe en fondu enchaîné (réglages d'apparence) */ mal ? mauvais++ : bons++;
    L.push((mal ? '✗ ' : '✓ ') + nom.padEnd(36) + (fondu ? 'fondu' : pc.toFixed(1) + ' %') + (mal ? '  zone ' + [x0, y0, x1, y1].join(',') : '')); if (mal) { const f = nom.replace(/[^a-zà-ÿ0-9]+/gi, '_'); writeFileSync(OUT + '/' + f + '_1.png', av); writeFileSync(OUT + '/' + f + '_2.png', ap); }
  } catch (e) { L.push('? ' + nom + ' : ' + e.message.split('\n')[0].slice(0, 140)); }
  await c.close();
};
const Q = J.slice(); await Promise.all([0, 1].map(async () => { while (Q.length) await un(Q.shift()); })); await b.close();
console.log(L.sort().join('\n')); console.log(bons, 'gestes sans coupure,', mauvais, 'avec coupure');
process.exitCode = !(bons + mauvais) || mauvais || L.some(x => /^(\?|ERREUR)/.test(x)) ? 1 : 0;
