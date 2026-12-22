// Images du patch 12 : vraie appli (tests/.dist, faux Firebase) + maquette.css + page.js, compte fictif (donnees.mjs).
// npx vite build --config tests/vite.config.js && CHROME_PATH=/usr/bin/google-chrome node docs/maquettes/patch12/images.mjs <dossier> [filtre]
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { latestNotes } from '../../../vite.config.js';
import docs, { TODAY, CUR, BUDGETS, BUTS, NOTE, CAT_LABEL, depenses } from './donnees.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url)), DIST = join(HERE, '../../../tests/.dist'), OUT = process.argv[2], ONLY = process.argv[3] ? new RegExp(process.argv[3]) : /./;
mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = join(DIST, p); if (!f.startsWith(DIST) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_APP = 'http://127.0.0.1:' + server.address().port + '/', css = readFileSync(join(HERE, 'maquette.css'), 'utf8'), js = readFileSync(join(HERE, 'page.js'), 'utf8');
const r2 = n => Math.round(n * 100) / 100, sum = a => r2(a.reduce((x, y) => x + y, 0));

const oct = depenses(CUR), cat = (m, k) => sum(depenses(m).filter(d => d.cat === k).map(d => d.amount));
const D = {
  jours: oct, note: NOTE, avgCourses: sum(['2026-07', '2026-08', '2026-09'].map(m => cat(m, 'courses'))) / 3,
  budgets: Object.entries(BUDGETS).map(([k, b]) => ({ label: CAT_LABEL[k], spent: cat(CUR, k), max: b.mois && b.mois[CUR] || b.montant, own: !!(b.mois && b.mois[CUR]) })),
  buts: { 'Livret A': BUTS['Livret A'], Vacances: Object.assign({ mois: 8, quand: 'juin 2027' }, BUTS.Vacances) }, // de novembre à juin = 8 mois
};
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const cascade = p => p.$$eval('#legend > div', ds => Object.fromEntries(ds.map(d => [d.querySelector('.cl').firstChild.textContent, parseFloat(d.querySelector('dd').textContent.replace(/[^\d,]/g, '').replace(',', '.'))])));
const rest = p => p.waitForTimeout(900);
const scrollTo = (p, sel, top) => p.evaluate(([s, t]) => { const r = document.querySelector(s).getBoundingClientRect(); scrollTo({ top: scrollY + r.top - t, behavior: 'instant' }); }, [sel, top]);
const call = (p, f, a) => p.evaluate(([D, f, a]) => window.P12(D)[f](a), [D, f, a]);
const sheet = async (p, f) => { await p.click('[data-act="obj-open"]'); await rest(p); await call(p, f); await p.evaluate(() => document.activeElement && document.activeElement.blur()); await rest(p); };
const annee = async p => { await p.click('[data-act="view"][data-view="annee"]:visible'); await rest(p); await rest(p); };

const SHOTS = {
  '01-budgets': async p => { await call(p, 'budgets'); await scrollTo(p, '#bg-card', 84); },
  '02-regler-un-budget': async p => { await call(p, 'budgets'); await sheet(p, 'budgetPanel'); },
  '03-but-epargne': async p => { await call(p, 'but'); await scrollTo(p, '#ep-card', 84); },
  '04-regler-un-but': async p => { await call(p, 'but'); await sheet(p, 'butPanel'); },
  '05-note-du-mois': async p => { await call(p, 'note'); await scrollTo(p, '#note-card', 300); },
  '06-ecrire-la-note': async p => { await sheet(p, 'notePanel'); },
  '07-menu': async p => { await p.click('[data-act="er-menu"]'); await rest(p); await call(p, 'menu'); },
  '08-anneau-nuances': async p => { await annee(p); await p.click('[data-act="top-mode"][data-v="cat"]'); await rest(p); console.log(JSON.stringify(await call(p, 'anneau', false))); await scrollTo(p, '#y-top-mode', 144); },
  '09-anneau-couleurs': async p => { await annee(p); await p.click('[data-act="top-mode"][data-v="cat"]'); await rest(p); await call(p, 'anneau', true); await scrollTo(p, '#y-top-mode', 144); },
  '10-courbe-du-compte': async p => { await annee(p); console.log((await call(p, 'courbe')).join(' | ')); await scrollTo(p, '.chart-card', 84); },
  '11-face-a-l-an-dernier': async p => {
    D.cascade = await cascade(p);
    await p.evaluate(() => { location.hash = '#mois'; });
    for (let i = 0; i < 12; i++) { await p.click('[data-act="prev-month"]'); await p.waitForTimeout(450); }
    console.log(await p.textContent('.mtitle')); D.cascadeAvant = await cascade(p);
    for (let i = 0; i < 12; i++) { await p.click('[data-act="next-month"]'); await p.waitForTimeout(450); }
    await rest(p); console.log(JSON.stringify([D.cascade, D.cascadeAvant]));
    await call(p, 'anDernier'); await scrollTo(p, '.casc-card', 84);
  },
  '12-calendrier-des-depenses': async p => { await p.click('[data-act="month-cal"]'); await rest(p); await p.click('.pop-mcal [data-d="17"]'); await rest(p); console.log('total du calendrier', await call(p, 'calendrier')); },
  '13-repere': async p => { D.repere = 0; const ms = []; for (let i = 0; i < 3; i++) { await p.click('[data-act="prev-month"]'); await rest(p); ms.push((await cascade(p))['Revenus nets']); } for (let i = 0; i < 3; i++) { await p.click('[data-act="next-month"]'); await p.waitForTimeout(500); } await rest(p); D.repere = 620 * 3 / ms.reduce((a, b) => a + b, 0) * 100; console.log('nets', ms, D.repere); await call(p, 'repere'); await scrollTo(p, '#rp-card', 84); },
};
for (const [name, fn] of Object.entries(SHOTS)) {
  if (!ONLY.test(name)) continue;
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: scheme, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => console.log(name, scheme, 'ERREUR', e.message));
    await p.route(u => !u.href.startsWith(URL_APP), r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await p.clock.setFixedTime(new Date(TODAY + 'T12:00:00+02:00'));
    const ls = { 'pf-nouveautes': latestNotes().version, 'pf-tuto': 'vu', 'pf-solde-plus-tard': TODAY + '|fin', 'pf-copie-uid-test': '2027-01-01' };
    await p.addInitScript(([s, ls]) => { window.__PFLOW_SEED__ = s; for (const k in ls) localStorage.setItem(k, ls[k]); }, [Object.assign({ 'allowlist/test@example.invalid': { addedAt: 1 } }, docs), ls]);
    await p.goto(URL_APP);
    await p.waitForFunction(() => { const h = document.getElementById('hero-amount'), b = document.getElementById('s-boot'); return h && h.textContent !== '…' && (!b || b.hidden); });
    await p.addStyleTag({ content: css }); await p.addScriptTag({ content: js }); await rest(p);
    try { await fn(p); } catch (e) { console.log(name, scheme, e.message.split('\n')[0]); }
    await rest(p);
    await p.screenshot({ path: join(OUT, name + '.' + scheme + '.png') });
    await ctx.close();
  }
}
await browser.close(); server.close();
