// Images du patch 13 (foyer) : vraie appli (tests/.dist, faux Firebase) + maquette.css + page.js, foyer fictif (donnees.mjs).
// npx vite build --config tests/vite.config.js && CHROME_PATH=/usr/bin/google-chrome node docs/maquettes/patch13/images.mjs <dossier> [filtre]
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { latestNotes } from '../../../vite.config.js';
import docs, { TODAY, CUR, TAUX, PERSONNES, lignes, parts, partsAnnee, docsDe } from './donnees.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url)), DIST = join(HERE, '../../../tests/.dist'), OUT = process.argv[2], ONLY = process.argv[3] ? new RegExp(process.argv[3]) : /./;
mkdirSync(join(OUT, 'brut'), { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = join(DIST, p); if (!f.startsWith(DIST) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_APP = 'http://127.0.0.1:' + server.address().port + '/', css = readFileSync(join(HERE, 'maquette.css'), 'utf8'), js = readFileSync(join(HERE, 'page.js'), 'utf8');
const D = { personnes: PERSONNES, taux: TAUX, lignes: lignes(CUR), parts: { egal: parts(CUR, 'egal'), revenus: parts(CUR, 'revenus') }, annee: partsAnnee('egal') };

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const rest = (p, t = 900) => p.waitForTimeout(t);
const scrollTo = (p, sel, top) => p.evaluate(([s, t]) => { const r = document.querySelector(s).getBoundingClientRect(); scrollTo({ top: scrollY + r.top - t, behavior: 'instant' }); }, [sel, top]);
const call = (p, f, a) => p.evaluate(([D, f, a]) => window.P13(D)[f](a), [D, f, a]);
const vue = async (p, v) => { await p.click(`[data-act="view"][data-view="${v}"]:visible`); await rest(p, 1200); };
const sous = async (p, mode) => { await vue(p, 'reglages'); await p.click('[data-act="sub"][data-sub="pro"]'); await rest(p); await call(p, 'sousPage', mode); };
const ajout = async (p, type, montant, libelle, on) => {
  await p.click('[data-act="add"]:visible'); await rest(p); await p.click(`#type-seg [data-type="${type}"]`); await rest(p, 500);
  await p.fill('#f-amount', montant); await p.fill('#f-label', libelle); await p.evaluate(() => document.activeElement.blur()); await rest(p, 500); await call(p, 'qui', on);
};
const tuto = async p => { await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'tuto-start'; document.querySelector('#v-mois').append(b); b.click(); b.remove(); }); await rest(p, 1300); };
const reste = (p, sel) => p.$$eval(sel, ds => ds.map(d => d.textContent.replace(/\s+/g, ' ').trim()));

const PC = { width: 1280, height: 800 };
const SHOTS = {
  '01-reglages': { t: 'Réglages : la ligne « Foyer »', f: async p => { await vue(p, 'reglages'); await call(p, 'reglages'); } },
  '02-foyer-premiere-fois': { t: 'Foyer : la première fois', f: p => sous(p, 'vide') },
  '03-foyer-parts-egales': { t: 'Foyer : parts égales', f: p => sous(p, 'egal') },
  '04-foyer-selon-les-revenus': { t: 'Foyer : selon les revenus', f: p => sous(p, 'revenus') },
  '05-une-personne': { t: 'Régler une personne', f: async p => { await sous(p, 'egal'); await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'obj-open'; b.dataset.m = '2026-10'; document.querySelector('.set-sub:not([hidden])').append(b); b.click(); b.remove(); }); await rest(p); await call(p, 'personne'); await p.evaluate(() => document.activeElement && document.activeElement.blur()); } },
  '06-qui-depense': { t: '« Qui ? » sur une dépense', f: p => ajout(p, 'depense', '86,40', 'Courses', 0) },
  '07-qui-revenu': { t: '« Qui ? » sur un revenu', f: p => ajout(p, 'revenu', '640', 'Facture', 1) },
  '08-mois-A-carte': { t: 'Mois, proposition A : une carte', f: async p => { console.log('cascade', (await reste(p, '#legend > div')).join(' | ')); await call(p, 'carteMois', 'camille'); await scrollTo(p, '#pc-card', 84); } },
  '09-mois-B-boutons': { t: 'Mois, proposition B : des boutons', docs: docsDe('alex'), ls: { 'pf-reperes': '0' }, f: async p => { console.log('Alex seul', (await reste(p, '#legend > div')).join(' | ')); await call(p, 'haut', 2); } },
  '10-operations': { t: 'Mois : qui, sur chaque opération', f: async p => { console.log('sans personne :', await call(p, 'pastilles')); await scrollTo(p, '#lists', 72); } },
  '11-fixes': { t: 'Fixes : qui, sur chaque fixe', f: async p => { await vue(p, 'fixes'); console.log('sans personne :', await call(p, 'pastilles')); await scrollTo(p, '#fix-list', 72); } },
  '12-annee': { t: 'Année : la même carte', f: async p => { await vue(p, 'annee'); console.log('année', (await reste(p, '#kpis')).join(' | ')); await call(p, 'carteAnnee'); await scrollTo(p, '#pc-annee', 300); } },
  '13-pc': { t: 'Sur PC', vp: PC, f: async p => { await call(p, 'carteMois', 'alex'); await call(p, 'pastilles'); await scrollTo(p, '#pc-card', 100); } },
  '14-tutoriel-foyer': { t: 'Tutoriel : découvrir le foyer', f: async p => { await tuto(p); await call(p, 'tuto', { sel: '.tabbar [data-view="reglages"]', t: 'Vous êtes plusieurs\u00a0? Dans Réglages → Foyer, ajoute chaque personne et vois la part de chacun.', i: 12, n: 12 }); } },
  '15-tutoriel-part-de-chacun': { t: 'Tutoriel : comprendre sa part', f: async p => { await call(p, 'carteMois', null); await tuto(p); await scrollTo(p, '#pc-card', 200); await rest(p); await call(p, 'tuto', { sel: '#pc-card', t: 'La part de chacun : ce qu\'il paie et ce qu\'il lui reste. Touche un prénom pour le détail.', i: 7, n: 12 }); } },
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
    await p.goto(URL_APP);
    await p.waitForFunction(() => { const h = document.getElementById('hero-amount'), b = document.getElementById('s-boot'); return h && h.textContent !== '…' && (!b || b.hidden); });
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
