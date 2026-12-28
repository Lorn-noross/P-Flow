// Captures de l'appli pour le site pofly.fr. La vraie appli, sur le mois d'exemple (mois.mjs).
// npx vite build --config tests/vite.config.js && CHROME_PATH=/usr/bin/google-chrome node docs/maquettes/site/captures.mjs [filtre]
// puis python3 docs/maquettes/site/images.py : /tmp/site-brut/*.png -> site/img/*.webp
import { mkdirSync } from 'node:fs'; import { appli } from './appli.mjs'; import { COURSES } from './mois.mjs';
const OUT = '/tmp/site-brut/', ONLY = new RegExp(process.argv[2] || '.'); mkdirSync(OUT, { recursive: true });
export const COULEURS = ['bleu', 'violet', 'rose', 'rouge', 'orange', 'ambre', 'vert', 'turquoise', 'graphite'];
const rest = (p, t = 900) => p.waitForTimeout(t);
// Une carte seule, détourée : fond transparent, carte pleine (le verre laisserait voir la couleur du site).
const NU = '.glow,.top,.tabbar,.tabs,nav,.toast,.scrim,.side{display:none!important}html,body{background:transparent!important}', PLEIN = { clair: '.mv-dos{display:none!important}.card.card{background:#fff!important;box-shadow:none!important;border-color:transparent!important}', sombre: '.mv-dos{display:none!important}.card.card{background:#151C2C!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)!important;border-color:transparent!important}' };
const A = await appli();
const fait = async (nom, o, f, zone, sans) => {
  if (!ONLY.test(nom)) return;
  for (const s of ['clair', 'sombre']) {
    let el = zone; const p = await A.ouvre({ ...o, sombre: s === 'sombre' });
    try {
      if (f) await f(p); await rest(p, 500);
      if (sans) { if (s === 'clair' && !o.accent) console.log(nom, JSON.stringify(await p.evaluate(q => { const e = document.querySelector(q), r = e.getBoundingClientRect(), c = getComputedStyle(e); return { x: r.left, y: r.top, l: r.width, h: r.height, f: c.fontSize, g: c.fontWeight, e: c.letterSpacing, i: c.lineHeight, c: c.color, d: e.innerHTML.slice(0, 90) }; }, sans))); await p.addStyleTag({ content: sans + ',' + sans + ' *{color:transparent!important;text-shadow:none!important}' }); }
      const path = OUT + nom + '-' + s + '.png';
      if (el === 'feuille') el = [Math.round(await p.evaluate(() => document.elementFromPoint(195, 600).closest('.sheet').getBoundingClientRect().y)), 640];
      if (Array.isArray(el)) await p.screenshot({ path, clip: { x: 0, y: el[0], width: 390, height: el[1] } });
      else if (el) { await p.addStyleTag({ content: NU + PLEIN[s] }); await rest(p, 300); const l = p.locator(el).first(); await l.screenshot({ path, omitBackground: true }); if (s === 'clair') console.log(nom, ':', (await l.innerText()).replace(/\s+/g, ' ').slice(0, 420)); }
      else await p.screenshot({ path });
    } catch (e) { console.log(nom, s, e.message.split('\n')[0]); }
    await p.context().close();
  }
};
for (const style of ['verre', 'relief']) for (const c of COULEURS) await fait('mois-' + style + '-' + c, { accent: c === 'bleu' ? undefined : c, style: style === 'verre' ? undefined : style }, null, null, '#hero-amount');
const J31 = { jour: '2026-10-31', plus: COURSES };
await fait('j1', { jour: '2026-10-01', h: 900 }, p => p.vue('fixes'), [0, 640]);
await fait('j20', { moins: ['soldes/b', 'soldes/a'] }, async p => { await p.evaluate(() => document.querySelector('#hero-sub button, [data-act="solde"]').click()); await rest(p); await p.evaluate(() => { document.elementFromPoint(195, 600).closest('.sheet').querySelector('input[inputmode="decimal"]').id ||= 'le-solde'; }); await p.locator('.sheet input[inputmode="decimal"]:visible').last().fill('1 386,40'); await p.evaluate(() => document.activeElement.blur()); }, 'feuille');
await fait('j22', { jour: '2026-10-22' }, async p => { await p.click('[data-act="add"]:visible'); await rest(p); await p.click('#f-label'); await p.fill('#f-label', 'courses 42,80'); await rest(p, 700); }, 'feuille');
// Le film de la saisie : 0 vide, 1 à 3 on écrit, 4 la proposition, 5 rempli.
for (const [k, x] of ['', 'cour', 'courses', 'courses 4', 'courses 42,80'].entries()) await fait('film' + k, { jour: '2026-10-22' }, async p => { await p.click('[data-act="add"]:visible'); await rest(p); await p.click('#f-label'); if (x) await p.fill('#f-label', x); await rest(p, 700); }, 'feuille');
await fait('film5', { jour: '2026-10-22' }, async p => { await p.click('[data-act="add"]:visible'); await rest(p); await p.click('#f-label'); await p.fill('#f-label', 'courses 42,80'); await rest(p, 700); await p.click('#f-suggest li'); await p.evaluate(() => document.activeElement.blur()); await rest(p, 600); }, 'feuille');
await fait('j31', { ...J31, h: 1400 }, async p => { await p.evaluate(() => { const r = document.querySelector('#pc-card').getBoundingClientRect(); scrollTo({ top: scrollY + r.top - 76, behavior: 'instant' }); }); await rest(p, 500); }, [0, 640]);
await fait('budgets', J31, null, '#bg-card'); await fait('epargne', J31, null, '#ep-card'); await fait('dettes', J31, null, '#dt-card'); await fait('entre', J31, null, '#ev-card');
await fait('abos', J31, p => p.vue('fixes'), '#ab-card');
const an = async p => { await p.vue('annee'); };
await fait('argent', J31, async p => { await an(p); const b = p.locator('.card:has(h3:text("Où part")) .g-type button').nth(1); await b.click(); await rest(p, 1000); }, '.card:has(h3:text("Où part l"))');
await fait('seuils', J31, an, '.card:has(#y-meters)'); await fait('caf', { jour: '2026-11-02' }, async p => { await an(p); }, '#caf-card');
await fait('pc', { pc: true }, null, null);
await A.ferme();
