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
  // Les plafonds de la loi (37 500 €, 83 600 €) restent lisibles : ils sont les mêmes pour tout le monde.
  const visible = t => (t.replace(/(Au-delà de|\/) ?\|?(37 500|83 600) €/g, '').match(/\d[\d ]*(,\d+)? ?k?€/g) || []).join(' ; ');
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

// Étape 4 : la fenêtre du + (calcul, « courses 45 », brouillon d'une autre année, « Payé par ») et la carte « Entre vous ».
export async function saisie(O, cfg, fx, tag) {
  const { open, waitApp, check, until, noErr, dump, txt, clean, calme, OUT } = O, D = { date: fx.expect._date }, U = 'users/uid-test/';
  let { ctx, page, errors } = await open(cfg, fx.docs, D); await waitApp(page);
  const ouvre = async t => { await page.click('.quick [data-type="' + (t || 'depense') + '"]'); await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre ouverte'); await page.waitForTimeout(450); };
  const ferme = async () => { await page.fill('#f-amount', ''); await page.fill('#f-label', ''); await page.click('#sheet-close'); await until(page, () => document.getElementById('sheet-bg').hidden, null, 'fenêtre fermée'); };
  const nouveau = async (avant, col) => { const d = await dump(page); return Object.entries(d).filter(([k]) => k.startsWith(U + col + '/') && !(k in avant)); };
  // Calcul dans le montant, avec les touches
  let avant = await dump(page); await ouvre();
  await page.fill('#f-amount', '12,50'); await page.click('#f-signes [data-s="+"]'); check(await page.inputValue('#f-amount') === '12,50 + ' && await page.evaluate(() => document.activeElement.id === 'f-amount'), 'touche + : signe ajouté, curseur dans le montant');
  await page.keyboard.type('8'); await until(page, () => document.getElementById('f-calc').textContent.replace(/\s/g, '') === '=20,50€', null, 'résultat affiché');
  await page.click('#f-signes [data-s="×"]'); await page.click('#f-signes [data-s="−"]'); check(await page.inputValue('#f-amount') === '12,50 + 8 − ', 'deux signes de suite : le dernier gagne'); await page.screenshot({ path: join(OUT, tag + '-p17-calcul.png') });
  await page.fill('#f-label', 'Marché'); await page.click('#f-save'); await until(page, () => document.getElementById('sheet-bg').hidden, null, 'enregistré'); let n = await nouveau(avant, 'entries'); check(n.length === 1 && n[0][1].amount === 20.5, 'le résultat est enregistré, pas le calcul (' + JSON.stringify(n.map(x => x[1].amount)) + ')');
  // « 1.250 » : mille deux cent cinquante
  avant = await dump(page); await ouvre(); await page.fill('#f-amount', '1.250'); await page.fill('#f-label', 'Ordinateur'); await page.click('#f-save'); await until(page, () => document.getElementById('sheet-bg').hidden, null, 'enregistré'); n = await nouveau(avant, 'entries'); check(n.length === 1 && n[0][1].amount === 1250, '« 1.250 » = 1 250 €');
  // « courses 45 » : proposé, puis rempli d'un toucher, avec l'orthographe et la catégorie déjà connues
  await ouvre(); await page.click('#f-label'); await page.fill('#f-label', 'courses 45'); await until(page, () => /Touche pour remplir/.test(document.querySelector('#f-suggest li').textContent), null, 'phrase proposée'); await page.screenshot({ path: join(OUT, tag + '-p17-phrase.png') });
  await page.click('#f-suggest li'); check(await page.inputValue('#f-label') === 'Courses' && await page.inputValue('#f-amount') === '45' && /^Courses/.test(await page.locator('#f-cat-txt').innerText()) && await page.isHidden('#f-suggest'), 'montant, libellé et catégorie remplis');
  await page.fill('#f-amount', ''); await page.fill('#f-label', 'boulangerie 3,20'); await page.click('#f-save'); check(await page.inputValue('#f-amount') === '3,20' && /Vérifie le montant/.test(await page.locator('#f-error').innerText()) && await page.isVisible('#sheet'), 'Enregistrer directement : rempli, à vérifier, pas enregistré'); await ferme();
  // Brouillon d'une opération, puis on change d'année : il se rouvre tel quel
  await page.locator('[data-act="edit-entry"][data-id="e2"]').first().click(); await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'modifier'); await page.waitForTimeout(450); await page.fill('#f-amount', '99');
  await page.evaluate(() => document.getElementById('sheet-bg').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))); await until(page, () => !document.getElementById('draft').hidden, null, 'brouillon');
  await page.locator('[data-act="view"][data-view="annee"]:visible').click(); for (let i = 0; i < 2; i++) { await page.click('#ctx [data-act="prev-year"]'); await page.waitForTimeout(500); }
  await page.click('[data-act="draft-open"]'); await until(page, () => !document.getElementById('sheet-bg').hidden && document.getElementById('f-amount').value === '99' && document.getElementById('f-label').value === 'Courses', null, 'autre année : le brouillon se rouvre'); await page.waitForTimeout(450);
  await page.click('#f-save'); await until(page, () => window.__PFLOW_DB__.dump()['users/uid-test/entries/e2'].amount === 99, null, 'et s\'enregistre'); check((await dump(page))[U + 'entries/e2'].champFutur === 'à conserver', 'rien d\'autre ne change');
  // Supprimée ailleurs : dit, et la pilule part
  await page.locator('[data-act="view"][data-view="mois"]:visible').click(); await calme(page); await page.waitForTimeout(500); await page.locator('[data-act="edit-entry"][data-id="e2"]').first().click(); await page.waitForTimeout(500); await page.fill('#f-amount', '98');
  await page.evaluate(() => document.getElementById('sheet-bg').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))); await until(page, () => !document.getElementById('draft').hidden, null, 'brouillon'); await page.evaluate(() => window.__PFLOW_DB__.del('users/uid-test/entries/e2')); await page.waitForTimeout(200);
  await page.click('[data-act="draft-open"]'); await until(page, () => document.getElementById('draft').hidden && /n'existe plus/.test(document.getElementById('toast').textContent), null, 'supprimée ailleurs : dit, plus de pilule');
  noErr(errors, 'fenêtre du +'); await ctx.close();
}

