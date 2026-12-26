// Retour du propriétaire (26/12/2026) : « le + se décale à droite », « ça reste vertical, ça se referme pas comme dans la bulle ».
// À l'ouverture : une bulle ronde, à la taille du bouton, puis la fenêtre. À la fermeture, l'inverse. Le + et la page ne bougent pas, même sur
// un PC avec sa barre de défilement et avec un pouce qui roule un peu.
import { chromium } from 'playwright';
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'], ignoreDefaultArgs: ['--hide-scrollbars'] });
let faux = 0, n = 0; const dit = (ok, t) => { n++; if (!ok) faux++; console.log((ok ? '✓ ' : '✗ ') + t); };
for (const [nom, opt] of [['téléphone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ['fenêtre étroite avec barre de défilement', { viewport: { width: 420, height: 844 } }], ['PC', { viewport: { width: 1280, height: 800 } }]]) for (const style of ['verre', 'bulle', 'calculette']) {
  const x = await nav.newContext(Object.assign({ colorScheme: style === 'bulle' ? 'light' : 'dark' }, opt)), p = await x.newPage(), err = []; p.on('pageerror', e => err.push(e.message));
  await p.addInitScript(() => { window.__m = []; addEventListener('message', e => window.__m.push(e.data)); });
  await p.goto('file://' + (process.env.APPLI || '/tmp/demo/appli.html')); await p.waitForFunction(() => window.__m.some(x => x.pret)); await p.waitForTimeout(900);
  if (style !== 'verre') { const va = async s => { await p.locator(s).filter({ visible: true }).first().click(); await p.waitForTimeout(700); }; await va('[data-act="view"][data-view="reglages"]'); await va('[data-act="sub"][data-sub="apparence"]'); await va('#styles [data-t="' + style + '"]'); await va('[data-act="view"][data-view="mois"]'); await p.waitForTimeout(500); }
  await p.evaluate(() => { // une mesure par image affichée
    window.__L = []; const vu = s => [...document.querySelectorAll(s)].find(e => e.getClientRects().length), R = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    (function f() {
      const plus = [...document.querySelectorAll('.fab,.side-add')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility === 'visible' && +getComputedStyle(e).opacity > 0.05).map(e => { const r = R(e.querySelector('svg') || e); return r.x + r.w / 2; });
      const c = vu('.mv-c'), m = c && [...c.children].map(R); let b = null; if (m) { const x = Math.min(...m.map(r => r.x)), y = Math.min(...m.map(r => r.y)); b = { x, y, w: Math.max(...m.map(r => r.x + r.w)) - x, h: Math.max(...m.map(r => r.y + r.h)) - y, disque: m[0].w }; }
      window.__L.push({ plus, b, page: R(vu('.hero')).x }); requestAnimationFrame(f);
    })();
  });
  const btn = await p.evaluate(() => { const e = [...document.querySelectorAll('.fab,.side-add')].find(e => e.getClientRects().length), r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, rond: Math.abs(r.width - r.height) < 2 }; });
  const lis = () => p.evaluate(() => window.__L.splice(0)), q = nom + ', ' + style + ' : ', X = btn.x + btn.w / 2, Y = btn.y + btn.h / 2; await lis();
  if (opt.hasTouch) { const c = await x.newCDPSession(p), T = (type, a) => c.send('Input.dispatchTouchEvent', { type, touchPoints: a == null ? [] : [{ x: a, y: Y }] }); await T('touchStart', X + 4); await p.waitForTimeout(40); await T('touchMove', X + 10); await p.waitForTimeout(40); await T('touchEnd'); }
  else { await p.mouse.move(X + 4, Y); await p.mouse.down(); await p.waitForTimeout(40); await p.mouse.move(X + 9, Y); await p.mouse.up(); }
  await p.waitForTimeout(900); const O = await lis(), fen = await p.evaluate(() => { const r = document.querySelector('#sheet').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await p.locator('#sheet-close').click(); await p.waitForTimeout(1000); const F = await lis(), tout = O.concat(F);
  const ecart = Math.max(...tout.flatMap(l => l.plus.map(v => Math.abs(v - O[0].plus[0])))), pg = Math.max(...tout.map(l => Math.abs(l.page - O[0].page)));
  dit(ecart < (btn.rond ? 1.2 : 2), q + 'le + ne se décale pas (' + ecart.toFixed(1) + ' px)'); dit(pg < 0.5, q + 'la page ne se décale pas (' + pg.toFixed(1) + ' px)');
  const bo = O.map(l => l.b).filter(Boolean), bf = F.map(l => l.b).filter(Boolean), proche = (b, r) => Math.abs(b.w - r.w) < r.w * 0.5 + 12 && Math.abs(b.x + b.w / 2 - r.x - r.w / 2) < 24;
  dit(bo.length > 6 && bf.length > 6, q + bo.length + ' et ' + bf.length + ' images de la bulle'); if (!bo.length || !bf.length) { await x.close(); continue; }
  const d = bf[bf.length - 1], u = bo[bo.length - 1];
  dit(proche(d, btn), q + 'la bulle finit sur le bouton (' + d.w.toFixed(0) + ' × ' + d.h.toFixed(0) + ')'); dit(Math.abs(u.w - fen.w) < 6 && Math.abs(u.x - fen.x) < 4, q + 'elle s\'étire jusqu\'à la fenêtre');
  if (btn.rond) { const pt = L => L.filter(b => b.w < fen.w * 0.4).map(b => b.h / b.w), a = [...pt(bo), ...pt(bf)]; dit(a.length > 2 && a.every(k => k > 0.72 && k < 1.45), q + 'ronde tant qu\'elle est petite (' + a.length + ' images, de ' + Math.min(...a).toFixed(2) + ' à ' + Math.max(...a).toFixed(2) + ')'); }
  dit(!err.length && await p.evaluate(() => !document.querySelector('.mv-c,.mv-o,.mv-b,.mv-voile,.mv-plein')), q + 'aucun reste' + (err.length ? ' : ' + err[0] : '')); await x.close();
}
console.log(faux ? faux + ' défaut(s) sur ' + n : n + ' vérifications, 0 défaut'); await nav.close(); process.exitCode = faux || n < 40 ? 1 : 0;
