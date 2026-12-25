// Images du patch 14 (styles au choix) : vraie appli (tests/.dist, faux Firebase), foyer inventé du patch 13, styles.css posé par-dessus.
// npx vite build --config tests/vite.config.js && CHROME_PATH=/usr/bin/google-chrome node docs/maquettes/patch14/images.mjs [écrans] [styles] [light|dark]
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { latestNotes } from '../../../vite.config.js';
import base, { TODAY, QUI } from '../patch13/donnees.mjs';
const HERE = fileURLToPath(new URL('.', import.meta.url)), DIST = join(HERE, '../../../tests/.dist'), OUT = process.env.OUT || '/tmp/styles';
const re = i => new RegExp('^(' + (process.argv[i] || '.*') + ')$'), ECR = re(2), STY = re(3), SCH = re(4);
mkdirSync(OUT, { recursive: true });
const U = 'users/uid-test/', T0 = Date.parse('2026-01-01T08:00:00Z'), docs = Object.assign({}, base);
docs[U + 'meta/settings'] = Object.assign({}, base[U + 'meta/settings'], { foyer: { partage: 'revenus', membres: { camille: { nom: 'Camille', couleur: 'rose', pro: true, taux: null, createdAt: T0 }, alex: { nom: 'Alex', couleur: 'turquoise', pro: false, taux: null, createdAt: T0 + 1 } } } });
for (const [id, qui] of Object.entries(QUI)) docs[U + 'qui/' + id] = { membre: qui, createdAt: T0 };
docs[U + 'soldes/b'] = { montant: 1386.4, date: '2026-10-20', createdAt: Date.parse('2026-10-20T19:00:00Z') };
docs[U + 'buts/v'] = { compte: 'Vacances', montant: 1500, date: '2027-06', createdAt: T0 };
docs[U + 'budgets/courses'] = { montant: 420, createdAt: T0 }; docs[U + 'budgets/transport'] = { montant: 180, createdAt: T0 }; docs[U + 'budgets/loisirs'] = { montant: 60, createdAt: T0 };
docs[U + 'dettes/d'] = { label: 'Crédit voiture', total: 7200, mensualite: 200, start: '2025-06', jour: 10, createdAt: T0 };
docs[U + 'notes/2026-10'] = { texte: 'Pneus à changer en novembre : garder 300 €.', createdAt: T0 };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = join(DIST, p); if (!f.startsWith(DIST) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const APP = 'http://127.0.0.1:' + server.address().port + '/', browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const lcd = 'data:font/woff2;base64,' + readFileSync(process.env.LCD || '/tmp/dseg/lcd.woff2').toString('base64');
const CSS = '@font-face{font-family:LCD;src:url(' + lcd + ') format("woff2")}\n' + readFileSync(join(HERE, 'styles.css'), 'utf8'), PAGE = readFileSync(join(HERE, 'page.js'), 'utf8');
const rest = (p, t = 700) => p.waitForTimeout(t), vue = async (p, v) => { await p.click(`[data-act="view"][data-view="${v}"]:visible`); await rest(p, 900); };
const haut = (p, sel, top = 84) => p.evaluate(([s, t]) => { const r = document.querySelector(s).getBoundingClientRect(); scrollTo({ top: scrollY + r.top - t, behavior: 'instant' }); }, [sel, top]);
const PC = { width: 1360, height: 850 };
const ECRANS = {
  mois: { f: async () => {} },
  mois2: { f: async p => { await p.evaluate(() => scrollTo({ top: 700, behavior: 'instant' })); } },
  mois3: { f: async p => { await p.evaluate(() => scrollTo({ top: 1450, behavior: 'instant' })); } },
  mois4: { f: async p => { await p.evaluate(() => scrollTo({ top: 2200, behavior: 'instant' })); } },
  fixes: { f: async p => { await vue(p, 'fixes'); } },
  fixes2: { f: async p => { await vue(p, 'fixes'); await p.evaluate(() => scrollTo({ top: 760, behavior: 'instant' })); } },
  annee: { f: async p => { await vue(p, 'annee'); } },
  annee2: { f: async p => { await vue(p, 'annee'); await p.evaluate(() => scrollTo({ top: 760, behavior: 'instant' })); } },
  ajout: { f: async p => { await p.click('[data-act="add"]:visible'); await rest(p); await p.fill('#f-amount', '42,80'); await p.fill('#f-label', 'Courses'); await p.evaluate(() => document.activeElement.blur()); } },
  jour: { f: async p => { await p.click('[data-act="add"]:visible'); await rest(p); await p.evaluate(() => { const b = [...document.querySelectorAll('.sheet .input.pick')].find(e => e.getClientRects().length); b && b.click(); }); } },
  reglages: { f: async p => { await vue(p, 'reglages'); } },
  apparence: { f: async (p, s) => { await vue(p, 'reglages'); await p.click('[data-act="sub"][data-sub="apparence"]'); await rest(p); await p.evaluate(([s, pal]) => maquetteStyle(s, pal), [s.style, s.pal]); await haut(p, '#mq-style', 90); } },
  'pc-mois': { vp: PC, f: async () => {} },
  'pc-annee': { vp: PC, f: async p => { await vue(p, 'annee'); } },
  'pc-fixes': { vp: PC, f: async p => { await vue(p, 'fixes'); } },
};
const STYLES = { relief: { style: 'relief' }, bulle: { style: 'bulle', pal: 'ciel' }, 'bulle-menthe': { style: 'bulle', pal: 'menthe' }, 'bulle-lavande': { style: 'bulle', pal: 'lavande' }, 'bulle-perle': { style: 'bulle', pal: 'perle' }, calculette: { style: 'calculette' }, verre: { style: '' } };
const jobs = [];
for (const s of Object.keys(STYLES)) for (const e of Object.keys(ECRANS)) for (const c of ['light', 'dark']) if (ECR.test(e) && STY.test(s) && SCH.test(c)) jobs.push([s, e, c]);
async function un([sn, en, scheme]) {
  const s = STYLES[sn], e = ECRANS[en];
  const ctx = await browser.newContext({ viewport: e.vp || { width: 390, height: 844 }, deviceScaleFactor: +(process.env.DPR || 2), isMobile: !e.vp, hasTouch: !e.vp, colorScheme: scheme, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage();
  p.setDefaultTimeout(15000); p.on('pageerror', x => console.log(sn, en, 'ERREUR', x.message));
  await p.route(u => !u.href.startsWith(APP) && !u.href.startsWith('data:'), r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await p.clock.setFixedTime(new Date(TODAY + 'T12:00:00Z'));
  await p.addInitScript(([seed, ls]) => { window.__PFLOW_SEED__ = seed; for (const k in ls) localStorage.setItem(k, ls[k]); }, [Object.assign({ 'allowlist/test@example.invalid': { addedAt: 1 } }, docs), { 'pf-nouveautes': latestNotes().version, 'pf-tuto': 'vu', 'pf-solde-plus-tard': TODAY + '|fin', 'pf-copie-uid-test': '2027-01-01', 'pf-suivi': '0', 'pf-offre-ep': '2026-01-01|9' }]);
  await p.goto(APP); await p.waitForFunction(() => { const h = document.getElementById('hero-amount'), b = document.getElementById('s-boot'); return h && h.textContent !== '…' && b.hidden; });
  await p.addStyleTag({ content: CSS }); await p.addScriptTag({ content: PAGE });
  await p.evaluate(s => { const d = document.documentElement; if (!s.style) return; d.dataset.style = s.style; if (s.pal && s.pal !== 'ciel') d.dataset.pal = s.pal; d.classList.remove('lg'); window.dispatchEvent(new Event('resize')); }, s);
  await rest(p, 900);
  try { await e.f(p, s); } catch (x) { console.log(sn, en, scheme, x.message.split('\n')[0]); }
  await rest(p); await p.screenshot({ path: join(OUT, [en, sn, scheme].join('_') + '.png') }); await ctx.close();
}
await Promise.all([0, 1].map(async () => { while (jobs.length) await un(jobs.shift()); }));
await browser.close(); server.close();