export async function entreVous(O, cfg, fx, tag) {
  const { open, waitApp, check, until, noErr, dump, txt, clean, calme, OUT } = O, D = { date: fx.expect._date }, U = 'users/uid-test/', EV = fx.expect.entreVous;
  let { ctx, page, errors } = await open(cfg, fx.docs, D); await waitApp(page);
  const carte = () => txt(page, '#ev-card'), sel = (s, v) => page.click('#' + s + '-seg [data-q="' + v + '"]');
  const ouvre = async () => { await page.click('.quick [data-type="depense"]'); await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre ouverte'); await page.waitForTimeout(450); };
  const garde = async () => { await page.click('#f-save'); await until(page, () => document.getElementById('sheet-bg').hidden, null, 'enregistré'); await page.waitForTimeout(250); };
  await until(page, () => !document.getElementById('ev-card').hidden, null, 'carte affichée'); check((await carte()).includes(EV.de + 'doità' + EV.a) && (await carte()).includes(EV.montant + ',00€') && (await carte()).includes('Depuisle28février'), 'carte : ' + EV.de + ' doit ' + EV.montant + ' € depuis le remboursement (' + await carte() + ')'); await page.waitForTimeout(900);
  await page.locator('#ev-card').scrollIntoViewIfNeeded(); await page.screenshot({ path: join(OUT, tag + '-p17-entrevous.png') });
  // Payé par : seulement pour une dépense commune
  let avant = await dump(page); await ouvre(); await page.fill('#f-amount', '40'); await page.fill('#f-label', 'Pharmacie'); check(await page.isVisible('#f-pp-field'), 'dépense commune : « Payé par »');
  await sel('qui', 'mB'); check(await page.isHidden('#f-pp-field'), 'dépense de Bob : pas de « Payé par »'); await sel('qui', ''); await sel('pp', 'mB');
  await until(page, () => /Ana devra 20,00\s€ à Bob\./.test(document.getElementById('f-pp-txt').textContent), null, 'ce qui sera dû est dit'); await page.screenshot({ path: join(OUT, tag + '-p17-payepar.png') }); await garde();
  const neuves = async (a, col) => Object.entries(await dump(page)).filter(([k]) => k.startsWith(U + col + '/') && !(k in a)); let n = await neuves(avant, 'avances'), e = await neuves(avant, 'entries');
  check(n.length === 1 && e.length === 1 && n[0][0].split('/').pop() === e[0][0].split('/').pop() && n[0][1].membre === 'mB' && n[0][1].mois === '2026-03' && !('membre' in e[0][1]), 'rangé à part, jamais dans l\'opération (' + JSON.stringify(n) + ')');
  await until(page, () => /230,00/.test(document.getElementById('ev-card').textContent), null, 'Bob doit 230 €');
  // Comme la dernière fois pour ce libellé ; argent commun : rien d'écrit
  avant = await dump(page); await ouvre(); await page.fill('#f-label', 'pharmacie'); await until(page, () => document.querySelector('#pp-seg [data-q="mB"]').getAttribute('aria-pressed') === 'true', null, 'même libellé : même personne proposée'); await page.fill('#f-label', 'Cinéma'); await page.fill('#f-amount', '10'); await until(page, () => document.querySelector('#pp-seg [data-q=""]').getAttribute('aria-pressed') === 'true', null, 'autre libellé : commun'); await garde();
  check((await neuves(avant, 'avances')).length === 0 && (await neuves(avant, 'entries')).length === 1, 'argent commun : rien à rendre, rien d\'écrit');
  // Fixe : à partir de maintenant, le passé ne change pas ; un nouveau montant garde la personne
  await page.locator('[data-act="view"][data-view="fixes"]:visible').click(); await calme(page); await page.waitForTimeout(500); await page.locator('[data-act="edit-rec"][data-id="r1"]').click(); await page.waitForTimeout(500);
  check(await page.locator('#pp-seg [data-q="mA"]').getAttribute('aria-pressed') === 'true', 'loyer : payé par Ana'); avant = await dump(page); await page.fill('#f-amount', '520'); await garde();
  let db = await dump(page), nr = (await neuves(avant, 'recurring'))[0], id = nr[0].split('/').pop(); check(JSON.stringify(db[U + 'avances/r1']) === JSON.stringify(fx.docs[U + 'avances/r1']) && db[U + 'avances/' + id].paliers.length === 1 && db[U + 'avances/' + id].paliers[0].membre === 'mA', 'nouveau montant : le nouveau fixe garde Ana, l\'ancien reste intact');
  await page.locator('[data-act="edit-rec"][data-id="' + id + '"]').click(); await page.waitForTimeout(500); await sel('pp', 'mB'); await garde(); db = await dump(page); check(db[U + 'avances/' + id].paliers.map(p => p.des + p.membre).join() === '2026-02mA,2026-03mB', 'changer de personne ce mois-ci (' + JSON.stringify(db[U + 'avances/' + id]) + ')');
  await page.locator('[data-act="edit-rec"][data-id="' + id + '"]').click(); await page.waitForTimeout(500); await sel('pp', 'mA'); await garde();
  // Détail, puis « C'est remboursé », annulé, refait, retiré
  await page.locator('[data-act="view"][data-view="mois"]:visible').click(); await calme(page); await until(page, () => /240,00/.test(document.getElementById('ev-card').textContent), null, 'loyer à 520 : 240 €'); await page.click('[data-act="ev-detail"]'); await until(page, () => /Dépenses avancées/.test(document.getElementById('panel-body').textContent), null, 'détail'); await page.waitForTimeout(700);
  const dt = await txt(page, '#panel-body'); check(dt.includes('Ana') && dt.includes('520,00€') && /déjàremboursé/i.test(dt) && dt.includes('220,00€') && dt.includes('Sapart:280,00€'), 'détail : payé, part et déjà remboursé (' + dt.slice(0, 160) + ')'); await page.screenshot({ path: join(OUT, tag + '-p17-entrevous-detail.png') });
  avant = await dump(page); await page.click('#panel-body [data-act="ev-regle"]'); await until(page, () => /quittes/.test(document.getElementById('ev-card').textContent), null, 'réglé : quittes'); n = await neuves(avant, 'remboursements'); check(n.length === 1 && n[0][1].date === D.date && n[0][1].lignes[0].montant === 240 && n[0][1].lignes[0].de === 'mB', 'remboursement écrit');
  await page.click('#toast .toast-undo'); await until(page, () => /240,00/.test(document.getElementById('ev-card').textContent), null, 'Annuler : remis'); await page.waitForTimeout(400); await page.click('#ev-card [data-act="ev-regle"]'); await until(page, () => /quittes/.test(document.getElementById('ev-card').textContent), null, 'réglé à nouveau');
  // Notée après, datée d'avant : elle compte encore
  await page.clock.setFixedTime(new Date(D.date + 'T12:05:00+01:00')); await page.waitForTimeout(300); await ouvre(); await page.fill('#f-amount', '30'); await page.fill('#f-label', 'Oubli'); await sel('pp', 'mA'); await garde(); await until(page, () => /15,00/.test(document.getElementById('ev-card').textContent), null, 'dépense oubliée notée après : 15 €');
  await page.click('[data-act="ev-detail"]'); await page.waitForTimeout(700); await page.click('[data-act="ev-retire"]'); await page.click('[data-act="ev-retire"].armed'); await until(page, () => /255,00/.test(document.getElementById('ev-card').textContent), null, 'remboursement retiré : tout recompte');
  db = await dump(page); check(Object.keys(fx.docs).filter(k => /\/(entries|avances|remboursements|qui)\//.test(k)).every(k => JSON.stringify(db[k]) === JSON.stringify(fx.docs[k])), 'rien d\'autre n\'a bougé');
  // Une dépense avancée supprimée emporte « qui l'a payée », et « Annuler » remet les deux
  const oub = Object.entries(await dump(page)).find(([, v]) => v.label === 'Oubli')[0].split('/').pop(); avant = await dump(page); check(!!avant[U + 'avances/' + oub], 'avance notée'); await page.locator('#lists [data-act="edit-entry"][data-id="' + oub + '"]').click(); await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'dépense ouverte'); await page.waitForTimeout(450); await page.click('#f-delete'); await page.click('#f-delete.armed'); await until(page, () => /240,00/.test(document.getElementById('ev-card').textContent), null, 'supprimée : 240 €');
  db = await dump(page); check(!db[U + 'entries/' + oub] && !db[U + 'avances/' + oub], 'l\'avance part avec la dépense'); await page.click('#toast .toast-undo'); await until(page, () => /255,00/.test(document.getElementById('ev-card').textContent), null, 'annulé : 255 €'); check(JSON.stringify(await dump(page)) === JSON.stringify(avant) || JSON.stringify(Object.entries(await dump(page)).sort()) === JSON.stringify(Object.entries(avant).sort()), 'annulé : à l\'identique');
  // Montants masqués ici aussi ; un autre mois : pas de carte
  await page.click('#hero-oeil .oeil'); await page.waitForTimeout(600); check(!/\d,\d\d/.test(await page.locator('#ev-card').innerText()), 'masqué'); await page.click('#hero-oeil .oeil'); await page.waitForTimeout(600);
  await page.click('#ctx [data-act="prev-month"]'); await page.waitForTimeout(700); check(await page.isHidden('#ev-card'), 'seulement le mois en cours');
  noErr(errors, 'entre vous'); await ctx.close();
  // Effacer février : le remboursement du 28 reste (il a réglé le loyer de février, qui reste), rien n'est dû une deuxième fois
  ({ ctx, page, errors } = await open(cfg, fx.docs, D)); await waitApp(page); await page.click('#ctx [data-act="prev-month"]'); await page.waitForTimeout(700); await page.click('#ctx [data-act="er-menu"]'); await page.click('.pop [role="option"][data-v="er"]'); await until(page, () => /Seront effacés/.test((document.getElementById('er-body') || {}).textContent || ''), null, 'effacer février');
  await Promise.all([page.waitForEvent('download'), page.click('[data-act="er-do"]')]); await until(page, k => !(k in window.__PFLOW_DB__.dump()), U + 'entries/e4', 'février effacé'); db = await dump(page); check(!db[U + 'avances/e4'] && !!db[U + 'remboursements/rb1'] && !!db[U + 'avances/r1'], 'le dernier remboursement et le fixe restent');
  await page.waitForTimeout(600); await page.click('#ctx [data-act="next-month"]'); await page.waitForTimeout(700); check((await carte()).includes(EV.montant + ',00€'), 'toujours le bon montant (' + await carte() + ')'); noErr(errors, 'effacer un mois remboursé'); await ctx.close();
  // Quelqu'un arrive dans le foyer, ou part : ce qui était dû ne change pas
  for (const [nom, change] of [['arrivée', m => { m.mZ = { nom: 'Zoé', couleur: 'vert', createdAt: Date.parse(D.date + 'T11:00:00Z') }; }], ['départ', m => { m.mA.off = true; m.mA.retire = Date.parse(D.date + 'T11:00:00Z'); m.mZ = { nom: 'Zoé', couleur: 'vert', createdAt: Date.parse(D.date + 'T11:00:00Z') }; }]]) {
    const d = JSON.parse(JSON.stringify(fx.docs)); change(d[U + 'meta/settings'].foyer.membres); ({ ctx, page, errors } = await open(cfg, d, D)); await waitApp(page); await until(page, () => !document.getElementById('ev-card').hidden, null, nom + ' : carte'); const c = await carte(); check(c.includes(EV.montant + ',00€') && !c.includes('Zoé'), nom + ' : même somme due (' + c + ')'); noErr(errors, nom); await ctx.close();
  }
  // Loyer de mars déjà remboursé : changer qui le paie compte dès avril, rien n'est rouvert ; et un fixe à venir montre qui le paiera
  const deja = JSON.parse(JSON.stringify(fx.docs)); deja[U + 'remboursements/rb2'] = { date: D.date, lignes: [{ de: 'mB', a: 'mA', montant: EV.montant }], createdAt: Date.parse(D.date + 'T08:00:00Z') };
  deja[U + 'recurring/futur'] = { type: 'depense', label: 'Garage', amount: 60, urssaf: false, start: '2026-05', end: null, createdAt: 11 }; deja[U + 'avances/futur'] = { paliers: [{ des: '2026-05', membre: 'mB', at: 11 }], createdAt: 11 };
  ({ ctx, page, errors } = await open(cfg, deja, D)); await waitApp(page); await until(page, () => /quittes/.test(document.getElementById('ev-card').textContent), null, 'mars remboursé'); await page.locator('[data-act="view"][data-view="fixes"]:visible').click(); await calme(page); await page.waitForTimeout(500);
  await page.locator('[data-act="edit-rec"][data-id="r1"]').click(); await page.waitForTimeout(500); await sel('pp', 'mB'); await until(page, () => /dès avril/.test(document.getElementById('f-pp-txt').textContent), null, 'déjà remboursé : dès avril'); await garde(); db = await dump(page); check(db[U + 'avances/r1'].paliers.map(p => p.des + p.membre).join() === '2026-02mA,2026-04mB', 'le mois remboursé garde sa personne (' + JSON.stringify(db[U + 'avances/r1'].paliers) + ')');
  await page.locator('[data-act="edit-rec"][data-id="futur"]').click(); await page.waitForTimeout(500); check(await page.locator('#pp-seg [data-q="mB"]').getAttribute('aria-pressed') === 'true', 'fixe à venir : payé par Bob'); await sel('pp', ''); await garde(); db = await dump(page); check(db[U + 'avances/futur'].paliers.map(p => p.des + p.membre).join() === '2026-05commun', 'et on peut le retirer');
  await page.locator('[data-act="view"][data-view="mois"]:visible').click(); await calme(page); await page.waitForTimeout(500); check(/quittes/.test(await page.locator('#ev-card').innerText()), 'toujours quittes'); noErr(errors, 'payeur changé'); await ctx.close();
  // Plus aucune dépense avancée, jamais remboursé : pas de carte vide
  const rien = JSON.parse(JSON.stringify(fx.docs)); delete rien[U + 'remboursements/rb1']; delete rien[U + 'avances/r1']; delete rien[U + 'avances/e4']; rien[U + 'avances/parti'] = { membre: 'mA', mois: '2026-03', createdAt: 9 }; ({ ctx, page, errors } = await open(cfg, rien, D)); await waitApp(page); await page.waitForTimeout(500); check(await page.isHidden('#ev-card'), 'dépense disparue : pas de « Vous êtes quittes » pour rien'); await ctx.close();
  // Seul : ni champ, ni carte
  const seul = JSON.parse(JSON.stringify(fx.docs)); delete seul[U + 'meta/settings'].foyer; ({ ctx, page, errors } = await open(cfg, seul, D)); await waitApp(page); check(await page.isHidden('#ev-card'), 'sans foyer : pas de carte'); await page.click('.quick [data-type="depense"]'); await page.waitForTimeout(400); check(await page.isHidden('#f-pp-field'), 'sans foyer : pas de champ'); noErr(errors, 'sans foyer'); await ctx.close();
}

// Étape 5 : un fixe arrêté puis repris, et les abonnements.
export async function fixes(O, cfg, fx, tag) {
  const { open, waitApp, check, until, noErr, dump, txt, calme, OUT } = O, D = { date: fx.expect._date }, U = 'users/uid-test/';
  const docs = Object.assign(JSON.parse(JSON.stringify(fx.docs)), {
    [U + 'recurring/salle']: { type: 'depense', label: 'Salle de sport', amount: 30, urssaf: false, start: '2025-06', end: '2025-12', createdAt: 5, champFutur: 'à garder' }, [U + 'jours/salle']: { jour: 12, createdAt: 5 }, [U + 'qui/salle']: { membre: 'mB', createdAt: 5 },
    [U + 'recurring/mus']: { type: 'depense', label: 'Spotify', amount: 10.99, urssaf: false, start: '2026-01', end: null, createdAt: 6 }, [U + 'jours/mus']: { jour: 20, createdAt: 6 },
    [U + 'periodiques/sto']: { type: 'depense', label: 'iCloud', amount: 29.99, urssaf: false, freq: 'annee', start: '2025-03', end: null, createdAt: 7 }, [U + 'jours/sto']: { jour: 24, createdAt: 7 },
    [U + 'recurring/vid']: { type: 'depense', label: 'Netflix', amount: 13.99, urssaf: false, start: '2026-04', end: null, createdAt: 8 }, [U + 'abonnements/vid']: { rappel: 'essai', fin: '2026-04-02', createdAt: 8 } });
  let { ctx, page, errors } = await open(cfg, docs, D); await waitApp(page);
  const vaFixes = async () => { await page.locator('[data-act="view"][data-view="fixes"]:visible').click(); await calme(page); await page.waitForTimeout(500); };
  const garde = async () => { await page.click('#f-save'); await until(page, () => document.getElementById('sheet-bg').hidden, null, 'enregistré'); await page.waitForTimeout(250); };
  const annee = async () => { await page.locator('[data-act="view"][data-view="annee"]:visible').click(); await calme(page); await page.waitForTimeout(900); return page.$$eval('#y-table tbody tr', r => r.slice(0, 3).map(x => x.children[2].textContent.replace(/\s/g, '')).join('|')); };
  // Reprendre : les mois d'arrêt ne recomptent pas
  const avant = await annee(); await vaFixes(); await page.click('[data-act="toggle-ended"]'); await page.waitForTimeout(400); await page.locator('[data-act="edit-rec"][data-id="salle"]').click(); await page.waitForTimeout(500);
  check(/compte de nouveau à partir de mars 2026, les mois d'arrêt restent vides/.test((await page.locator('#f-hint').innerText()).replace(/\s/g, ' ')), 'reprendre : ce qui va se passer est dit (' + await page.locator('#f-hint').innerText() + ')');
  const d0 = await dump(page); await page.click('#f-stop'); await until(page, () => document.getElementById('sheet-bg').hidden, null, 'repris'); let db = await dump(page), n = Object.entries(db).filter(([k]) => k.startsWith(U + 'recurring/') && !(k in d0)), id = n[0] && n[0][0].split('/').pop();
  check(n.length === 1 && n[0][1].start === '2026-03' && n[0][1].end === null && n[0][1].champFutur === 'à garder' && JSON.stringify(db[U + 'recurring/salle']) === JSON.stringify(docs[U + 'recurring/salle']), 'un nouveau fixe prend le relais, l\'ancien reste arrêté'); check(db[U + 'jours/' + id].jour === 12 && db[U + 'qui/' + id].membre === 'mB', 'avec son jour et sa personne');
  const apres = await annee(), A = avant.split('|'), B = apres.split('|'); check(A[0] === B[0] && A[1] === B[1] && A[2] !== B[2], 'janvier et février ne changent pas, mars oui (' + avant + ' → ' + apres + ')');
  // Déjà repris : le reprendre encore compterait deux fois, le bouton n'est plus là
  await vaFixes(); await page.locator('[data-act="edit-rec"][data-id="salle"]').click(); await page.waitForTimeout(500); check(await page.isHidden('#f-stop') && /déjà repris/.test(await page.locator('#f-hint').innerText()), 'déjà repris : pas deux fois'); await page.click('#sheet-close'); await page.waitForTimeout(500);
  // Arrêté le mois dernier : il continue, sans doublon
  await vaFixes(); await page.locator('[data-act="edit-rec"][data-id="r2"]').click(); await page.waitForTimeout(500); const d1 = await dump(page); await page.click('#f-stop'); await until(page, () => window.__PFLOW_DB__.dump()['users/uid-test/recurring/r2'].end === null, null, 'arrêté en février : reprend tel quel'); check(Object.keys(await dump(page)).length === Object.keys(d1).length, 'pas de doublon');
  // Carte : par mois et par an, renouvellement proche
  await page.waitForTimeout(500); const c = await txt(page, '#ab-card'); check(c.includes('63,49€/mois') && c.includes('4abonnements') && c.includes('761,87€paran'), 'carte : 30 + 20 + 10,99 par mois et 29,99 par an (' + c + ')'); check(c.includes('Renouvellementle24mars') && c.includes('Essaijusqu\'au2avril'), 'bientôt : renouvellement et fin d\'essai');
  await page.locator('#ab-card').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: join(OUT, tag + '-p17-abos.png') });
  await page.click('[data-act="ab-tout"]'); await until(page, () => /À venir/i.test(document.getElementById('panel-body').textContent), null, 'détail'); await page.waitForTimeout(700); const d = await txt(page, '#panel-body'); check(d.includes('Spotify') && d.includes('131,88€/an') && d.includes('Netflix') && !d.includes('Loyer'), 'détail : chaque abonnement, sur un an'); await page.screenshot({ path: join(OUT, tag + '-p17-abos-detail.png') });
  // Régler un rappel : fin d'essai, avec sa date
  await page.locator('#panel-body [data-id="mus"]').click(); await until(page, () => !document.getElementById('sheet-bg').hidden && !document.getElementById('f-ab-field').hidden, null, 'abonnement : « Me prévenir avant »'); await page.waitForTimeout(500); check(await page.getAttribute('#ab-seg [data-v="non"]', 'aria-pressed') === 'true', 'chaque mois : pas prévenu d\'office');
  await page.click('#ab-seg [data-v="essai"]'); await page.click('#f-save'); check(/Choisis la fin de l'essai/.test(await page.locator('#f-error').innerText()), 'fin d\'essai sans date : demandée'); await page.click('#f-abfin'); await page.locator('.pop [data-d="28"]').first().click().catch(() => {}); await until(page, () => /28 mars|28 avril/.test(document.getElementById('f-abfin-txt').textContent.replace(/\s/g, ' ')), null, 'date choisie'); check(/Rappel le/.test(await page.locator('#f-ab-hint').innerText()), 'jour du rappel affiché'); await page.locator('#f-ab-field').scrollIntoViewIfNeeded(); await page.screenshot({ path: join(OUT, tag + '-p17-abo-rappel.png') });
  await garde(); db = await dump(page); check(db[U + 'abonnements/mus'] && db[U + 'abonnements/mus'].rappel === 'essai' && !('rappel' in db[U + 'recurring/mus']), 'rangé à part, jamais dans le fixe');
  // Annuel : prévenu d'office, rien d'écrit ; « Non » s'écrit
  await page.locator('#fix-list [data-act="edit-per"][data-id="sto"]').click(); await page.waitForTimeout(500); check(await page.getAttribute('#ab-seg [data-v="renouv"]', 'aria-pressed') === 'true', 'chaque année : prévenu d\'office'); await garde(); check(!((U + 'abonnements/sto') in await dump(page)), 'rien changé : rien d\'écrit');
  await page.locator('#fix-list [data-act="edit-per"][data-id="sto"]').click(); await page.waitForTimeout(500); await page.click('#ab-seg [data-v="non"]'); await page.fill('#f-amount', '35'); await garde(); db = await dump(page); const per = Object.keys(db).find(k => k.startsWith(U + 'periodiques/') && db[k].amount === 35); check(db[U + 'abonnements/' + per.split('/').pop()].rappel === 'non', 'nouveau montant : son rappel suit');
  // Pas un abonnement : pas de champ
  await page.locator('#fix-list [data-act="edit-rec"][data-id="r1"]').click(); await page.waitForTimeout(500); check(await page.isHidden('#f-ab-field'), 'loyer : pas de rappel d\'abonnement'); await page.click('#sheet-close'); await until(page, () => document.getElementById('sheet-bg').hidden, null, 'fermée');
  noErr(errors, 'fixes et abonnements'); await ctx.close();
}

// Étape 6 : plafonds selon l'activité, chiffres pour la CAF.
export async function caf(O, cfg, fx, tag) {
  const { open, waitApp, check, until, noErr, dump, txt, calme, OUT } = O, U = 'users/uid-test/', D = { date: '2026-04-10' };
  const vieux = { [U + 'entries/dec']: { type: 'revenu', label: 'Chantier d\'avant', amount: 1500, urssaf: true, date: '2025-12-18', month: '2025-12', createdAt: 1 }, [U + 'entries/sep']: { type: 'revenu', label: 'Vieux chantier', amount: 640, urssaf: true, date: '2025-09-18', month: '2025-09', createdAt: 1 } };
  const docs = Object.assign(JSON.parse(JSON.stringify(fx.docs)), vieux); delete docs[U + 'meta/settings'].activite;
  let { ctx, page, errors } = await open(cfg, docs, D); await waitApp(page);
  const annee = async () => { await page.locator('[data-act="view"][data-view="annee"]:visible').click(); await calme(page); await page.waitForTimeout(900); }; await annee();
  check((await txt(page, '#y-meters')).includes('/37500€') && (await txt(page, '#y-meters')).includes('/83600€') && (await txt(page, '#y-meters-note')).includes('Choisir'), 'activité pas choisie : seuils des services, comme avant, et « Choisir »');
  await page.locator('#caf-card').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await page.click('[data-act="caf-open"]'); await until(page, () => document.getElementById('caf-body'), null, 'fenêtre CAF'); await page.waitForTimeout(600);
  check((await txt(page, '#caf-body')).includes('Avril2026') && !(await page.locator('.caf-tab').count()), 'sans activité : elle est demandée d\'abord');
  await page.click('[data-act="caf-act"]'); await page.click('.pop [data-v="services"]'); await until(page, () => document.querySelectorAll('.caf-r').length === 4, null, 'trois mois'); await page.waitForTimeout(500); check((await dump(page))[U + 'meta/settings'].activite === 'services' && (await dump(page))[U + 'meta/settings'].dataVersion === 2, 'activité enregistrée, le reste des réglages intact');
  const t = await txt(page, '.caf-tab'); check(/Décembre2025750€1500€/.test(t) && /Janvier100€200€/.test(t) && /Février250€500€/.test(t), 'décembre, janvier et février : net et brut (' + t + ')'); check(!/500€.*Mars/.test(t), 'sans les revenus hors URSSAF ni mars'); await page.screenshot({ path: join(OUT, tag + '-p17-caf.png') });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {}); await page.locator('.caf-r button').first().click(); await until(page, () => /Copié/.test(document.getElementById('toast').textContent), null, 'copié'); check(await page.evaluate(() => navigator.clipboard.readText()) === '750', 'le nombre seul est copié');
  check(await page.getAttribute('#caf-body a.btn', 'href') === 'https://www.caf.fr/', 'lien vers le vrai site'); await page.click('#panel-close'); await until(page, () => document.getElementById('panel-bg').hidden, null, 'fermée');
  await page.locator('#y-meters-note [data-act="activite"]').click(); await page.click('.pop [data-v="vente"]'); await until(page, () => /85\s?000/.test(document.getElementById('y-meters').textContent) && /203\s?100/.test(document.getElementById('y-meters').textContent), null, 'vente : seuils de la vente');
  noErr(errors, 'CAF'); await ctx.close();
  // En janvier : septembre de l'année d'avant n'est pas chargé, il est lu à part ; à deux auto-entrepreneurs, chacun le sien
  const deux = JSON.parse(JSON.stringify(docs)); Object.assign(deux[U + 'meta/settings'], { activite: 'services' }); deux[U + 'meta/settings'].foyer.membres.mB.pro = true; deux[U + 'meta/settings'].foyer.membres.mB.activite = 'vente'; deux[U + 'qui/dec'] = { membre: 'mB', createdAt: 1 }; deux[U + 'qui/sep'] = { membre: 'mB', createdAt: 1 };
  ({ ctx, page, errors } = await open(cfg, deux, { date: '2026-01-12' })); await waitApp(page); await annee(); check(/Ana.*37500.*Bob.*85000/.test(await txt(page, '#y-meters')), 'deux auto-entrepreneurs : un jeu de seuils chacun (' + await txt(page, '#y-meters') + ')');
  await page.locator('#caf-card').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await page.click('[data-act="caf-open"]'); await until(page, () => document.querySelector('#caf-qui'), null, 'pour qui'); await page.waitForTimeout(500); await page.click('#caf-qui [data-q="mB"]'); await until(page, () => /186/.test(document.querySelector('.caf-tab').textContent) && /640/.test(document.querySelector('.caf-tab').textContent), null, 'Bob, vente : 640 € de septembre, 186 € après 71 %');
  await page.click('#caf-qui [data-q="mA"]'); await until(page, () => !/640/.test(document.querySelector('.caf-tab').textContent), null, 'Ana : pas les revenus de Bob'); noErr(errors, 'CAF à deux'); await ctx.close();
  // Particulier : rien de tout ça
  const part = JSON.parse(JSON.stringify(fx.docs)); part[U + 'meta/settings'].pro = false; ({ ctx, page, errors } = await open(cfg, part, D)); await waitApp(page); await annee(); check(await page.isHidden('#caf-card'), 'particulier : pas de carte CAF'); noErr(errors, 'particulier'); await ctx.close();
}

// Étape 7 : rappels (ligne dans l'appli ou notifications), appui long sur l'icône, rappel du solde « Jamais ».
export async function rappels(O, cfg, fx, tag) {
  const { open, waitApp, check, until, noErr, dump, txt, reglages, calme, OUT, URL_APP } = O, U = 'users/uid-test/', D = { date: '2026-03-27' };
  const docs = Object.assign(JSON.parse(JSON.stringify(fx.docs)), { [U + 'periodiques/sto']: { type: 'depense', label: 'iCloud', amount: 29.99, urssaf: false, freq: 'annee', start: '2025-03', end: null, createdAt: 7 }, [U + 'jours/sto']: { jour: 29, createdAt: 7 } }); delete docs[U + 'urssaf/2026-02'];
  const R = r => ({ 'pf-rappels': JSON.stringify(r) }), b = p => txt(p, '#rap-banner');
  // PC, iPhone : une ligne dans l'appli
  let { ctx, page, errors } = await open(cfg, docs, Object.assign({ ls: R({ urs: true, gros: true }) }, D)); await waitApp(page); await until(page, () => !document.getElementById('rap-banner').hidden, null, 'ligne de rappel');
  check((await b(page)).includes('iCloud:renouvellementle29mars') && (await b(page)).includes('29,99€paran'), 'abonnement : 3 jours avant, avec le montant (' + await b(page) + ')'); await page.waitForTimeout(1500); await page.screenshot({ path: join(OUT, tag + '-p17-rappel.png') });
  await page.click('#hero-oeil .oeil'); await page.waitForTimeout(600); check(!/\d€/.test(await b(page)), 'montants masqués : caché ici aussi (' + await b(page) + ')'); await page.click('#hero-oeil .oeil'); await page.waitForTimeout(600);
  await page.click('[data-act="rap-ok"]'); await until(page, () => /URSSAF/.test(document.getElementById('rap-banner').textContent), null, 'OK : le suivant'); const u = await b(page); check(u.includes('URSSAFdefévrier:106,00€') && u.includes('Àpayerd\'icile31mars') && u.includes('Tudéclares500€'), 'URSSAF : somme à garder et à déclarer (' + u + ')');
  await page.click('[data-act="rap-tard"]'); await until(page, () => document.getElementById('rap-banner').hidden, null, 'Plus tard : rangé pour aujourd\'hui'); await page.reload(); await waitApp(page); await page.waitForTimeout(400); check(await page.isHidden('#rap-banner'), 'pas reposé le même jour');
  await page.clock.setFixedTime(new Date('2026-03-29T10:00:00+02:00')); await page.reload(); await waitApp(page); await until(page, () => /URSSAF/.test(document.getElementById('rap-banner').textContent), null, 'le lendemain : il revient, pas celui déjà vu');
  await page.click('[data-act="rap-paye"]'); await until(page, () => document.getElementById('up-amount'), null, '« Je l\'ai payée » : la fenêtre du paiement'); await page.waitForTimeout(500); await page.click('[data-act="up-save"]'); await until(page, () => !/URSSAF/.test(document.getElementById('rap-banner').textContent) || document.getElementById('rap-banner').hidden, null, 'payée : plus de rappel');
  // Réglages
  await page.waitForTimeout(400); await reglages(page, 'compte'); check(await page.isChecked('#rap-urs') && await page.isChecked('#rap-abo') && !(await page.isChecked('#rap-cfe')) && await page.isVisible('#rap-seuil-field') && await page.isHidden('#rap-perm'), 'réglages : ce qui est choisi'); await page.locator('#rap-card').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: join(OUT, tag + '-p17-rappels.png') });
  await page.click('[data-act="rap-seuil"]'); await page.click('.pop [data-v="300"]'); await page.locator('#rap-gros').click({ force: true }); check(JSON.stringify(await page.evaluate(() => JSON.parse(localStorage.getItem('pf-rappels')))) === JSON.stringify({ urs: true, cfe: false, gros: false, abo: true, seuil: 300 }), 'choix gardés sur l\'appareil'); check((await page.evaluate(() => window.__PFLOW_DB__.writes())) === 1, 'rien d\'écrit dans le compte (1 : le paiement)');
  noErr(errors, 'rappels dans l\'appli'); await ctx.close();
  // CFE : du 5 au 15 décembre, auto-entrepreneur seulement
  ({ ctx, page, errors } = await open(cfg, docs, { date: '2026-12-06', ls: R({ cfe: true }) })); await waitApp(page); await until(page, () => /CFE/.test(document.getElementById('rap-banner').textContent), null, 'CFE en décembre'); noErr(errors, 'CFE'); await ctx.close();
  // Rappel du solde réglé sur « Jamais » le lendemain d'un « Plus tard » : la question ne revient pas ; un vrai jour choisi, si
  for (const [jours, attendu] of [[[], false], [[26], true]]) {
    const s = JSON.parse(JSON.stringify(fx.docs)); s[U + 'meta/settings'].rappelSolde = jours; ({ ctx, page, errors } = await open(cfg, s, Object.assign({ ls: { 'pf-solde-plus-tard': '2026-03-26' } }, D))); await waitApp(page); await page.waitForTimeout(2300);
    check((await page.isVisible('#panel-bg')) === attendu, 'rappel du solde ' + (attendu ? 'le 26, « Plus tard » : reposé le 27' : '« Jamais » : plus de question')); noErr(errors, 'rappel du solde'); await ctx.close();
  }
  // Appli web installée : « Dépense » depuis l'icône ; seulement les deux mots prévus
  ({ ctx, page, errors } = await open(cfg, fx.docs, D)); await waitApp(page); await page.goto(URL_APP + '?ajout=revenu'); await until(page, () => !document.getElementById('sheet-bg').hidden && document.querySelector('#type-seg [data-type="revenu"]').getAttribute('aria-pressed') === 'true', null, 'raccourci web : Revenu'); check(!page.url().includes('ajout'), 'adresse nettoyée : pas rouvert au rechargement');
  await page.goto(URL_APP + '?ajout=dette'); await waitApp(page); await page.waitForTimeout(900); check(await page.isHidden('#sheet-bg'), 'autre mot : rien'); noErr(errors, 'raccourci web'); await ctx.close();
  if (!cfg.isMobile) return;
  // Android : l'autorisation est demandée quand on active, puis tout est programmé à 9 h, sans alarme exacte
  const natif = f => page.evaluate(f => window.__NATIF__.filter(x => x.p === 'LocalNotifications' && x.f === f).length, f), prevues = () => page.evaluate(() => window.__PREVUES__.map(x => ({ t: x.title, b: x.body, at: x.schedule ? new Date(x.schedule.at).toISOString() : 'tout de suite', exact: x.isExactNotification, id: x.id, vue: x.extra.vue })));
  ({ ctx, page, errors } = await open(cfg, docs, Object.assign({ android: true }, D))); await waitApp(page); await page.waitForTimeout(400); check(await natif('requestPermissions') === 0 && await natif('schedule') === 0, 'rien de demandé tant qu\'on n\'active rien'); await until(page, () => /iCloud/.test(document.getElementById('rap-banner').textContent), null, 'sans autorisation : la ligne dans l\'appli');
  await reglages(page, 'compte'); check(await page.isVisible('#rap-perm'), '« Activer les notifications »'); await page.locator('#rap-gros').click({ force: true }); await until(page, () => window.__PREVUES__.length > 0, null, 'activé : autorisation demandée, rappels programmés'); await page.locator('#rap-urs').click({ force: true }); await until(page, () => window.__PREVUES__.some(x => /URSSAF/.test(x.title)), null, 'URSSAF programmée');
  check(await natif('requestPermissions') === 1 && await page.isHidden('#rap-perm') && await page.isHidden('#rap-banner'), 'demandée une seule fois ; plus de ligne dans l\'appli');
  let P = await prevues(); const g = P.find(x => /Loyer/.test(x.t)), f = P.find(x => /URSSAF de mars/.test(x.t)); check(g && g.t.replace(/\s/g, ' ') === 'Demain : Loyer, 500 €' && g.at === '2026-04-04T07:00:00.000Z', 'loyer du 5 avril : la veille à 9 h (' + JSON.stringify(g) + ')'); check(f && f.at === '2026-04-25T07:00:00.000Z' && /212,00/.test(f.t) && /1\s?000/.test(f.b), 'URSSAF de mars : 5 jours avant le 30 avril (' + JSON.stringify(f) + ')'); check(P.every(x => x.exact === false) && new Set(P.map(x => x.id)).size === P.length, 'jamais d\'alarme exacte, un numéro chacune');
  check(P.filter(x => /iCloud/.test(x.t) && x.vue === 'fixes').length === 1 && P.filter(x => /URSSAF de février/.test(x.t)).length === 1 && P.filter(x => x.at === 'tout de suite').length === 2, 'déjà commencés : prévenus tout de suite, une seule fois');
  // Montants masqués ou verrou : aucun montant écrit
  await page.locator('[data-act="view"][data-view="mois"]:visible').click(); await calme(page); await page.waitForTimeout(400); await page.click('#hero-oeil .oeil'); await until(page, () => window.__PREVUES__.some(x => x.schedule) && window.__PREVUES__.filter(x => x.schedule).every(x => !/€/.test(x.title + x.body)), null, 'montants masqués : plus un montant dans les notifications'); check((await prevues()).some(x => /^Demain/.test(x.t)), 'mais toujours prévenu');
  noErr(errors, 'notifications'); await ctx.close();
  // Le verrou activé après coup : les rappels déjà programmés perdent leur montant sans attendre ; déconnexion : plus rien sur le téléphone
  ({ ctx, page, errors } = await open(cfg, docs, Object.assign({ android: true, ls: R({ gros: true }), perm: 'granted', verrou: { ok: true } }, D))); await waitApp(page); await until(page, () => window.__PREVUES__.some(x => x.schedule && /€/.test(x.title)), null, 'programmés avec le montant');
  await page.evaluate(() => { const v = document.getElementById('verrou-toggle'); v.checked = true; v.dispatchEvent(new Event('change', { bubbles: true })); }); await until(page, () => window.__PREVUES__.some(x => x.schedule) && window.__PREVUES__.filter(x => x.schedule).every(x => !/€/.test(x.title + x.body)), null, 'verrou activé : montants retirés des rappels déjà programmés');
  const vus = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('pf-rappels-vus-')).map(([, v]) => Object.values(JSON.parse(v))).flat()); check((await vus()).some(j => j > '2026-03-27 z' || j === '2026-04-04'), 'programmés : notés'); await page.evaluate(() => document.querySelector('[data-act="logout"]').click()); await until(page, () => window.__PREVUES__.filter(x => x.schedule).length === 0, null, 'déconnexion : plus aucun rappel programmé'); await page.waitForTimeout(200); check((await vus()).every(j => / vu$/.test(j) || j < '2026-03-27'), 'et ils reviendront à la reconnexion'); noErr(errors, 'verrou et déconnexion'); await ctx.close();
  // Refusées : dit, et la ligne reste
  ({ ctx, page, errors } = await open(cfg, docs, Object.assign({ android: true }, D))); await waitApp(page); await page.evaluate(() => { window.__PERM__ = 'denied'; }); await reglages(page, 'compte'); await page.click('[data-act="rap-notif"]'); await until(page, () => /Autorise Pofly/.test(document.getElementById('toast').textContent), null, 'refusées : comment faire est dit'); check(await natif('schedule') === 0 && await page.isVisible('#rap-banner'), 'la ligne reste dans l\'appli'); noErr(errors, 'refus'); await ctx.close();
  // Appui long sur l'icône (Android), toujours après le verrou
  ({ ctx, page, errors } = await open(cfg, fx.docs, Object.assign({ android: true, ls: { 'pf-verrou': '1' }, lance: 'pofly:depense', verrou: { ok: false, reason: 'cancel' } }, D))); await page.waitForTimeout(2500); check(await page.isHidden('#sheet-bg') && await page.evaluate(() => document.documentElement.classList.contains('locked')), 'verrouillée : la fenêtre du + attend');
  await page.evaluate(() => { window.__VERROU__ = { ok: true }; document.querySelector('#lk-btn').click(); }); await until(page, () => !document.documentElement.classList.contains('locked') && !document.getElementById('sheet-bg').hidden && document.querySelector('#type-seg [data-type="depense"]').getAttribute('aria-pressed') === 'true', null, 'déverrouillée : Dépense s\'ouvre');
  // Une saisie en cours quand on touche « Revenu » sur l'icône : elle attend en brouillon, rien n'est perdu
  await page.waitForTimeout(600); await page.fill('#f-amount', '12'); await page.fill('#f-label', 'Pain'); await page.evaluate(() => window.__ECOUTE__.appUrlOpen({ url: 'pofly:revenu' })); await until(page, () => !document.getElementById('sheet-bg').hidden && document.querySelector('#type-seg [data-type="revenu"]').getAttribute('aria-pressed') === 'true' && !document.getElementById('f-amount').value, null, 'Revenu s\'ouvre, vide');
  await page.waitForTimeout(600); await page.click('#sheet-close'); await page.waitForTimeout(700); await page.click('[data-act="draft-open"]'); await until(page, () => document.getElementById('f-label').value === 'Pain' && document.getElementById('f-amount').value === '12', null, 'la dépense commencée est retrouvée'); noErr(errors, 'appui long'); await ctx.close();
}

