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
// Un seul mois, le même foyer inventé, de jour en jour : `jour` = « aujourd'hui », `plus` = ce qui a été noté entre-temps, `el` = seulement cette carte, détourée (posée sur le fond du site, qui est celui de l'appli).
const COURSES = { [U + 'entries/site1']: { type: 'depense', label: 'Courses', amount: 42.8, urssaf: false, date: '2026-10-22', month: '2026-10', createdAt: Date.parse('2026-10-22T17:00:00Z') } };
const NU = '.glow,.top,.tabbar,.tabs,nav,.toast,.scrim{display:none!important}html,body{background:transparent!important}';
const SHOTS = {
  mois: { jour: '2026-10-20', sans: ['#hero-amount'], ls: { 'pf-reperes': '0' }, f: async p => { await haut(p, 'body', 0); } },
  fixes: { jour: '2026-10-20', el: '#fix-list', f: async p => { await vue(p, 'fixes'); } },
  noter: { jour: '2026-10-22', y0: 78, sans: ['#f-amount', '#f-label', '#f-cat-txt'], f: async p => { await p.click('[data-act="add"]:visible'); await rest(p); await p.fill('#f-amount', '42,80'); await p.fill('#f-label', 'Courses'); await p.evaluate(() => document.activeElement.blur()); await rest(p, 500); } },
  parts: { jour: '2026-10-31', plus: COURSES, el: '#pc-card', sans: ['#pc-card .bar', '#pc-card .bar i'], barres: '#pc-card .bar i{visibility:hidden!important}', f: async p => { await p.click('#pc-card .row'); await rest(p); } },
  pc: { jour: '2026-10-20', ls: { 'pf-reperes': '0' }, vp: PC, f: async p => { await haut(p, 'body', 0); } },
};
for (const [name, s] of Object.entries(SHOTS)) {
  if (!ONLY.test(name)) continue;
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: s.vp || { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: !s.vp, hasTouch: !s.vp, colorScheme: scheme, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage();
    p.setDefaultTimeout(8000); p.on('pageerror', e => console.log(name, 'ERREUR', e.message));
    await p.route(u => !u.href.startsWith(URL_APP), r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await p.clock.setFixedTime(new Date((s.jour || TODAY) + 'T12:00:00Z'));
    const ls = Object.assign({ 'pf-nouveautes': latestNotes().version, 'pf-tuto': 'vu', 'pf-solde-plus-tard': (s.jour || TODAY) + '|fin', 'pf-copie-uid-test': '2027-01-01', 'pf-suivi': '0', 'pf-offre-ep': '2026-01-01|9' }, s.ls);
    await p.addInitScript(([s, ls]) => { window.__PFLOW_SEED__ = s; for (const k in ls) localStorage.setItem(k, ls[k]); }, [Object.assign({ 'allowlist/test@example.invalid': { addedAt: 1 } }, docs, s.plus), ls]);
    await p.goto(URL_APP); await p.waitForFunction(() => { const h = document.getElementById('hero-amount'), b = document.getElementById('s-boot'); return h && h.textContent !== '…' && b.hidden; }); await rest(p);
    try { await s.f(p); } catch (e) { console.log(name, scheme, e.message.split('\n')[0]); }
    await rest(p); const path = join(OUT, name + '-' + scheme + '.png');
    // Montants et barres animés sur le site : retirés de l'image (`sans`), redessinés par-dessus en HTML à la même place (mesures en % de l'image).
    if (s.sans) { if (scheme === 'light') console.log(name, JSON.stringify(await p.evaluate(([sel, el, y0]) => { const o = el ? document.querySelector(el).getBoundingClientRect() : { left: 0, top: y0 || 0, width: innerWidth, height: innerHeight }; return sel.map(q => [...document.querySelectorAll(q)].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return { q, x: +(r.left - o.left).toFixed(2), y: +(r.top - o.top).toFixed(2), l: +r.width.toFixed(2), h: +r.height.toFixed(2), W: +o.width.toFixed(2), H: +o.height.toFixed(2), f: c.fontSize, g: c.fontWeight, e: c.letterSpacing, p: c.paddingLeft, c: c.color, b: c.backgroundColor, t: (e.value || e.textContent || '').slice(0, 24) }; })).flat(); }, [s.sans, s.el, s.y0]), null, 0)); await p.addStyleTag({ content: s.sans.join(',') + '{color:transparent!important;-webkit-text-fill-color:transparent!important}' + (s.barres || '') }); await rest(p, 300); }
    if (s.el) { await p.addStyleTag({ content: NU }); await rest(p, 300); await p.locator(s.el).screenshot({ path, omitBackground: true }); console.log(name, scheme, (await p.locator(s.el).innerText()).replace(/\s+/g, ' ').slice(0, 600)); }
    else await p.screenshot({ path });
    await ctx.close();
  }
}
await browser.close(); server.close();
