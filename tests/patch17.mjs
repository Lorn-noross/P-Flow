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
  // Calendrier du mois : « Opérations » ↔ « Dépenses » change sa hauteur ; son verre doit rester dépoli (vidéo du 27/12/2026).
  await page.locator('[data-act="view"][data-view="mois"]:visible').click(); await page.click('#ctx .mtitle'); await until(page, () => document.querySelector('.pop #mc-mode'), null, 'calendrier du mois'); await page.waitForTimeout(700);
  for (const v of ['dep', 'ops', 'dep']) {
    await page.click('#mc-mode [data-v="' + v + '"]'); await page.waitForTimeout(750);
    const flou = await page.evaluate(() => { const p = document.querySelector('.pop:not(.pop-choice)') || document.querySelector('.pop'), f = p.querySelector('.mv-dos'); return [p, f].filter(Boolean).some(e => getComputedStyle(e).backdropFilter !== 'none'); });
    check(flou && (!(await page.locator('.pop .mv-dos').count()) || !(await coupe(page, '.pop .mv-dos'))), 'calendrier, choix « ' + v + ' » : toujours dépoli (' + flou + ', ' + ((await page.locator('.pop .mv-dos').count()) ? await coupe(page, '.pop .mv-dos') : 'sans calque') + ')');
  }
  await page.keyboard.press('Escape'); await until(page, () => !document.querySelector('.pop'), null, 'calendrier fermé');
  // Année pas encore chargée : à l'arrivée des données, l'ancienne année ne réapparaît jamais (même vidéo).
  await page.locator('[data-act="view"][data-view="annee"]:visible').click(); await until(page, () => /\d/.test(document.querySelector('#kpis .big').textContent), null, 'année affichée'); await page.waitForTimeout(1100);
  await page.evaluate(() => {
    window.__PFLOW_LENT__ = 750; const vieux = document.querySelector('#kpis .big').textContent.replace(/\s/g, ''), R = window.__REVU__ = { vieux, attente: false, revu: '', fini: 0 };
    const tour = () => {
      const b = document.querySelector('#kpis .big'); if (b && b.textContent === '…') R.attente = true; else if (R.attente && b && !R.fini) R.fini = performance.now();
      if (R.fini) for (const e of document.querySelectorAll('#v-annee .mv-g, #v-annee .mv-ch, #v-annee .mv-passe')) if (+getComputedStyle(e).opacity > 0.05 && (e.textContent + Array.from(e.children).map(i => i.dataset.c || '').join('')).replace(/\s/g, '').includes(vieux)) R.revu = e.className;
      if (!R.fini || performance.now() - R.fini < 900) requestAnimationFrame(tour); else R.bout = true;
    }; requestAnimationFrame(tour);
  });
  await page.enRoute('#ctx .mtitle'); await page.waitForTimeout(600); await page.enRoute('.pop [data-y="' + (+fx.expect._date.slice(0, 4) - 1) + '"]'); await until(page, () => window.__REVU__.bout, null, 'année d\'avant chargée'); const rv = await page.evaluate(() => window.__REVU__);
  check(rv.attente && !rv.revu, 'année chargée lentement : les montants d\'avant ne reviennent pas (' + JSON.stringify(rv) + ')'); await page.evaluate(() => { window.__PFLOW_LENT__ = 0; });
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