// Étape 8 : chaque nouveauté a son étape dans la mini-visite, et rien ne déborde.
export async function visite(O, cfg, fx, tag) {
  const { open, waitApp, check, until, noErr, txt, OUT } = O, D = { date: fx.expect._date, news: true, ls: { 'pf-nouveautes': '0.2.4-beta' }, android: !!cfg.isMobile };
  const { ctx, page, errors } = await open(cfg, fx.docs, D); await waitApp(page); await until(page, () => !!document.querySelector('#panel-body [data-act="tuto-news"]'), null, 'nouveautés 0.2.5'); await page.waitForTimeout(600); await page.screenshot({ path: join(OUT, tag + '-p17-nouveautes.png') }); await page.click('[data-act="tuto-news"]');
  const V = []; for (let k = 1; k < 12; k++) {
    await until(page, k => document.getElementById('tuto').hidden || document.getElementById('tuto-n').textContent.startsWith(k + ' sur '), k, 'visite : étape ' + k); await page.waitForTimeout(500); if (await page.evaluate(() => document.getElementById('tuto').hidden)) break;
    V.push(await txt(page, '#tuto-t')); check(await page.evaluate(() => { const r = document.querySelector('.tuto-bub').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }), 'étape ' + k + ' : la bulle tient à l\'écran'); if (k === 1) await page.screenshot({ path: join(OUT, tag + '-p17-visite.png') }); await page.click('[data-tuto="next"]');
  }
  const T = V.join(' / '); for (const m of ['l\'œil', 'courses45', 'Payépar', 'Abonnements', 'tonactivité', 'CAF', 'Rappels']) check(T.includes(m), 'mini-visite : ' + m + ' (' + V.length + ' étapes)'); check(T.includes('Appuielongtemps') === !!cfg.isMobile && T.includes('unenotification') === !!cfg.isMobile, 'téléphone et PC : chacun ses mots'); check(!T.includes('Verre,Relief'), 'seulement ce qui est nouveau');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'rien d\'écrit'); noErr(errors, 'mini-visite 0.2.5'); await ctx.close();
}
