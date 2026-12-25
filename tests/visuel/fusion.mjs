// Chaque style choisi dans les Réglages : avec le nouveau look et les nouveaux mouvements, il doit être identique, au pixel près, à ce qu'il était sans eux.
import { chromium } from 'playwright'; import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'; rmSync('/tmp/fus', { recursive: true, force: true }); mkdirSync('/tmp/fus', { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const off = { barre: 0, ouvre: 0, glisse: 0, chiffres: 0, doigt: 0, listes: 0, haut: 0, look: '' };
const un = async ([st, th, mode]) => {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: th === 'clair' ? 'light' : 'dark' }), p = await c.newPage(); p.on('pageerror', e => console.log('ERREUR', st, e.message));
  await p.addInitScript(t => { window.name = t; window.__m = []; addEventListener('message', e => window.__m.push(e.data)); }, th); await p.goto('file://' + (process.env.APPLI || '/tmp/demo/appli.html')); await p.waitForFunction(() => window.__m.some(x => x.pret));
  await p.evaluate(o => window.__MV__(o), mode === 'sans' ? off : { look: '2' }); await p.waitForTimeout(300);
  const v = async x => { await p.evaluate(x => document.querySelector('.tabbar [data-view="' + x + '"]').click(), x); await p.waitForTimeout(1300); }, s = n => p.screenshot({ path: `/tmp/fus/${st}_${th}_${n}_${mode}.png` });
  await v('reglages'); await p.evaluate(() => document.querySelector('[data-act=sub][data-sub=apparence]').click()); await p.waitForTimeout(800); await p.evaluate(x => document.querySelector('[data-act="style"][data-t="' + x + '"]').click(), st); await p.waitForTimeout(1200);
  if (mode === 'avec') { const a = await p.evaluate(() => [document.documentElement.getAttribute('data-look'), document.documentElement.getAttribute('data-style'), document.documentElement.className]); if (a[0]) console.log('✗ nouveau look actif dans', st); }
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.waitForTimeout(300); await s('apparence'); await p.evaluate(() => document.querySelector('[data-act="sub-back"]').click()); await p.waitForTimeout(900); await s('reglages');
  await v('mois'); await s('mois'); await v('fixes'); await s('fixes'); await v('annee'); await s('annee'); await v('mois'); await p.evaluate(() => document.querySelector('.fab').click()); await p.waitForTimeout(1500); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(200); await s('ajout'); await c.close(); };
const J = []; for (const st of ['relief', 'bulle', 'calculette']) for (const th of ['sombre', 'clair']) for (const m of ['sans', 'avec']) J.push([st, th, m]);
await Promise.all([0, 1].map(async () => { while (J.length) await un(J.shift()); }));
// Comparaison : carrés de 3 px, un écart d'un demi-pixel dans le texte ne compte pas.
const c0 = await b.newContext(), p0 = await c0.newPage(); let ko = 0, n = 0;
for (const f of readdirSync('/tmp/fus').filter(x => x.endsWith('_sans.png'))) {
  const [a, z] = [f, f.replace('_sans', '_avec')].map(x => readFileSync('/tmp/fus/' + x).toString('base64'));
  const k = await p0.evaluate(async L => { const I = await Promise.all(L.map(async i => { const m = new Image(); m.src = 'data:image/png;base64,' + i; await m.decode(); const c = document.createElement('canvas'); c.width = m.width / 3; c.height = m.height / 3; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height).data; })); let n = 0; for (let i = 0; i < I[0].length; i += 4) if (Math.max(Math.abs(I[0][i] - I[1][i]), Math.abs(I[0][i + 1] - I[1][i + 1]), Math.abs(I[0][i + 2] - I[1][i + 2])) > 18) n++; return n; }, [a, z]);
  n++; if (k > 12) { ko++; console.log('✗ mélange de styles :', f.replace('_sans.png', ''), k); }
}
console.log(n + ' écrans comparés dans les autres styles, ' + ko + ' différents'); await b.close(); process.exitCode = ko || !n ? 1 : 0;
