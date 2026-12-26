// La bulle est-elle centrée sur son onglet ? Photo du propriétaire (26/12/2026) : décalée après un passage par Réglages. Sur PC, la barre de
// défilement apparaît ou disparaît selon l'écran, et la barre du bas change de largeur. Tous les passages d'un onglet à l'autre, sur téléphone et
// sur PC (barre de défilement visible), dans les quatre styles ; puis touchers rapides, doigt qui tire, fenêtre redimensionnée.
// Et pendant le trajet : jamais de saut en arrière. `node centre.mjs [filtre]` ; APPLI=autre page.
import { chromium } from 'playwright';
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--no-sandbox'] }), sur = process.env.APPLI || '/tmp/demo/appli.html';
const RE = new RegExp(process.argv[2] || '.'); let n = 0, faux = 0; const dit = (ok, t) => { n++; if (!ok) { faux++; console.log('✗ ' + t); } };
const O = ['mois', 'fixes', 'annee', 'reglages'], TOUS = []; { let a = 'mois'; const reste = new Set(O.flatMap(x => O.filter(y => y !== x).map(y => x + '>' + y))); while (reste.size) { const s = O.find(y => reste.has(a + '>' + y)) || [...reste][0].split('>')[0]; reste.delete(a + '>' + s); TOUS.push(s); a = s; } }
for (const [appareil, opt] of [['téléphone', { isMobile: true, hasTouch: true }], ['PC', {}]]) for (const large of [390, 412]) for (const style of ['verre', 'relief', 'bulle', 'calculette']) {
  if ((large === 412 && style !== 'verre') || !RE.test(appareil + ' ' + large + ' ' + style)) continue;
  const c = await nav.newContext({ viewport: { width: large, height: 844 }, deviceScaleFactor: 2, colorScheme: 'dark', ...opt }), p = await c.newPage(), nom = appareil + ' ' + large + ' ' + style + ' : '; p.on('pageerror', e => dit(false, nom + e.message));
  await p.addInitScript(() => { window.__m = []; addEventListener('message', e => window.__m.push(e.data)); });
  await p.goto('file://' + sur); await p.waitForFunction(() => window.__m.some(x => x.pret)); await p.waitForTimeout(900);
  if (style !== 'verre') for (const s of ['.tabbar [data-view="reglages"]', '[data-act=sub][data-sub=apparence]', '[data-act="style"][data-t="' + style + '"]', '.tabbar [data-view="mois"]']) { await p.evaluate(s => document.querySelector(s).click(), s); await p.waitForTimeout(900); }
  dit(await p.evaluate(s => (document.documentElement.dataset.style || 'verre') === s, style), nom + 'style appliqué');
  const clic = v => p.evaluate(v => document.querySelector('.tabbar [data-view="' + v + '"]').click(), v);
  const pose = async quoi => { await p.waitForTimeout(500); await p.waitForFunction(() => !window.__REPOS__ || __REPOS__(), null, { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(450); const [d, l] = await p.evaluate(() => { const a = document.querySelector('.tab-ind').getBoundingClientRect(), t = document.querySelector('.tabbar [aria-current="page"]').getBoundingClientRect(); return [a.left + a.width / 2 - t.left - t.width / 2, a.width - t.width]; }); dit(Math.abs(d) <= 0.5 && Math.abs(l) <= 0.5, nom + quoi + ' : décalée de ' + d.toFixed(1) + ' px, largeur ' + l.toFixed(1)); };
  let av = 'mois';
  for (const v of TOUS) {
    if (style === 'verre') await p.evaluate(() => { const L = window.__T = [], t0 = performance.now(); (function f() { const a = document.querySelector('.tab-ind').getBoundingClientRect(); L.push(a.left + a.width / 2); if (performance.now() - t0 < 1100) requestAnimationFrame(f); })(); });
    await clic(v); await pose(av + ' → ' + v);
    if (style === 'verre') { await p.waitForTimeout(250); const recul = await p.evaluate(() => { const T = window.__T, s = Math.sign(T.at(-1) - T[0]); let m = 0, haut = T[0]; for (const x of T) { if ((x - haut) * s > 0) haut = x; m = Math.max(m, (haut - x) * s); } return m - Math.max(0, (haut - T.at(-1)) * s); }); dit(recul < 9, nom + av + ' → ' + v + ' : recule de ' + recul.toFixed(1) + ' px en route'); }
    av = v;
  }
  for (const v of ['reglages', 'fixes', 'reglages', 'annee', 'reglages', 'fixes']) { await clic(v); await p.waitForTimeout(110); } await pose('touchers rapides');
  await clic('reglages'); await p.waitForTimeout(150); await p.setViewportSize({ width: large - 20, height: 844 }); await pose('fenêtre rétrécie en route'); await p.setViewportSize({ width: large, height: 700 }); await pose('fenêtre agrandie');
  if (style === 'verre' && !opt.hasTouch) for (const [de, a] of [['reglages', 'mois'], ['mois', 'annee'], ['annee', 'reglages']]) {
    await clic(de); await pose('avant de tirer'); const B = await p.evaluate(([x, y]) => [x, y].map(v => { const r = document.querySelector('.tabbar [data-view="' + v + '"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), [de, a]);
    await p.mouse.move(...B[0]); await p.mouse.down(); await p.mouse.move(...B[1], { steps: 14 }); await p.waitForTimeout(120); await p.mouse.up(); await pose('tirée de ' + de + ' à ' + a); dit(await p.evaluate(v => document.querySelector('.tabbar [aria-current="page"]').dataset.view === v, a), nom + 'tirée : bon onglet');
  }
  await c.close();
}
await nav.close(); console.log(faux ? faux + ' défaut(s) sur ' + n : n + ' vérifications, 0 défaut'); process.exitCode = faux || !n ? 1 : 0;
