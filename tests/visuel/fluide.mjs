// Images réellement affichées pendant un changement d'onglet (compositeur), processeur principal ralenti ×6
import { chromium } from 'playwright';
const mode = process.argv[2] || 'apres', b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: 'dark' }), p = await ctx.newPage(); p.on('pageerror', e => console.log('ERREUR', e.message));
await p.addInitScript(() => { window.__m = []; addEventListener('message', e => window.__m.push(e.data)); }); await p.goto('file://' + (process.env.APPLI || '/tmp/demo/appli.html') + ''); await p.waitForFunction(() => window.__m.some(x => x.pret));
await p.evaluate(m => window.__MV__(m === 'avant' ? { barre: 0, ouvre: 0, glisse: 0, chiffres: 0, doigt: 0, listes: 0, haut: 0, look: '' } : { look: '2' }), mode); await p.waitForTimeout(3500);
const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +(process.env.RATE || 6) });
const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.waitForTimeout(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const res = {};
const mesure = async (nom, act) => {
  const ev = []; const h = d => ev.push(...d.value); cdp.on('Tracing.dataCollected', h);
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['cc', 'benchmark', 'viz', 'devtools.timeline', 'toplevel'] } });
  await act(); await p.waitForTimeout(750); const fini = new Promise(r => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await fini; cdp.off('Tracing.dataCollected', h);
  const R = ev.filter(e => e.name === 'PipelineReporter' && e.args && (e.args.chrome_frame_reporter || e.args.data)); if (process.env.VOIR) { console.log(R.length, JSON.stringify(R[3])); process.env.VOIR = ''; }
  const sw = ev.filter(e => e.name === 'Display::DrawAndSwap' && e.ph !== 'E' && e.ph !== 'e').map(e => e.ts / 1000).sort((a, b) => a - b).filter((t, i, A) => !i || t - A[i - 1] > 3), tch = ev.filter(e => e.name === 'EventDispatch' && /touchstart|pointerdown/.test(e.args?.data?.type || '')).map(e => e.ts / 1000)[0] || sw[0];
  const S = sw.filter(t => t >= tch && t < tch + 720); let g = []; for (let i = 1; i < S.length; i++) g.push(S[i] - S[i - 1]);
  const st = {}; R.forEach(e => { const k = e.args.chrome_frame_reporter?.state; st[k] = (st[k] || 0) + 1; });
  (res[nom] ??= []).push([S.length, Math.round(Math.max(0, ...g)), g.filter(x => x > 34).length]);
};
const X = { mois: 54, fixes: 127, annee: 263, regl: 335 };
for (let i = 0; i < 3; i++) { await mesure('Mois→Fixes', () => tap(X.fixes, 800)); await p.waitForTimeout(500); await mesure('Fixes→Année', () => tap(X.annee, 800)); await p.waitForTimeout(700); await mesure('Année→Mois', () => tap(X.mois, 800)); await p.waitForTimeout(500); await mesure('Mois→Réglages', () => tap(X.regl, 800)); await p.waitForTimeout(500); await mesure('Réglages→Mois', () => tap(86, 800)); await p.waitForTimeout(500); }
const MAX = 60; let ko = 0; for (const [k, v] of Object.entries(res)) { const m = v.map(x => x[1]).sort((a, b) => a - b), med = m[m.length >> 1]; if (med > MAX) ko++; console.log((med > MAX ? '✗ ' : '✓ ') + k.padEnd(18) + 'plus long arrêt ' + med + ' ms (essais : ' + m.join(', ') + '), ' + Math.round(v.reduce((a, x) => a + x[0], 0) / v.length) + ' images sur 43'); }
console.log(ko + ' geste(s) au-dessus de ' + MAX + ' ms, processeur ralenti ×6'); process.exitCode = ko || !Object.keys(res).length ? 1 : 0;
await b.close();
