// Images du patch 15 (confiance) : vraie appli (tests/.dist, faux Firebase) + maquette.css + page.js, compte fictif (donnees.mjs du patch 13).
// npx vite build --config tests/vite.config.js && CHROME_PATH=/usr/bin/google-chrome node docs/maquettes/patch15/images.mjs <dossier> [filtre]
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { latestNotes } from '../../../vite.config.js';
import docs, { TODAY } from '../patch13/donnees.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url)), DIST = join(HERE, '../../../tests/.dist'), OUT = process.argv[2], ONLY = process.argv[3] ? new RegExp(process.argv[3]) : /./;
mkdirSync(join(OUT, 'brut'), { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = join(DIST, p); if (!f.startsWith(DIST) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_APP = 'http://127.0.0.1:' + server.address().port + '/', css = readFileSync(join(HERE, 'maquette.css'), 'utf8'), js = readFileSync(join(HERE, 'page.js'), 'utf8');

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const rest = (p, t = 900) => p.waitForTimeout(t);
const scrollTo = (p, sel, top) => p.evaluate(([s, t]) => { const r = document.querySelector(s).getBoundingClientRect(); scrollTo({ top: scrollY + r.top - t, behavior: 'instant' }); }, [sel, top]);
const call = (p, f, a) => p.evaluate(([f, a]) => window.P15()[f](a), [f, a]);
const vue = async (p, v) => { await p.click(`[data-act="view"][data-view="${v}"]:visible`); await rest(p, 1200); };
const sub = async (p, s) => { await vue(p, 'reglages'); await p.click(`[data-act="sub"][data-sub="${s}"]`); await rest(p); };
const bas = p => p.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
const fenetre = async p => { await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'obj-open'; b.dataset.m = '2026-10'; document.querySelector('.set-sub:not([hidden])').append(b); b.click(); b.remove(); }); await rest(p); };
const suppr = async (p, o) => { await sub(p, 'compte'); await call(p, 'compte'); await bas(p); await fenetre(p); await call(p, 'supprimer', o); await p.evaluate(() => document.activeElement && document.activeElement.blur()); };
const tuto = async p => { await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'tuto-start'; document.querySelector('#v-mois').append(b); b.click(); b.remove(); }); await rest(p, 1300); };

const PC = { width: 1280, height: 800 };
const SHOTS = {
  '01-reglages': { t: 'Réglages : « Un problème ? »', f: async p => { await vue(p, 'reglages'); await call(p, 'reglages'); await bas(p); } },
  '02-un-probleme': { t: 'Écrire un problème', f: async p => { await sub(p, 'idees'); await call(p, 'aide'); } },
  '03-mon-compte': { t: 'Mon compte : « Supprimer mon compte »', f: async p => { await sub(p, 'compte'); await call(p, 'compte'); await bas(p); } },
  '04-supprimer-google': { t: 'Supprimer : compte Google', f: p => suppr(p, {}) },
  '05-supprimer-mot-de-passe': { t: 'Supprimer : mot de passe, invité d\'un foyer', f: p => suppr(p, { invite: true }) },
  '06-connexion': { t: 'Connexion, après la suppression', seul: true, f: async p => { await call(p, 'login', true); } },
  '07-a-propos': { t: 'À propos : les textes', f: async p => { await sub(p, 'apropos'); await call(p, 'apropos'); } },
  '08-confidentialite': { t: 'Confidentialité', f: async p => { await sub(p, 'apropos'); await call(p, 'confidentialite'); } },
  '09-urssaf-estimation': { t: 'Mois : la phrase sur l\'URSSAF', f: async p => { await p.click('#urssaf-line'); await rest(p); await call(p, 'urssaf'); await scrollTo(p, '#urssaf-block', 200); } },
  '10-tutoriel': { t: 'Tutoriel : la nouvelle étape', f: async p => { await tuto(p); await call(p, 'tuto', { sel: '.tabbar [data-view="reglages"]', t: 'Un souci\u00a0? Écris-nous dans Réglages → «\u00a0Un problème\u00a0?\u00a0». Ton compte se supprime dans Mon compte.', i: 14, n: 14 }); } },
  '11-administration': { t: 'Ton écran : les problèmes reçus', f: async p => { await sub(p, 'idees'); await call(p, 'admin'); } },
  '12-page-web': { t: 'Page web pour supprimer son compte', f: async p => { await p.setContent(readFileSync(join(HERE, 'supprimer-compte.html'), 'utf8').replace('./icon-192.png?v=6', URL_APP + 'icon-192.png')); } },
};
const files = {};
for (const [name, s] of Object.entries(SHOTS)) {
  if (!ONLY.test(name)) continue;
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: s.vp || { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: !s.vp, hasTouch: !s.vp, colorScheme: scheme, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => console.log(name, scheme, 'ERREUR', e.message));
    await p.route(u => !u.href.startsWith(URL_APP), r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await p.clock.setFixedTime(new Date(TODAY + 'T12:00:00+02:00'));
    const ls = Object.assign({ 'pf-nouveautes': latestNotes().version, 'pf-tuto': 'vu', 'pf-solde-plus-tard': TODAY + '|fin', 'pf-copie-uid-test': '2027-01-01' }, s.ls);
    await p.addInitScript(([s, ls]) => { window.__PFLOW_SEED__ = s; for (const k in ls) localStorage.setItem(k, ls[k]); }, [Object.assign({ 'allowlist/test@example.invalid': { addedAt: 1 } }, s.docs || docs), ls]);
    if (s.seul) await p.addInitScript(() => { window.__PFLOW_NO_USER__ = true; });
    await p.goto(URL_APP);
    if (s.seul) await p.waitForSelector('#s-login:not([hidden])'); else await p.waitForFunction(() => { const h = document.getElementById('hero-amount'), b = document.getElementById('s-boot'); return h && h.textContent !== '…' && (!b || b.hidden); });
    await p.addStyleTag({ content: css }); await p.addScriptTag({ content: js }); await rest(p);
    try { await s.f(p); } catch (e) { console.log(name, scheme, e.message.split('\n')[0]); }
    await rest(p);
    const f = join(OUT, 'brut', name + '.' + scheme + '.png'); await p.screenshot({ path: f }); (files[name] || (files[name] = [])).push(f);
    await ctx.close();
  }
}
// Une image par écran : clair et sombre côte à côte (l'un sous l'autre pour le PC), avec son numéro.
const p = await browser.newPage({ deviceScaleFactor: 2 });
for (const [name, fs] of Object.entries(files)) {
  const s = SHOTS[name], w = s.vp ? s.vp.width : 390, uri = f => 'data:image/png;base64,' + readFileSync(f).toString('base64');
  await p.setViewportSize({ width: s.vp ? w + 64 : 2 * w + 88, height: 400 });
  await p.setContent(`<style>body{margin:0;background:#C9D1DC;font:700 26px Figtree,system-ui,sans-serif;color:#0F1722}h1{font-size:28px;margin:0;padding:26px 32px 20px;letter-spacing:-.01em}div{display:flex;gap:24px;padding:0 32px 32px;flex-direction:${s.vp ? 'column' : 'row'}}img{width:${w}px;display:block;border-radius:${s.vp ? 14 : 28}px}</style><h1>${+name.slice(0, 2)}. ${s.t}</h1><div>${fs.map(f => `<img src="${uri(f)}">`).join('')}</div>`);
  await p.waitForFunction(() => [...document.images].every(i => i.complete)); await p.screenshot({ path: join(OUT, name + '.png'), fullPage: true });
}
await browser.close(); server.close();
