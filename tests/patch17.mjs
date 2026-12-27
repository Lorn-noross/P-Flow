// Scénarios du patch 17 (0.2.5), lancés par run.mjs. Chaque fonction reçoit les outils de run.mjs (O) : un nouveau geste, un nouveau test.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Étape 1 : la base (fenêtres du verre, passage à minuit, fichiers gardés d'avance).
export async function base(O, cfg, fx) {
  const { open, waitApp, check, until, noErr, DIST } = O, D = { date: fx.expect._date };
  // Le flou du verre ne marche que si aucun des éléments qui le contiennent n'est lui-même un calque fondu : sinon le texte de la page se lit à travers.
  const coupe = (p, sel) => p.evaluate(s => {
    const out = []; for (let e = document.querySelector(s).parentElement; e && e !== document.documentElement; e = e.parentElement) {
      const c = getComputedStyle(e); if (/opacity|filter/.test(c.willChange) || +c.opacity < 1 || c.filter !== 'none' || c.mixBlendMode !== 'normal') out.push((e.id || e.className) + ' ' + c.willChange + ' ' + c.opacity);
    } return out.join(' | ');
  }, sel);
  let { ctx, page, errors } = await open(cfg, fx.docs, Object.assign({ news: true }, D)); await waitApp(page);
  await until(page, () => !document.getElementById('panel-bg').hidden, null, '« Nouveautés » s\'ouvre toute seule'); await page.waitForTimeout(700);
  check(!(await coupe(page, '#panel-bg .mv-verre')), 'fenêtre ouverte toute seule : rien ne coupe le flou du verre (' + await coupe(page, '#panel-bg .mv-verre') + ')');
  await page.click('#panel [data-act="panel-close"], #panel .sheet-head .icon-btn'); await until(page, () => document.getElementById('panel-bg').hidden, null, 'fermée');
  await page.locator('[data-act="view"][data-view="reglages"]:visible').click(); await page.click('[data-act="sub"][data-sub="compte"]');
  await page.locator('[data-act="tuto-start"]:visible').first().click(); await until(page, () => !document.getElementById('tuto').hidden, null, 'didacticiel ouvert'); await page.waitForTimeout(700);
  check(!(await coupe(page, '.tuto-bub')), 'bulle du didacticiel : rien ne coupe le flou (' + await coupe(page, '.tuto-bub') + ')');
  await page.click('[data-tuto="skip"]'); await until(page, () => document.getElementById('tuto').hidden, null, 'didacticiel fermé');
  // PC : fenêtre laissée ouverte passé minuit, puis reprise.
  if (!cfg.isMobile) {
    await page.evaluate(() => { window.__avant = 1; window.dispatchEvent(new Event('focus')); }); await page.waitForTimeout(150); check(await page.evaluate(() => window.__avant === 1), 'même jour : la page n\'est pas rechargée');
    const d = new Date(fx.expect._date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); await page.clock.setFixedTime(d);
    await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await until(page, () => !window.__avant, null, 'le lendemain : l\'appli passe au nouveau jour');
  }
  noErr(errors, 'base du patch 17'); await ctx.close();
  // Appli web : la liste des fichiers de la version est dans sw.js (tests/sw.mjs vérifie ce qu'il en fait).
  const l = JSON.parse(readFileSync(join(DIST, 'sw.js'), 'utf8').match(/const FICHIERS = (\[.*?\]);/)[1]);
  check(l.length > 5 && ['importer', 'commu', 'textes', 'compte', 'index'].every(n => l.some(f => f.includes('/' + n + '-'))), 'sw.js : écrans chargés à la demande gardés d\'avance');
}
