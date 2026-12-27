// Arrêts en plein mouvement, vus par le propriétaire sur son téléphone (vidéos du 26/12/2026) : le mouvement part, puis le téléphone dessine
// quelque chose et tout se fige. Ici, Chrome dessine comme lui : une seule carte graphique (simulée, lente) dessine ET anime. On note, entre le
// premier et le dernier instant du mouvement : le plus long trou entre deux images, ce qui a été dessiné, et le travail de l'appli.
// Vérifié sur l'APK de test 2 : il y retrouve les arrêts, pas sur la 0.2.3. `node arrets.mjs [filtre]` ; APPLI=autre page ; TOUT=1 affiche tout.
import { chromium } from 'playwright';
const RE = new RegExp(process.argv[2] || '.'), N = +(process.env.N || 3);
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', ignoreDefaultArgs: ['--disable-gpu', '--disable-software-rasterizer'], args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-features=Vulkan', '--use-vulkan=swiftshader'] });
const D = s => `[...document.querySelectorAll(${JSON.stringify(s)})].find(e => e.getClientRects().length)`;
const T = s => ({ tape: s }), V = v => T(`.tabbar [data-view="${v}"]`), Y = (s, d) => ({ js: `(() => { const e = ${D(s)}; scrollTo({ top: e.getBoundingClientRect().top + scrollY - ${d || 200}, behavior: 'instant' }); })()` }), PLUS = T('.tabbar .fab');
export const G = {
  'onglet Fixes': [V('fixes')], 'onglet Année': [V('annee')], 'onglet Réglages': [V('reglages')], 'retour à Mois': [V('annee'), V('mois')], 'Réglages → Mois': [V('reglages'), V('mois')],
  'bulle tirée jusqu\'à Réglages': [{ tire: ['mois', 'reglages'] }],
  'mois suivant': [T('[data-act="next-month"]')], 'mois précédent': [T('[data-act="prev-month"]')], 'année précédente': [V('annee'), T('[data-act="prev-year"]')], 'sous-page Apparence': [V('reglages'), T('[data-act="sub"][data-sub="apparence"]')], 'retour aux Réglages': [V('reglages'), T('[data-act="sub"][data-sub="apparence"]'), T('#ctx .back,[data-act="sub-back"]')],
  'reste du mois': [T('#hero-mode [data-v="reste"]')], 'sur mon compte': [T('#hero-mode [data-v="reste"]'), T('#hero-mode [data-v="compte"]')], 'URSSAF dépliée': [T('#urssaf-line')], 'URSSAF repliée': [T('#urssaf-line'), T('#urssaf-line')],
  'année : reste': [V('annee'), T('#y-mode [data-v="reste"],#y-mode button:last-of-type')], 'charges fixes dépliées': [Y('#lists [data-act="toggle-fixed"]', 300), T('#lists [data-act="toggle-fixed"]')], 'face à 2025': [Y('#casc-mode', 200), T('#casc-mode [data-v="an"]')],
  'ouvrir le +': [PLUS], 'fermer le +': [PLUS, T('#sheet-close')], 'dépense → revenu': [PLUS, T('#type-seg [data-type="revenu"]')], 'revenu → épargne': [PLUS, T('#type-seg [data-type="revenu"]'), T('#type-seg [data-type="epargne"]')], 'épargne → dette': [PLUS, T('#type-seg [data-type="epargne"]'), T('#type-seg [data-type="dette"]')], 'ligne touchée': [Y('#lists .row', 300), T('#lists .row')],
  'masquer les montants': [T('.oeil')], 'entre vous, détail': [Y('#ev-card', 300), T('[data-act="ev-detail"]')], 'abonnements': [V('fixes'), T('[data-act="ab-tout"]')], 'chiffres pour la CAF': [V('annee'), Y('#caf-card', 400), T('[data-act="caf-open"]')],
  'calendrier': [T('[data-act="month-cal"]')], 'menu ⋯': [T('[data-act="er-menu"]')], 'panneau budget': [Y('.bg-row', 300), T('.bg-row')],
};
const c0 = await nav.newBrowserCDPSession(), sur = process.env.APPLI || '/tmp/demo/appli.html'; let faux = 0, n = 0;
const med = L => L.sort((a, b) => a - b)[L.length >> 1];
for (const [nom, suite] of Object.entries(G).filter(([k]) => RE.test(k))) {
  const R = [], err = [];
  for (let k = 0; k < N; k++) {
    const x = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, colorScheme: 'dark', locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await x.newPage(); p.on('pageerror', e => err.push(e.message));
    await p.addInitScript(() => {
      window.__m = []; addEventListener('message', e => window.__m.push(e.data));
      // Chaque animation dit quand elle commence vraiment à l'écran (`ready`) et quand elle finit. Le fond vivant, sans fin, ne compte pas.
      const o = Element.prototype.animate; window.__A = []; setInterval(() => window.__A.forEach(m => { if (m.fin == null) m.lit(); }), 25);
      Element.prototype.animate = function (f, opt) { const a = o.call(this, f, opt); if (window.__mes && !/(^| )mv-l( |$)/.test(this.parentElement ? this.parentElement.className : '') && !(this.closest && this.closest('.glow,.blob,.mv-temoin'))) { const m = { rep: !!(this.closest && this.closest('.tabbar,.seg-ind,.mv-b')) || !!(this.parentElement && this.parentElement.closest('.icon-btn,.qi') && this.matches('.icon-btn,.qi')), el: (this.id ? '#' + this.id : '') + '.' + (this.className.baseVal ?? this.className), d: a.effect.getComputedTiming().endTime, t: performance.now(), lit: () => { const s = a.startTime; if (s != null && s < performance.now() + 1e4 && (m.deb != null || (this.isConnected && this.checkVisibility({ visibilityProperty: true })))) m.deb = s; } }; window.__A.push(m); const fin = () => { m.lit(); m.fin = performance.now(); }; a.finished.then(fin, fin); } return a; };
    });
    await p.goto('file://' + sur); await p.waitForFunction(() => window.__m.some(x => x.pret)); await p.waitForTimeout(900); const cdp = await x.newCDPSession(p);
    const tape = async s => { const c = await p.evaluate(s => { const e = (0, eval)(s); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, D(s)); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c[0], y: c[1] }] }); await p.waitForTimeout(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    try {
      const tire = async ([de, a]) => { // doigt posé, gardé, tiré, lâché : le mouvement compte à partir du lâcher
        const [A, B] = await p.evaluate(L => L.map(v => { const r = document.querySelector('.tabbar [data-view="' + v + '"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }), [de, a]), t = (type, o) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: o ? [o] : [] });
        await t('touchStart', A); await p.waitForTimeout(450); for (let i = 1; i <= 10; i++) { await t('touchMove', { x: A.x + (B.x - A.x) * i / 10, y: A.y }); await p.waitForTimeout(16); } await p.waitForTimeout(500); await p.evaluate(() => { addEventListener('pointerup', () => { window.__C = performance.now(); performance.mark('mv-clic'); }, { capture: true, once: true }); }); await t('touchEnd');
      };
      const fait = async g => (g.js ? p.evaluate(g.js) : g.tire ? tire(g.tire) : tape(g.tape)); for (const g of suite.slice(0, -1)) { await fait(g); await p.waitForTimeout(1500); }
      const ev = [], on = e => ev.push(...e.value); c0.on('Tracing.dataCollected', on); await p.evaluate(() => { window.__mes = 1; }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
      await c0.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['blink.user_timing', 'cc', 'viz', 'gpu', 'devtools.timeline', 'toplevel', 'disabled-by-default-cc.debug'] } });
      await p.evaluate(() => addEventListener('pointerdown', () => performance.mark('mv-appui'), { capture: true, once: true })); await p.evaluate(() => addEventListener('pointerup', () => { window.__C = performance.now(); performance.mark('mv-clic'); }, { capture: true, once: true })); await fait(suite.at(-1)); await p.waitForTimeout(1900); const fin = new Promise(r => c0.once('Tracing.tracingComplete', r)); await c0.send('Tracing.end'); await fin; c0.off('Tracing.dataCollected', on);
      const mk = m => ev.filter(e => e.name === m).map(e => e.ts / 1000).sort((a, b) => a - b), clic = mk('mv-clic')[0], AT = await p.evaluate(() => window.__A.filter(a => a.deb != null).map(a => [a.deb - window.__C, Math.min(a.fin ?? 1e9, a.deb + a.d) - window.__C, a.rep || /(^|[ .])(icon-btn|qi)( |$)/.test(a.el)])), AA = AT.filter(a => !a[2]).length ? AT.filter(a => !a[2]) : AT; if (!AA.length) { R.push(null); await x.close(); continue; }
      const S = ev.filter(e => e.name === 'Display::DrawAndSwap' && e.ph !== 'E' && e.ph !== 'e').map(e => e.ts / 1000).sort((a, b) => a - b).filter((t, i, A) => !i || t - A[i - 1] > 2), princ = ev.find(e => e.name === 'mv-clic');
      // Un mouvement = des animations qui se chevauchent. Un autre qui commence une fois tout posé (bas de l'écran Année) est jugé à part.
      const A = AA.sort((a, b) => a[0] - b[0]), dec = clic, M = []; for (const [a, z] of A) { const m = M.at(-1); if (m && a + dec < m.z - 5) { m.z = Math.max(m.z, z + dec); m.dep.push(a + dec); } else M.push({ a: a + dec, z: z + dec, dep: [a + dec] }); }
      for (const m of M) {
        const I = S.filter(t => t >= m.a - 5 && t <= m.z + 20), g = I.slice(1).map((t, i) => t - I[i]), dans = e => e.ph === 'X' && e.ts / 1000 > m.a + 5 && e.ts / 1000 + e.dur / 1000 < m.z - 5;
        Object.assign(m, { trou: Math.max(0, ...g), rythme: med(g.slice()) || 0, ras: ev.filter(e => e.name === 'RasterTask' && dans(e)).length, app: Math.max(0, ...ev.filter(e => (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') && e.pid === princ.pid && e.tid === princ.tid && dans(e)).map(e => e.dur / 1000)), retard: Math.max(...m.dep) - m.dep[0] });
      }
      const An = ev.filter(e => e.name === 'Animation' && e.ts / 1000 > clic), deux = An.filter((e, i) => e.args?.data?.compositeFailed & 0b1011000 && !(e.args.data.compositeFailed & 32) && !An.some((z, j) => j > i && z.id2?.local === e.id2?.local && z.args?.data?.state === 'paused')).length; // calculées par l'appli, image par image
      // La réponse au doigt (goutte, lumière, « + ») part dès l'appui, pendant que l'écran se prépare : on juge son délai. Le mouvement de l'écran, lui, part
      // une fois tout dessiné : aucun arrêt, aucun travail. (Retour du 26/12/2026 sur l'APK de test 3 : « trop de latence ».)
      const app0 = mk('mv-appui').filter(t => t <= clic + 5).at(-1) ?? clic, rep = Math.min(...AT.map(a => a[0])) + clic - app0, tot = M;
      const pire = k => Math.max(...tot.map(m => m[k])), P = M.reduce((a, b) => (b.z - b.a > a.z - a.a ? b : a)); R.push({ rep, att: tot[0].a - clic, trou: pire('trou'), rythme: P.rythme, ras: pire('ras'), app: pire('app'), deux, retard: pire('retard'), duree: P.z - P.a, n: M.length });
      if (process.env.QUI && deux) console.log('   calculées par l\'appli : ' + An.filter(e => e.args?.data?.compositeFailed & 0b1011000 && !(e.args.data.compositeFailed & 32)).map(e => e.args.data.nodeName + ' ' + e.args.data.compositeFailed + ' ' + (e.args.data.unsupportedProperties || '')).join(', '));
      if (process.env.QUI) console.log('   ' + (await p.evaluate(() => window.__A.map(a => [a.el.slice(0, 26), Math.round(a.d), 'créé', Math.round(a.t - window.__C), 'part', Math.round(a.deb - window.__C)].join(' ')))).join(' | '));
    } catch (e) { err.push(e.message.split('\n')[0]); }
    await x.close();
  }
  const L = R.filter(Boolean); n++; if (!L.length || err.length) { faux++; console.log('✗ ' + nom.padEnd(22) + (err[0] || 'aucun mouvement').slice(0, 140)); continue; }
  const m = k => med(L.map(r => r[k])), pb = [];
  // Une image dure ici 60 à 90 ms : 120, c'est l'image suivante ; vers Réglages, la barre change aussi de largeur et son verre est refait : 220. APK de test 3 : 830 à 1 420 ms.
  if (/^(onglet|retour à Mois|Réglages → Mois|ouvrir le \+)/.test(nom) && m('rep') > (/Régl/.test(nom) ? 220 : 120)) pb.push('rien ne bouge avant ' + Math.round(m('rep')) + ' ms');
  if (m('att') < -20) pb.push('part ' + Math.round(-m('att')) + ' ms avant que l\'écran soit prêt'); if (m('retard') > 60) pb.push('part en plusieurs fois (' + Math.round(m('retard')) + ' ms d\'écart)'); if (m('trou') > 2.6 * Math.max(60, m('rythme'))) pb.push('image figée ' + Math.round(m('trou')) + ' ms'); if (m('app') > 90) pb.push('l\'appli travaille ' + Math.round(m('app')) + ' ms pendant le mouvement');
  if (m('deux')) pb.push(m('deux') + ' animation(s) pas confiée(s) à la carte graphique');
  if (pb.length) faux++;
  console.log((pb.length ? '✗ ' : '✓ ') + nom.padEnd(22) + 'réponse ' + String(Math.round(m('rep'))).padStart(4) + ' ms, écran ' + String(Math.round(m('att'))).padStart(4) + ' ms, plus long trou ' + String(Math.round(m('trou'))).padStart(3) + ' (rythme ' + Math.round(m('rythme')) + '), dessins ' + String(m('ras')).padStart(3) + ', appli ' + String(Math.round(m('app'))).padStart(3) + ', écart ' + Math.round(m('retard')) + ', durée ' + Math.round(m('duree')) + (m('n') > 1 ? ', ' + m('n') + ' temps' : '') + (pb.length ? '  → ' + pb.join(', ') : ''));
}
await nav.close(); console.log(faux ? faux + ' défaut(s) sur ' + n : n + ' gestes, 0 défaut'); process.exitCode = faux || !n ? 1 : 0;
