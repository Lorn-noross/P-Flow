// Ouvre la vraie appli (tests/.dist, faux Firebase) sur le mois d'exemple du site. Partagé par captures.mjs et images.mjs.
import { createServer } from 'node:http'; import { readFileSync, existsSync, statSync } from 'node:fs'; import { join, extname } from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright'; import { latestNotes } from '../../../vite.config.js'; import { docs, U } from './mois.mjs';
const DIST = join(fileURLToPath(new URL('.', import.meta.url)), '../../../tests/.dist'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
export async function appli() {
  const server = createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = join(DIST, p); if (!f.startsWith(DIST) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const URL_APP = 'http://127.0.0.1:' + server.address().port + '/', browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  return {
    async ouvre({ jour = '2026-10-20', plus = {}, moins = [], ls = {}, sombre = false, pc = false, dsf = 2, accent, style, h = 844 } = {}) {
      const ctx = await browser.newContext({ viewport: pc ? { width: 1360, height: 850 } : { width: 390, height: h }, deviceScaleFactor: dsf, isMobile: !pc, hasTouch: !pc, colorScheme: sombre ? 'dark' : 'light', locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage();
      p.setDefaultTimeout(8000); p.on('pageerror', e => console.log('ERREUR', e.message));
      await p.route(u => !u.href.startsWith(URL_APP), r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
      await p.clock.setFixedTime(new Date(jour + 'T12:00:00Z'));
      const base = structuredClone(docs); for (const k of moins) delete base[U + k]; if (accent) base[U + 'meta/settings'].accent = accent;
      const local = Object.assign({ 'pf-nouveautes': latestNotes().version, 'pf-tuto': 'vu', 'pf-solde-plus-tard': jour + '|fin', 'pf-copie-uid-test': '2027-01-01', 'pf-suivi': '0', 'pf-offre-ep': '2026-01-01|9', 'pf-reperes': '0' }, accent && { 'pf-accent': accent }, style && { 'pf-style': style }, ls);
      await p.addInitScript(([s, l]) => { window.__PFLOW_SEED__ = s; for (const k in l) localStorage.setItem(k, l[k]); }, [Object.assign({ 'allowlist/test@example.invalid': { addedAt: 1 } }, base, plus), local]);
      await p.goto(URL_APP); await p.waitForFunction(() => { const h = document.getElementById('hero-amount'), b = document.getElementById('s-boot'); return h && h.textContent !== '…' && b.hidden; }); await p.waitForTimeout(1200);
      p.vue = async v => { await p.click(`[data-act="view"][data-view="${v}"]:visible`); await p.waitForTimeout(1300); };
      return p;
    },
    async ferme() { await browser.close(); server.close(); },
  };
}
