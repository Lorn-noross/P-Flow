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

// Étape 3 : l'œil masque tous les montants, sur tous les écrans, et les remet à l'identique.
export async function masque(O, cfg, fx, tag) {
  const { open, waitApp, check, until, noErr, reglages, calme, OUT } = O, D = { date: fx.expect._date };
  let { ctx, page, errors } = await open(cfg, fx.docs, D); await waitApp(page);
  const texte = () => page.evaluate(() => { const v = document.querySelector('.view:not([hidden])'), w = document.createTreeWalker(v, NodeFilter.SHOW_TEXT), T = []; while (w.nextNode()) { const e = w.currentNode.parentElement; if (e.closest('.mv-ch,.mv-g,.mv-passe,script,style')) continue; T.push(w.currentNode.data); } return T.join('|').replace(/[\u00a0\u202f]/g, ' '); });
  const visible = t => (t.replace(/Au-delà de 37 500 €/g, '').match(/\d[\d ]*(,\d+)? ?k?€/g) || []).join(' ; ');
  const va = async v => { await page.locator('[data-act="view"][data-view="' + v + '"]:visible').click(); await calme(page); await page.waitForTimeout(900); };
  const avant = {}; for (const v of ['fixes', 'annee', 'mois']) { await va(v); avant[v] = await texte(); }
  check(/€/.test(visible(avant.mois)) && await page.getAttribute('#hero-oeil .oeil', 'aria-pressed') === 'false', 'montants visibles au départ');
  await page.click('#hero-oeil .oeil'); await until(page, () => document.querySelector('#hero-oeil .oeil').getAttribute('aria-pressed') === 'true', null, 'œil fermé'); await page.waitForTimeout(700);
  for (const v of ['mois', 'fixes', 'annee']) {
    if (v !== 'mois') await va(v); const t = await texte();
    check(!visible(t) && t.includes('••••'), v + ' : aucun montant lisible (' + visible(t).slice(0, 80) + ')'); await page.screenshot({ path: join(OUT, tag + '-p17-masque-' + v + '.png') });
  }
  check(await page.$$eval('#y-table tbody td', ds => ds.slice(1, 4).every(d => /^[−+]?•••$/.test(d.textContent.trim()))), 'tableau de l\'année : masqué aussi');
  check(await page.$$eval('#chart rect, #chart .b-pos, #chart path', e => e.length > 3), 'graphique : toujours dessiné');
  // Fenêtres et calendrier des dépenses
  await va('mois'); await page.click('#ctx .mtitle'); await until(page, () => document.querySelector('.pop #mc-mode'), null, 'calendrier'); await page.click('#mc-mode [data-v="dep"]'); await page.waitForTimeout(500);
  check(!visible((await page.locator('.pop').innerText()).replace(/[\u00a0\u202f]/g, ' ')) && /••/.test(await page.locator('.pop').innerText()), 'calendrier des dépenses : masqué'); await page.keyboard.press('Escape'); await until(page, () => !document.querySelector('.pop'), null, 'calendrier fermé');
  // Ce qu'on tape reste lisible
  await page.click('.quick [data-type="revenu"]'); await page.fill('#f-amount', '100'); await until(page, () => /78,80/.test(document.getElementById('f-preview').textContent), null, 'ce qu\'on tape reste lisible'); await page.fill('#f-amount', ''); await page.click('#sheet-close'); await until(page, () => document.getElementById('sheet-bg').hidden, null, 'fermée');
  // Gardé d'une ouverture à l'autre, et tout revient à l'identique
  await page.reload(); await waitApp(page); await page.waitForTimeout(600); check(!visible(await texte()), 'gardé à la prochaine ouverture');
  await page.click('#hero-oeil .oeil'); await until(page, () => document.querySelector('#hero-oeil .oeil').getAttribute('aria-pressed') === 'false', null, 'œil ouvert'); await page.waitForTimeout(700);
  for (const v of ['mois', 'fixes', 'annee']) { if (v !== 'mois') await va(v); const t = await texte(); check(t === avant[v], v + ' : tout revient à l\'identique'); }
  await page.locator('#kpis .oeil').click(); await until(page, () => document.querySelector('#kpis .oeil').getAttribute('aria-pressed') === 'true', null, 'œil de l\'écran Année');
  // Calculette : son écran à barres n'a pas de points
  await reglages(page, 'apparence'); await page.locator('[data-act="style"][data-v="calculette"], [data-style-v="calculette"], .st-calculette').first().click(); await page.waitForTimeout(600); await va('mois'); check(/^-----/.test((await page.locator('#hero-amount').innerText()).trim()), 'Calculette : des tirets sur l\'écran'); await page.screenshot({ path: join(OUT, tag + '-p17-masque-calculette.png') });
  noErr(errors, 'masquer les montants'); await ctx.close();
}
