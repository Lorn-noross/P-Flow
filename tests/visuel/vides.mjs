// Vidéo du propriétaire (26/12/2026) : « des clignotements partout, comme s'il y avait des actualisations ». Compter les images affichées ne
// suffit pas : une image peut être affichée incomplète (un calque pas encore dessiné). Le navigateur le dit lui-même dans sa trace
// (`checkerboarded_needs_raster`), à condition de dessiner comme un téléphone (GPU). Deuxième mesure : entre deux écrans, il reste toujours
// quelque chose à voir, même quand l'appli calcule longtemps (processeur ralenti ×6). `node vides.mjs [filtre]`
import { chromium } from 'playwright';
const RE = new RegExp(process.argv[2] || '.'), nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', ignoreDefaultArgs: ['--disable-gpu', '--disable-software-rasterizer'], args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-features=Vulkan', '--use-vulkan=swiftshader'] });
const T = s => '(() => { performance.mark("tape"); const e = [...document.querySelectorAll(' + JSON.stringify(s) + ')].find(e => e.getClientRects().length); e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); e.click(); })()';
const Y = (s, d) => '(() => { const e = document.querySelector(' + JSON.stringify(s) + '); scrollTo({ top: e.getBoundingClientRect().top + scrollY - ' + (d || 200) + ', behavior: "instant" }); })()', V = v => T('.tabbar [data-view="' + v + '"]'), PLUS = T('.tabbar .fab');
const type = (a, b) => [...(a ? [PLUS, T('#type-seg [data-type="' + a + '"]')] : [PLUS]), T('#type-seg [data-type="' + b + '"]')];
const G = { // [préparation…, geste mesuré]
  'ouvrir le +': [PLUS], 'fermer le +': [PLUS, T('#sheet-close')], 'dépense → revenu': type(null, 'revenu'), 'revenu → épargne': type('revenu', 'epargne'), 'épargne → dette': type('epargne', 'dette'), 'dette → dépense': type('dette', 'depense'), 'épargne : repris': [...type(null, 'epargne'), T('#ep-seg button:nth-of-type(2),#sheet .seg [data-op="retrait"]')],
  'ligne touchée': [Y('#lists .row', 300), T('#lists .row')], 'onglet Année': [V('annee')], 'onglet Réglages': [V('reglages')], 'onglet Fixes': [V('fixes')], 'retour à Mois': [V('annee'), V('mois')], 'mois suivant': [T('[data-act="next-month"]')], 'année précédente': [V('annee'), T('[data-act="prev-year"]')], 'sous-page Apparence': [V('reglages'), T('[data-act="sub"][data-sub="apparence"]')],
  'sous-page puis onglet Réglages': [V('reglages'), T('[data-act="sub"][data-sub="apparence"]'), V('reglages')], // même écran, réécrit : il s'effaçait puis revenait d'un coup (relecture du 27/12/2026)
  'Mois : reste': [T('#hero-mode button:last-of-type')], 'Année : reste': [V('annee'), T('#y-mode button:last-of-type')], 'URSSAF dépliée': [T('#uc-card [aria-expanded],.uc-line')], 'calendrier': [T('[data-act="month-cal"]')], 'panneau budget': [Y('.bg-row', 200), T('.bg-row')]
};
let faux = 0, n = 0; const dit = (ok, t) => { n++; if (!ok) faux++; console.log((ok ? '✓ ' : '✗ ') + t); };
const c0 = await nav.newBrowserCDPSession();
for (const [nom, suite] of Object.entries(G).filter(([k]) => RE.test(k))) {
  const x = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark', locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await x.newPage(), err = []; p.on('pageerror', e => err.push(e.message));
  await p.addInitScript(() => { window.__m = []; addEventListener('message', e => window.__m.push(e.data)); }); await p.goto('file://' + (process.env.APPLI || '/tmp/demo/appli.html')); await p.waitForFunction(() => window.__m.some(x => x.pret));
  await p.evaluate(() => { const d = document.documentElement; d.setAttribute('data-noir', ''); d.setAttribute('data-accent', 'graphite'); d.setAttribute('data-fond', 'halo'); }); await p.waitForTimeout(900);
  try {
    for (const g of suite.slice(0, -1)) { await p.evaluate(g => (0, eval)(g), g); await p.waitForTimeout(1200); }
    const ev = [], on = e => ev.push(...e.value); c0.on('Tracing.dataCollected', on); await c0.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['blink.user_timing', 'cc', 'benchmark', 'viz'] } });
    await p.evaluate(g => (0, eval)(g), suite.at(-1)); await p.waitForTimeout(2200); const fin = new Promise(r => c0.once('Tracing.tracingComplete', r)); await c0.send('Tracing.end'); await fin; c0.off('Tracing.dataCollected', on);
    const R = ev.filter(e => e.name === 'PipelineReporter' && e.args && (e.args.frame_reporter || e.args.chrome_frame_reporter)), t0 = (ev.find(e => e.name === 'tape') || R[0]).ts, vide = R.filter(e => { const r = e.args.frame_reporter || e.args.chrome_frame_reporter; return r.has_missing_content || r.checkerboarded_needs_raster || r.checkerboarded_needs_record; });
    const tot = vide.length === 1 && vide[0].ts - t0 < 1e5; // une seule, au tout début : un chiffre encore invisible dans un bloc encore invisible
    dit(R.length > 12 && (!vide.length || tot) && !err.length, nom.padEnd(24) + R.length + ' images, ' + vide.length + ' incomplètes ' + vide.map(e => Math.round((e.ts - t0) / 1000) + 'ms').join(' ') + (err[0] || ''));
  } catch (e) { dit(false, nom + ' : ' + e.message.split('\n')[0].slice(0, 120)); }
  if (/onglet|mois suivant|année préc|sous-page|retour/.test(nom)) { // l'écran n'est jamais vide
    await p.close(); const p2 = await x.newPage(); await p2.addInitScript(() => { window.__m = []; addEventListener('message', e => window.__m.push(e.data)); }); await p2.goto('file://' + (process.env.APPLI || '/tmp/demo/appli.html')); const c = await x.newCDPSession(p2); await p2.waitForFunction(() => window.__m.some(x => x.pret)); await p2.waitForTimeout(900); for (const g of suite.slice(0, -1)) { await p2.evaluate(g => (0, eval)(g), g); await p2.waitForTimeout(1200); }
    await c.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    const m = await p2.evaluate(g => new Promise(ok => { const L = [], t0 = performance.now(); (0, eval)(g); (function f() { let s = 0; const op = e => { let o = 1; for (; e && e !== document.body; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
      for (const e of document.querySelectorAll('.view .hero,.view .card,.view .page-intro,.view .set-list')) { const r = e.getBoundingClientRect(); if (r.height && r.top < 500 && r.bottom > 60 && r.right > 40 && r.left < 350) s = Math.max(s, op(e)); } L.push([Math.round(performance.now() - t0), s]); if (performance.now() - t0 < 900) requestAnimationFrame(f); else ok(L); })(); }), suite.at(-1));
    const bas = m.reduce((a, b) => (b[1] < a[1] ? b : a)); dit(m.length > 2 && bas[1] > 0.12, nom.padEnd(24) + 'jamais vide : au plus bas ' + Math.round(bas[1] * 100) + ' % à ' + bas[0] + ' ms');
  }
  await x.close();
}
console.log(faux ? faux + ' défaut(s) sur ' + n : n + ' vérifications, 0 défaut'); await nav.close(); process.exitCode = faux || !n ? 1 : 0;
