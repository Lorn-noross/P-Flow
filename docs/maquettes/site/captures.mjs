// Captures de l'appli pour le site pofly.fr : vraie appli (tests/.dist, faux Firebase), foyer inventé du patch 13, solde récent.
// npx vite build --config tests/vite.config.js && CHROME_PATH=/usr/bin/google-chrome node docs/maquettes/site/captures.mjs [filtre]
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { latestNotes } from '../../../vite.config.js';
import base, { TODAY, QUI } from '../patch13/donnees.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url)), DIST = join(HERE, '../../../tests/.dist'), OUT = '/tmp/site-brut', ONLY = new RegExp(process.argv[2] || '.');
mkdirSync(OUT, { recursive: true });
const U = 'users/uid-test/', T0 = Date.parse('2026-01-01T08:00:00Z'), docs = Object.assign({}, base);
docs[U + 'meta/settings'] = Object.assign({}, base[U + 'meta/settings'], { foyer: { partage: 'revenus', membres: { camille: { nom: 'Camille', couleur: 'rose', pro: true, taux: null, createdAt: T0 }, alex: { nom: 'Alex', couleur: 'turquoise', pro: false, taux: null, createdAt: T0 + 1 } } } });
for (const [id, qui] of Object.entries(QUI)) docs[U + 'qui/' + id] = { membre: qui, createdAt: T0 };
docs[U + 'soldes/b'] = { montant: 1386.4, date: '2026-10-20', createdAt: Date.parse('2026-10-20T19:00:00Z') };
docs[U + 'buts/v'] = { compte: 'Vacances', montant: 1500, date: '2027-06', createdAt: T0 };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = join(DIST, p); if (!f.startsWith(DIST) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_APP = 'http://127.0.0.1:' + server.address().port + '/', browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const rest = (p, t = 900) => p.waitForTimeout(t), vue = async (p, v) => { await p.click(`[data-act="view"][data-view="${v}"]:visible`); await rest(p, 1200); };
const haut = (p, sel, top) => p.evaluate(([s, t]) => { const r = document.querySelector(s).getBoundingClientRect(); scrollTo({ top: scrollY + r.top - t, behavior: 'instant' }); }, [sel, top]);
const PC = { width: 1360, height: 850 };
const SHOTS = {
  noter: { f: async p => { await p.click('[data-act="add"]:visible'); await rest(p); await p.fill('#f-amount', '42,80'); await p.fill('#f-label', 'Courses'); await p.evaluate(() => document.activeElement.blur()); await rest(p, 500); } },
  mois: { f: async p => { await haut(p, 'body', 0); } },
  annee: { ls: { 'pf-graphes': '{"top":"anneau","annee":"courbe"}' }, f: async p => { await vue(p, 'annee'); } },
  anneau: { ls: { 'pf-graphes': '{"top":"anneau","annee":"courbe"}' }, f: async p => { await vue(p, 'annee'); await haut(p, '#y-top', 200); } },
  foyer: { f: async p => { await p.click('#pc-card .row'); await rest(p); await haut(p, '#pc-card', 84); } },
  pc: { vp: PC, f: async p => { await haut(p, 'body', 0); } },
};
for (const [name, s] of Object.entries(SHOTS)) {
  if (!ONLY.test(name)) continue;
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: s.vp || { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: !s.vp, hasTouch: !s.vp, colorScheme: scheme, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage();
    p.setDefaultTimeout(8000); p.on('pageerror', e => console.log(name, 'ERREUR', e.message));
    await p.route(u => !u.href.startsWith(URL_APP), r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await p.clock.setFixedTime(new Date(TODAY + 'T12:00:00+02:00'));
    const ls = Object.assign({ 'pf-nouveautes': latestNotes().version, 'pf-tuto': 'vu', 'pf-solde-plus-tard': TODAY + '|fin', 'pf-copie-uid-test': '2027-01-01', 'pf-suivi': '0', 'pf-offre-ep': '2026-01-01|9' }, s.ls);
    await p.addInitScript(([s, ls]) => { window.__PFLOW_SEED__ = s; for (const k in ls) localStorage.setItem(k, ls[k]); }, [Object.assign({ 'allowlist/test@example.invalid': { addedAt: 1 } }, docs), ls]);
    await p.goto(URL_APP); await p.waitForFunction(() => { const h = document.getElementById('hero-amount'), b = document.getElementById('s-boot'); return h && h.textContent !== '…' && b.hidden; }); await rest(p);
    try { await s.f(p); } catch (e) { console.log(name, scheme, e.message.split('\n')[0]); }
    await rest(p); await p.screenshot({ path: join(OUT, name + '-' + scheme + '.png') }); await ctx.close();
  }
}
await browser.close(); server.close();
