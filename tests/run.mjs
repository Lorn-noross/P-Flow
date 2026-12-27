// Test de non-régression des données P-Flow (CLAUDE.md, règle n°1).
// 1. Construit l'appli avec un faux Firebase en mémoire (tests/vite.config.js).
// 2. Charge chaque jeu de données fictif de tests/fixtures (format des anciennes versions).
// 3. Vérifie, sur téléphone et PC, en thème clair et sombre :
//    - les montants affichés (mois et année) ;
//    - modifier / supprimer ne fait rien perdre d'autre, y compris les champs inconnus ;
//    - le garde-fou de lecture seule ; l'écran de premier démarrage.
// Lancement : voir tests/README.md.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { latestNotes } from '../vite.config.js';
import * as P17 from './patch17.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'tests/.dist');
const OUT = join(ROOT, 'tests/.out');
mkdirSync(OUT, { recursive: true });

// ---------- construction ----------
if (!process.argv.includes('--no-build')) {
  execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'build', '--config', 'tests/vite.config.js'], { cwd: ROOT, stdio: 'inherit' });
}

// Icônes du web : une image changée doit changer d'adresse (tests/icones.mjs).
execFileSync(process.execPath, ['tests/icones.mjs'], { cwd: ROOT, stdio: 'inherit' });
execFileSync(process.execPath, ['tests/foyer.mjs'], { cwd: ROOT, stdio: 'inherit' }); // patch 13 : calcul du foyer
execFileSync(process.execPath, ['tests/commu.mjs'], { cwd: ROOT, stdio: 'inherit' }); // patch 13 : idées et suivi
execFileSync(process.execPath, ['tests/sw.mjs'], { cwd: ROOT, stdio: 'inherit' }); // patch 17 : cache de l'appli web
execFileSync(process.execPath, ['tests/avances.mjs'], { cwd: ROOT, stdio: 'inherit' }); // patch 17 : qui doit combien à qui
execFileSync(process.execPath, ['tests/rappels.mjs'], { cwd: ROOT, stdio: 'inherit' }); // patch 17 : rappels
execFileSync(process.execPath, ['tests/activite.mjs'], { cwd: ROOT, stdio: 'inherit' }); // patch 17 : plafonds et CAF
execFileSync(process.execPath, ['tests/abonnements.mjs'], { cwd: ROOT, stdio: 'inherit' }); // patch 17 : abonnements
execFileSync(process.execPath, ['tests/calcul.mjs'], { cwd: ROOT, stdio: 'inherit' }); // patch 17 : arrondi commun
execFileSync(process.execPath, ['tests/textes.mjs'], { cwd: ROOT, stdio: 'inherit' }); // patch 15 : textes légaux

// ---------- petit serveur local ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = join(DIST, p);
  if (!f.startsWith(DIST) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_APP = 'http://127.0.0.1:' + server.address().port + '/';

// ---------- outils ----------
const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH, args: (process.env.CHROME_ARGS || '--no-sandbox').split(' ') }
  : {});
const EUR = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const clean = s => String(s).replace(/[\s  ]/g, '').replace(/−/g, '-');
const eur = n => clean(EUR.format(n));
let failures = 0, checks = 0;
function check(ok, label) {
  checks++;
  if (ok) return;
  failures++;
  console.log('   ✗ ' + (typeof current === 'string' && current ? '[' + current + '] ' : '') + label);
}
async function until(page, fn, arg, label) {
  try { await page.waitForFunction(fn, arg, { timeout: 5000 }); check(true, label); }
  catch (e) { check(false, label + ' (délai dépassé)'); }
}
const dump = page => page.evaluate(() => window.__PFLOW_DB__.dump());
const NOTES_VERSION = latestNotes().version;
// Réglages en sections (patch 2) : ouvre une sous-page (compte, pro, apparence, donnees, partage, admin, apropos).
async function reglages(page, sub) {
  await page.locator('[data-act="view"][data-view="reglages"]:visible').click();
  if (await page.locator('[data-act="sub-back"]').count()) await page.click('[data-act="sub-back"]');
  if (sub) {
    await page.click('[data-act="sub"][data-sub="' + sub + '"]');
    await until(page, s => !document.getElementById('sub-' + s).hidden, sub, 'Réglages → ' + sub);
  }
}
const noErr = (errors, what) => check(errors.length === 0, 'aucune erreur dans la console' + (what ? ' (' + what + ')' : '') + (errors.length ? ' : ' + errors.join(' | ') : ''));

const CONFIGS = [
  { name: 'téléphone clair', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'light' },
  { name: 'téléphone sombre', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'dark' },
  { name: 'tablette clair', viewport: { width: 800, height: 1280 }, isMobile: true, hasTouch: true, colorScheme: 'light' },
  { name: 'PC clair', viewport: { width: 1280, height: 800 }, colorScheme: 'light' },
  { name: 'PC sombre', viewport: { width: 1280, height: 800 }, colorScheme: 'dark' },
  // Patch 5 (point 30) : grand écran (trois colonnes, Année sur une page)
  { name: 'grand écran sombre', viewport: { width: 1920, height: 1080 }, colorScheme: 'dark', only: /^Patch5/ },
];

// ---------- faux Internet ----------
// version.json publiée, bibliothèque Google Identity, et un petit Google Drive en mémoire (opts.drive).
const GIS_STUB = 'window.google={accounts:{oauth2:{initTokenClient:function(c){return{requestAccessToken:function(){c.callback({access_token:"jeton-web",expires_in:3600})}}},hasGrantedAllScopes:function(){return true}}}};';
let driveSeq = 0;
async function fakeInternet(route, opts) {
  const req = route.request(), u = new URL(req.url());
  const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
  if (u.pathname.endsWith('/version.json')) return json(opts.version || { version: '0.1.0-beta', build: 0, apk: 'https://github.com/Lorn-noross/P-Flow/releases/download/v0.1.0-beta/P-Flow-0.1.0-beta.apk' });
  if (u.host === 'api.github.com') return json(opts.releases || []);
  if (u.host === 'accounts.google.com') return route.fulfill({ status: 200, contentType: 'text/javascript', body: GIS_STUB });
  if (u.host === 'www.googleapis.com') {
    const D = opts.drive || (opts.drive = { files: [], calls: [] });
    D.calls.push(req.method() + ' ' + u.pathname);
    if (!/^Bearer .+/.test(req.headers()['authorization'] || '')) return json({ error: { message: 'no token' } }, 401);
    const qy = u.searchParams.get('q') || '';
    const live = D.files.filter(f => !f.trashed);
    if (req.method() === 'GET' && u.pathname === '/drive/v3/files') {
      let r;
      if (qy.includes("mimeType = 'application/vnd.google-apps.folder'")) r = live.filter(f => f.folder && qy.includes("'" + f.name + "'"));
      else { const m = qy.match(/'([^']+)' in parents/); r = live.filter(f => !f.folder && m && f.parent === m[1]).sort((a, b) => b.createdTime.localeCompare(a.createdTime)); }
      return json({ files: r.map(f => ({ id: f.id, name: f.name, createdTime: f.createdTime, size: String((f.content || '').length) })) });
    }
    if (req.method() === 'POST' && u.pathname === '/drive/v3/files') {
      const meta = JSON.parse(req.postData()); const f = { id: 'f' + (++driveSeq), name: meta.name, folder: true, createdTime: new Date().toISOString() };
      D.files.push(f); return json({ id: f.id });
    }
    if (req.method() === 'POST' && u.pathname === '/upload/drive/v3/files') {
      const body = req.postData(), b = (req.headers()['content-type'].match(/boundary=(\S+)/) || [])[1];
      const parts = body.split('--' + b).slice(1, 3).map(p => p.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, ''));
      const meta = JSON.parse(parts[0]);
      const f = { id: 'f' + (++driveSeq), name: meta.name, parent: meta.parents[0], content: parts[1], createdTime: new Date(Date.now() + driveSeq * 1000).toISOString() };
      D.files.push(f); return json({ id: f.id, name: f.name, createdTime: f.createdTime, size: String(f.content.length) });
    }
    const m = u.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (m) {
      const f = D.files.find(x => x.id === decodeURIComponent(m[1]));
      if (!f) return json({ error: { message: 'not found' } }, 404);
      if (req.method() === 'PATCH') { Object.assign(f, JSON.parse(req.postData())); return json({ id: f.id }); }
      if (u.searchParams.get('alt') === 'media') return route.fulfill({ status: 200, contentType: 'application/json', body: f.content });
    }
    return json({ error: { message: 'non simulé' } }, 400);
  }
  return route.fulfill({ status: 200, body: '' });
}

async function open(cfg, docs, opts = {}) {
  const ctx = await browser.newContext({ viewport: cfg.viewport, isMobile: !!cfg.isMobile, hasTouch: !!cfg.hasTouch, colorScheme: cfg.colorScheme, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  // LENT=6 : processeur ralenti, pour retrouver ici ce qui n'échoue que sur la machine de GitHub.
  if (process.env.LENT) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +process.env.LENT });
  // Aucun accès à Internet pendant les tests : version publiée, bibliothèque Google et Drive sont simulés.
  await page.route(u => !u.href.startsWith(URL_APP), route => fakeInternet(route, opts));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.clock.setFixedTime(new Date(opts.date + 'T12:00:00+01:00'));
  // Accès : le compte fictif est dans la liste d'emails autorisés (sauf opts.denied), administrateur si opts.admin.
  const seed = Object.assign({}, docs);
  if (!opts.denied) seed['allowlist/test@example.invalid'] = { addedAt: 1767225600000 };
  if (opts.admin) seed['admins/uid-test'] = { ok: true };
  // Patch 6 : la visite guidée et le rappel du solde ne s'ouvrent pas d'eux-mêmes pendant les autres tests (scénario Patch6 à part).
  const ls = Object.assign(opts.news ? {} : { 'pf-nouveautes': NOTES_VERSION }, { 'pf-tuto': 'vu', 'pf-solde-plus-tard': opts.date + '|fin', 'pf-suivi': '0', 'pf-accueil': 'vu' }, opts.ls || {}); // patch 13 : suivi coupé, sauf scénario Idees
  // Patch 15 : l'accueil animé est passé d'office, sauf pour ses propres tests (opts.accueil).
  if (!opts.accueil) await page.addInitScript(() => new MutationObserver(() => { const a = document.querySelector('.accueil'); if (a) a.click(); }).observe(document, { childList: true, subtree: true }));
  await page.addInitScript(([s, noUser, tok, ls]) => {
    window.__PFLOW_SEED__ = s; window.__PFLOW_NO_USER__ = noUser; if (tok) window.__PFLOW_DRIVE_TOKEN__ = tok;
    if (!sessionStorage.getItem('pf-test-init')) { sessionStorage.setItem('pf-test-init', '1'); for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }
  }, [seed, !!opts.noUser, opts.driveToken || null, ls]);
  // Hors ligne : le mois de l'an dernier n'a jamais été lu sur cet appareil (réponse vide, venue du cache).
  if (opts.refuse && !opts.android) await page.addInitScript(r => { window.__PFLOW_REFUSE__ = r; }, opts.refuse); // patch 13 : règles d'avant
  if (opts.vide) await page.addInitScript(() => { window.__PFLOW_VIDE__ = f => f.some(x => x.op === '<=' && x.value < '2025-10'); });
  if (opts.lance || opts.verrou) await page.addInitScript(([l, v]) => { window.__LANCE__ = l; if (v) window.__VERROU__ = v; }, [opts.lance, opts.verrou]); // patch 17 : ouverte depuis un raccourci ; réponse du verrou
  if (opts.perm) await page.addInitScript(v => { window.__AUTOR__ = v; }, opts.perm); // notifications déjà autorisées
  // Patch 10 : appli Android simulée (vrai @capacitor/core, pont natif factice) ; window.__NATIF__ = appels reçus.
  if (opts.android) await page.addInitScript(refuse => {
    const m = (names, rtype = 'promise') => names.map(name => ({ name, rtype }));
    window.__NATIF__ = []; window.androidBridge = { postMessage() {} };
    // Patch 17 : notifications programmées, en mémoire ; __PERM__ = réponse du téléphone à la demande d'autorisation.
    window.__PREVUES__ = []; window.__AUTOR__ = window.__AUTOR__ || 'prompt';
    const notif = (f, o) => { if (f === 'requestPermissions') window.__AUTOR__ = window.__PERM__ || 'granted'; if (f === 'schedule') window.__PREVUES__.push(...o.notifications); if (f === 'cancel') window.__PREVUES__ = window.__PREVUES__.filter(x => !x.schedule || !o.notifications.some(y => y.id === x.id)); return f === 'getPending' ? { notifications: window.__PREVUES__.filter(x => x.schedule).map(x => ({ id: x.id })) } : /Permissions/.test(f) ? { display: window.__AUTOR__ } : {}; };
    const call = (p, f, o) => { window.__NATIF__.push({ p, f, o }); return refuse.includes(f) ? Promise.reject(new Error('refusé')) : Promise.resolve(f === 'setSystemBars' ? { top: 24 } : f === 'authenticate' && window.__VERROU__ ? window.__VERROU__ : p === 'LocalNotifications' ? notif(f, o) : f === 'getLaunchUrl' ? { url: window.__LANCE__ } : {}); };
    window.Capacitor = { nativePromise: call, nativeCallback: (p, f, o, cb) => { if (f === 'addListener' && o) (window.__ECOUTE__ = window.__ECOUTE__ || {})[o.eventName] = cb; call(p, f, o); return Promise.resolve('cb'); }, PluginHeaders: [
      { name: 'PFlowNative', methods: m(['authorizeDrive', 'saveFile', 'openUpdatePage', 'setSystemBars', 'authenticate', 'setPrivacy']) },
      ...['App', 'Keyboard'].map(name => ({ name, methods: [...m(['addListener'], 'callback'), ...m(['removeListener', 'exitApp', 'getInfo', 'getLaunchUrl'])] })),
      { name: 'LocalNotifications', methods: [...m(['addListener'], 'callback'), ...m(['removeListener', 'schedule', 'cancel', 'getPending', 'checkPermissions', 'requestPermissions', 'createChannel'])] } ] }; // patch 17
  }, opts.refuse || []);
  // Patch 14 : au toucher, l'ancien écran part d'abord, le nouveau arrive ~70 ms après, et ce qui part s'efface en ~180 ms. Après chaque
  // clic, on attend que ce soit fini (page.click et locator.click passent tous les deux par le cadre de la page).
  const cadre = page.mainFrame(), clic = cadre.click.bind(cadre);
  page.enRoute = clic; // sans attendre que tout soit posé : pour regarder un mouvement pendant qu'il se fait
  // Avant aussi : une fenêtre qui s'ouvre ne répond pas encore (SOURD, main.js), et personne ne la touche 1 ms après.
  const attend = () => page.waitForFunction(() => !window.__REPOS__ || window.__REPOS__(), null, { timeout: 1500 }).catch(() => {});
  cadre.click = async (...a) => { await attend(); const r = await clic(...a); await attend(); return r; };
  await page.goto(URL_APP);
  return { ctx, page, errors };
}
// Patch 14 : attend que ce qui part ait fini de s'effacer (copie posée 180 ms par mouvement.js).
const calme = page => page.waitForFunction(() => window.__REPOS__(), null, { timeout: 2000 }).catch(() => {});
async function waitApp(page) {
  // L'appli s'ouvre sur la dernière vue utilisée (#mois, #reglages…) : montant du mois chargé, ou données synchronisées.
  await until(page, () => { const a = document.getElementById('app'); const h = document.getElementById('hero-amount'); return a && !a.hidden && ((h && h.textContent !== '…') || (location.hash.length > 1 && location.hash !== '#mois' && document.querySelector('.top .sync').dataset.s === 'ok')); }, null, 'l\'appli s\'affiche');
}
const txt = (page, sel) => page.locator(sel).first().innerText().then(clean);
// Cascade du mois (Brut → URSSAF → Autres revenus → Net → Dépenses → Épargne → Reste) : libellé seul
// (sans le signe −, = ou +, ni la petite note « dont X € de fixes » ajoutée au patch 3).
const legend = page => page.$$eval('#legend > div', ds => ds.map(d => { const c = d.querySelector('dt .cl') || d.querySelector('dt'); return [(c.firstChild && c.firstChild.nodeType === 3 ? c.firstChild.textContent : c.innerText).replace(/^[\s−=+]+/, '').trim(), d.querySelector('dd').innerText]; }));
const num = s => parseFloat(clean(s).replace('€', '').replace(',', '.'));
const r2 = n => Math.round(n * 100) / 100;
// Gros chiffre du mois : « Prévu sur ton compte » quand un solde du compte est noté (patch 3), sinon le reste.
const heroExp = E => (E.mars.compte != null ? E.mars.compte : E.mars.reste);
// Patch 3 : les revenus fixes sont rangés dans une ligne repliable « Revenus fixes · N ».
async function openFixedRev(page) {
  const t = page.locator('#lists [data-act="toggle-fixed-rev"]');
  if (await t.count() && await t.getAttribute('aria-expanded') !== 'true') { await t.click(); await page.waitForTimeout(150); }
}
// Patch 3 : « Déjà passée sur ton compte ? » (opération datée avant le dernier solde noté) : répondre si posée.
async function answerPassed(page, yes = true) {
  await page.waitForTimeout(600);
  if (await page.locator('#panel-bg').isVisible() && (await page.locator('#panel-title').innerText()).includes('passée')) {
    await page.locator('#panel-body [data-act="pt"][data-v="' + (yes ? 1 : 0) + '"]').first().click();
    await page.waitForTimeout(400);
  }
}

// ---------- scénarios ----------
async function scenarioDonnees(cfg, fx, tag) {
  const { ctx, page, errors } = await open(cfg, fx.docs, { date: fx.expect._date });
  const E = fx.expect;
  await waitApp(page);

  // Mois : montants
  check(await txt(page, '#hero-amount') === eur(heroExp(E)), (E.mars.compte != null ? 'prévu sur le compte = ' : 'reste du mois = ') + eur(heroExp(E)));
  const L = Object.fromEntries((await legend(page)).map(([k, v]) => [k.replace(/\s*\(.*\)/, ''), clean(v)]));
  // Patch 3 : « Revenus bruts » = revenus soumis à l'URSSAF ; les autres sur leur propre ligne (calculs inchangés).
  const rate = fx.docs['users/uid-test/meta/settings'].taux['2026'] / 100, baseM = r2(E.mars.urssaf / rate);
  check(L['Revenus bruts'] === eur(baseM), 'revenus bruts = revenus soumis à l\'URSSAF (' + L['Revenus bruts'] + ')');
  check(r2(baseM + (L['Autres revenus'] ? num(L['Autres revenus']) : 0)) === E.mars.brut && (E.mars.brut > baseM) === ('Autres revenus' in L), 'revenus sans URSSAF sur leur propre ligne (total ' + eur(E.mars.brut) + ')');
  check(L['URSSAF'] === eur(E.mars.urssaf), 'URSSAF');
  check(L['Revenus nets'] === eur(E.mars.net), 'revenus nets');
  check(L['Dépenses'] === eur(E.mars.dep), 'dépenses');
  if (E.mars.ep != null) check(L['Épargne'] === eur(E.mars.ep), 'épargne du mois = ' + eur(E.mars.ep));
  else check(!('Épargne' in L), 'pas de ligne Épargne sans épargne');
  check((L['Reste'] || '') === eur(E.mars.reste), 'reste du mois dans la cascade = ' + eur(E.mars.reste));
  for (const l of ['Facture client A', 'Remboursement', 'Courses']) check(await page.locator('#lists .row', { hasText: l }).count() === 1, 'ligne « ' + l + ' » affichée');
  check(await page.locator('#lists', { hasText: 'Revenus fixes · ' }).count() === 1, 'revenus fixes rangés dans « Revenus fixes · N »');
  await openFixedRev(page);
  check(await page.locator('#lists .row', { hasText: 'Aide' }).count() === 1, 'ligne « Aide » affichée (revenus fixes dépliés)');
  const nf = E.chargesFixes || 1;
  check(await page.locator('#lists', { hasText: 'Charges fixes · ' + nf }).count() === 1, nf + ' charge(s) fixe(s) ce mois-ci (l\'abonnement terminé est exclu)');
  await page.screenshot({ path: join(OUT, tag + '-mois.png'), fullPage: true });

  // Année : totaux
  await page.locator('[data-act="view"][data-view="annee"]:visible').click();
  await until(page, () => !document.getElementById('v-annee').hidden && !document.getElementById('kpis').innerText.includes('…'), null, 'vue Année affichée');
  // Patch 5 : avec un solde noté, l'Année suit l'interrupteur « Sur mon compte » ; les totaux se lisent en « Reste de l'année ».
  if (await page.locator('#kpis [data-act="hero-mode"][data-v="reste"]').count()) {
    await page.click('#kpis [data-act="hero-mode"][data-v="reste"]');
    await until(page, () => /l'année$/.test(document.querySelector('#kpis .eyebrow').textContent), null, 'Année : « Reste de l\'année »');
    // Le gros chiffre défile d'une vue à l'autre (rollNumber, 520 ms) : attendre la valeur finale.
    await until(page, v => document.querySelector('#kpis .big').textContent.replace(/\s/g, '').includes(v), eur(Math.abs(E.annee2026.reste)), 'Année : gros chiffre arrivé');
  }
  const K = clean(await page.locator('#kpis').innerText());
  // Patch 4 : avec une URSSAF payée (montant réel ≠ estimation), le jeu donne directement le chiffre d'affaires.
  const baseY = E.annee2026.base != null ? E.annee2026.base : r2(E.annee2026.urssaf / rate);
  check(K.includes('Revenusbruts' + eur(baseY)) && (E.annee2026.brut > baseY ? K.includes('Autresrevenus' + eur(r2(E.annee2026.brut - baseY))) : !K.includes('Autresrevenus')), 'année : revenus bruts (soumis à l\'URSSAF) ' + eur(baseY) + ' + autres revenus');
  for (const k of ['urssaf', 'net', 'dep']) if (E.annee2026[k] != null) check(K.includes(eur(E.annee2026[k])), 'total année ' + k + ' = ' + eur(E.annee2026[k]));
  // Patch 5 (point 23) : une seule case « Épargne : total (+X € cette année) ».
  if (E.annee2026.ep) check(K.includes((E.annee2026.ep > 0 ? '+' : '-') + clean(new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Math.abs(Math.round(E.annee2026.ep)))) + 'cetteannée'), 'épargne de l\'année = ' + eur(E.annee2026.ep));
  check(K.includes(eur(Math.abs(E.annee2026.reste))) && K.includes(E.annee2026.reste < 0 ? 'manque' : 'Reste'), 'reste de l\'année = ' + eur(E.annee2026.reste));
  await page.screenshot({ path: join(OUT, tag + '-annee.png'), fullPage: true });
  if (await page.locator('#kpis [data-act="hero-mode"][data-v="compte"]').count()) await page.click('#kpis [data-act="hero-mode"][data-v="compte"]'); // remet le choix d'avant
  await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  await until(page, () => !document.getElementById('v-mois').hidden, null, 'retour au mois');

  // Modifier une opération qui porte un champ inconnu
  await page.locator('#lists .row', { hasText: 'Courses' }).click();
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre de modification ouverte');
  await page.fill('#f-amount', '90');
  await page.click('#f-save');
  await until(page, () => window.__PFLOW_DB__.dump()['users/uid-test/entries/e2'].amount === 90, null, 'montant modifié enregistré');
  let db = await dump(page);
  check(db['users/uid-test/entries/e2'].champFutur === 'à conserver', 'champ inconnu conservé après modification d\'une opération');
  check(db['users/uid-test/entries/e2'].label === 'Courses' && db['users/uid-test/entries/e2'].createdAt === fx.docs['users/uid-test/entries/e2'].createdAt, 'libellé et date de création intacts');

  // Modifier un fixe en cours de route : l'ancien s'arrête, le nouveau garde les champs inconnus
  await openFixedRev(page);
  await page.locator('#lists .row', { hasText: 'Aide' }).click();
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre du fixe ouverte');
  await page.fill('#f-amount', '120');
  // Patch 4 : la phrase ne s'affiche qu'après un vrai changement (patch 3) : on la vérifie après la saisie.
  await until(page, () => document.getElementById('f-hint').textContent.includes('Ce changement compte'), null, 'avertissement « Ce changement compte à partir de… » affiché');
  await page.click('#f-save');
  await until(page, () => window.__PFLOW_DB__.dump()['users/uid-test/recurring/r3'].end === '2026-02', null, 'ancien montant du fixe arrêté en février');
  db = await dump(page);
  const nouveaux = Object.entries(db).filter(([k, v]) => k.startsWith('users/uid-test/recurring/') && !fx.docs[k]);
  check(nouveaux.length === 1, 'un seul nouveau fixe créé');
  if (nouveaux.length === 1) {
    const n = nouveaux[0][1];
    check(n.start === '2026-03' && n.amount === 120 && n.label === 'Aide' && n.end === null, 'nouveau fixe correct (mars, 120 €)');
    check(n.champFutur === 'fixe à conserver', 'champ inconnu reporté sur le nouveau fixe');
  }
  check(db['users/uid-test/recurring/r3'].amount === 100 && db['users/uid-test/recurring/r3'].champFutur === 'fixe à conserver', 'ancien fixe intact (100 €, champ inconnu)');

  // Supprimer une opération : seule celle-ci disparaît
  await page.locator('#lists .row', { hasText: 'Remboursement' }).click();
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre de suppression ouverte');
  await page.click('#f-delete');
  await page.click('#f-delete');
  await until(page, () => !('users/uid-test/entries/e3' in window.__PFLOW_DB__.dump()), null, 'opération supprimée');

  // Rien d'autre n'a été perdu : chaque document et chaque champ d'origine existent encore
  db = await dump(page);
  const removed = new Set(['users/uid-test/entries/e3']);
  for (const [path, d] of Object.entries(fx.docs)) {
    if (removed.has(path)) continue;
    check(path in db, 'document toujours présent : ' + path);
    if (path in db) for (const f of Object.keys(d)) check(f in db[path], 'champ « ' + f + ' » toujours présent dans ' + path);
  }
  // Affichage après modifications : 1 000 + 120 bruts, 212 URSSAF, 90 + 500 de dépenses
  const apres = E.apresModifCompte != null ? E.apresModifCompte : E.apresModif != null ? E.apresModif : 318;
  await until(page, v => document.getElementById('hero-amount').textContent.replace(/[\s  ]/g, '').replace(/−/g, '-') === v, eur(apres), 'gros chiffre recalculé après modifications (' + eur(apres) + ')');
  await until(page, v => document.querySelector('#legend .tot dd').textContent.replace(/[\s  ]/g, '').replace(/−/g, '-') === v, eur(E.apresModif != null ? E.apresModif : 318), 'reste recalculé après modifications');

  noErr(errors);
  await ctx.close();
}

async function scenarioLectureSeule(cfg, fx, tag) {
  const docs = JSON.parse(JSON.stringify(fx.docs));
  docs['users/uid-test/meta/settings'].dataVersion = 99;
  const { ctx, page, errors } = await open(cfg, docs, { date: fx.expect._date });
  await waitApp(page);
  check(await page.locator('#outdated:visible').count() === 1, 'bandeau « version plus récente » affiché');
  await page.locator('[data-act="add"]:visible').click();
  await page.waitForTimeout(300);
  check(await page.locator('#sheet-bg').isHidden(), 'ajout bloqué en lecture seule');
  await page.locator('#lists .row', { hasText: 'Courses' }).click();
  await page.waitForTimeout(300);
  check(await page.locator('#sheet-bg').isHidden(), 'modification bloquée en lecture seule');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'aucune écriture en lecture seule');
  check(clean(await page.locator('#hero-amount').innerText()) === eur(heroExp(fx.expect)), 'les données restent consultables');
  await page.screenshot({ path: join(OUT, tag + '-lecture-seule.png') });
  check(errors.length === 0, 'aucune erreur dans la console' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await ctx.close();
}

// Saisie : suggestions de libellés et fenêtre d'ajout au-dessus du clavier (rien n'est enregistré).
async function scenarioSaisie(cfg, fx, tag) {
  const { ctx, page, errors } = await open(cfg, fx.docs, { date: fx.expect._date });
  await waitApp(page);
  const H = cfg.viewport.height, W = cfg.viewport.width;
  const items = () => page.$$eval('#f-suggest li', ls => ls.map(l => l.textContent));
  const box = sel => page.locator(sel).first().boundingBox();
  const shown = () => page.locator('#f-suggest').isVisible();

  await page.locator('[data-act="add"]:visible').click();
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout ouverte');
  check(await page.locator('datalist').count() === 0, 'plus de liste de suggestions native (elle s\'affichait sur le clavier)');

  // Patch 13 : champ touché pendant que la fenêtre s'ouvre encore : le curseur y reste (il repartait sur le montant).
  await page.click('#sheet-close');
  await until(page, () => document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout refermée');
  const pris = await page.evaluate(() => { [...document.querySelectorAll('[data-act="add"]')].find(e => e.offsetParent || e.getClientRects().length).click(); document.getElementById('f-label').focus(); return document.activeElement.id; });
  await page.waitForTimeout(900);
  check(pris === 'f-label' && await page.evaluate(() => document.activeElement.id) === 'f-label' && await shown(), 'libellé touché pendant l\'ouverture : le curseur et les suggestions restent');
  await page.click('#sheet-close');
  await until(page, () => document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout refermée');
  await page.locator('[data-act="add"]:visible').click();
  if (await page.evaluate(() => matchMedia('(hover:hover) and (pointer:fine)').matches)) await until(page, () => document.activeElement.id === 'f-amount', null, 'souris, sans rien toucher : le curseur va sur le montant');
  else { // au doigt (25/12/2026) : pas de clavier tant qu'on ne touche pas un champ
    await page.waitForTimeout(700);
    check(await page.evaluate(() => document.activeElement.id === 'sheet' && document.activeElement.tagName === 'FORM'), 'au doigt : la fenêtre s\'ouvre sans clavier');
    await page.click('#f-amount'); check(await page.evaluate(() => document.activeElement.id) === 'f-amount', 'montant touché : le curseur y va');
  }

  // Suggestions : au focus, celles du type choisi seulement
  await page.click('#f-label');
  await until(page, () => !document.getElementById('f-suggest').hidden, null, 'suggestions affichées au toucher du champ');
  let it = await items();
  // Patch 7 : jeu 0.1.6 avec un fixe hebdo (Boulangerie) : la liste courte peut ne plus montrer Loyer ; aucun revenu dedans.
  check(it.includes('Courses') && (it.includes('Loyer') || it.includes('Boulangerie')) && !['Facture client A', 'Remboursement', 'Chantier B', 'Aide', 'Prime'].some(l => it.includes(l)), 'dépense : seulement des libellés de dépenses (' + it.join(', ') + ')');
  const lb = await box('#f-label'), sb = await box('#f-suggest');
  check(sb && lb && sb.y >= lb.y + lb.height - 1, 'suggestions placées sous le champ, dans la fenêtre');

  // Filtrage en tapant, sans tenir compte des majuscules ni des accents
  await page.fill('#f-label', 'LO');
  it = await items();
  check(it.length === 1 && it[0] === 'Loyer', 'filtrage « LO » → Loyer (' + it.join(', ') + ')');
  await page.locator('#f-suggest li', { hasText: 'Loyer' }).click();
  check(await page.inputValue('#f-label') === 'Loyer', 'toucher une suggestion remplit le champ');
  check(!(await shown()), 'la liste se ferme après le choix');

  // Changer de type : suggestions des revenus
  await page.click('#type-seg [data-type="revenu"]');
  await page.fill('#f-label', '');
  await page.click('#f-label');
  await page.fill('#f-label', 'fac');
  it = await items();
  check(it.length === 1 && it[0] === 'Facture client A', 'revenu : « fac » → Facture client A (' + it.join(', ') + ')');

  // Clavier physique (PC) : flèches + Entrée choisissent sans enregistrer ; Échap ferme la liste, pas la fenêtre
  await page.click('#type-seg [data-type="depense"]');
  await page.click('#f-label');
  await page.fill('#f-label', 'e');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  check(await page.inputValue('#f-label') === 'Essence', 'flèche bas + Entrée choisit la 1re suggestion');
  check(await page.locator('#sheet-bg').isVisible(), 'Entrée sur une suggestion n\'enregistre pas');
  await page.fill('#f-label', 'c');
  check(await shown(), 'suggestions pour « c »');
  await page.keyboard.press('Escape');
  check(!(await shown()) && await page.locator('#sheet-bg').isVisible(), 'Échap ferme la liste, pas la fenêtre');

  if (cfg.isMobile) {
    // Android 15 et plus : le clavier recouvre l'appli sans la redimensionner
    const KBH = Math.round(H * 0.4);
    await page.fill('#f-label', '');
    await page.click('#f-label');
    await page.evaluate(h => window.__pfSetKeyboard(h), KBH);
    await page.waitForTimeout(250);
    const top = H - KBH;
    const sh = await box('#sheet'), f = await box('#f-label'), li = await box('#f-suggest li');
    check(sh && sh.y + sh.height <= top + 1, 'clavier qui recouvre : la fenêtre reste au-dessus (bas ' + Math.round(sh.y + sh.height) + ' ≤ ' + top + ')');
    check(f && f.y >= 0 && f.y + f.height <= top + 1, 'clavier qui recouvre : le champ tapé reste visible');
    check(li && li.y + li.height <= top + 1, 'clavier qui recouvre : les suggestions restent visibles');
    check(await page.locator('.fab').evaluate(e => getComputedStyle(e).visibility) === 'hidden', 'bouton + masqué quand le clavier est ouvert');
    await page.screenshot({ path: join(OUT, tag + '-clavier-recouvre.png') });
    await page.evaluate(() => window.__pfSetKeyboard(0));
    await page.waitForTimeout(100);
    const sh2 = await box('#sheet');
    if (W < 700) check(sh2 && Math.abs(sh2.y + sh2.height - H) <= 1, 'clavier fermé : la fenêtre redescend en bas');
    else check(sh2 && Math.abs(sh2.y + sh2.height / 2 - H / 2) <= 2, 'clavier fermé : la fenêtre revient au centre (tablette)');

    // Anciens Android / navigateurs : le clavier réduit la fenêtre
    await page.click('#f-label');
    const h2 = Math.round(H * 0.55);
    await page.setViewportSize({ width: W, height: h2 });
    await page.waitForTimeout(300);
    const sh3 = await box('#sheet'), f3 = await box('#f-label');
    check(sh3 && sh3.y + sh3.height <= h2 + 1, 'fenêtre réduite : la fenêtre tient dans la hauteur restante');
    check(f3 && f3.y >= 0 && f3.y + f3.height <= h2 + 1, 'fenêtre réduite : le champ tapé reste visible');
    await page.screenshot({ path: join(OUT, tag + '-clavier-reduit.png') });
    await page.setViewportSize(cfg.viewport);
  }

  await page.click('#sheet-close');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'rien n\'a été enregistré pendant la saisie');
  check(errors.length === 0, 'aucune erreur dans la console' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await ctx.close();
}

// Couleurs : appliquées dès le chargement (synchro entre appareils), choix, retour par défaut,
// et aucun autre réglage touché.
async function scenarioCouleurs(cfg, fx, tag) {
  const SET = 'users/uid-test/meta/settings';
  const docs = JSON.parse(JSON.stringify(fx.docs));
  docs[SET].couleurs = { reste: '#7A5AF8', dep: 'pas-une-couleur' };
  const { ctx, page, errors } = await open(cfg, docs, { date: fx.expect._date });
  await waitApp(page);
  const css = (sel, prop) => page.locator(sel).first().evaluate((e, p) => getComputedStyle(e)[p], prop);
  const inline = k => page.evaluate(k => document.documentElement.style.getPropertyValue('--c-' + k), k);

  check(await css('#hero-amount', 'color') === 'rgb(122, 90, 248)', 'couleur du reste venue d\'un autre appareil appliquée au chargement');
  check(await inline('dep') === '', 'une couleur invalide est ignorée (couleur par défaut)');

  await reglages(page, 'apparence');
  // Patch 3 : + Autres revenus, Fixes et Épargne (si l'épargne est suivie).
  const nCol = fx.docs[SET].epargne === true ? 8 : 7;
  await until(page, n => document.querySelectorAll('#colors .color-head').length === n, nCol, nCol + ' couleurs réglables (profil auto-entrepreneur)');
  await page.click('#colors [data-act="color-open"][data-k="dep"]');
  await page.click('#colors [data-act="color-set"][data-k="dep"][data-c="#c23b35"]');
  await until(page, () => (window.__PFLOW_DB__.dump()['users/uid-test/meta/settings'].couleurs || {}).dep === '#c23b35', null, 'couleur des dépenses enregistrée dans le compte');
  await until(page, () => document.documentElement.style.getPropertyValue('--c-dep') === '#c23b35', null, 'couleur des dépenses appliquée tout de suite');
  await until(page, () => !!document.querySelector('#colors [data-c="#c23b35"][aria-pressed="true"]'), null, 'la couleur choisie est marquée');
  let s = (await dump(page))[SET];
  check(s.pro === true && s.taux['2026'] === 21.2 && s.periodicite === 'mensuelle' && s.createdAt === fx.docs[SET].createdAt, 'les autres réglages sont intacts');
  check(s.couleurs.reste === '#7A5AF8', 'les autres couleurs sont intactes');
  await page.screenshot({ path: join(OUT, tag + '-couleurs.png'), fullPage: true });

  await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  check(await css('#legend .s-dep', 'backgroundColor') === 'rgb(194, 59, 53)', 'vue Mois : légende des dépenses à la nouvelle couleur');
  await page.locator('[data-act="view"][data-view="annee"]:visible').click();
  await until(page, () => !!document.querySelector('#y-top .bar i.p'), null, 'vue Année : « Où part l\'argent » affiché');
  // Patch 4 : ponctuelles dans la couleur des Dépenses, fixes dans celle des Fixes (légende assortie).
  check(await css('#y-top .bar i.p', 'backgroundColor') === 'rgb(194, 59, 53)', 'vue Année : dépenses ponctuelles à la nouvelle couleur');
  check(await page.evaluate(() => { const i = document.querySelector('#y-top .bar i.f'), l = document.querySelector('.mini-legend .s-fixes'); return !!i && !!l && getComputedStyle(i).backgroundColor === getComputedStyle(l).backgroundColor; }), 'vue Année : charges fixes dans la couleur des Fixes, comme la légende');

  await reglages(page, 'apparence');
  await page.click('#colors [data-act="color-reset"][data-k="dep"]');
  await until(page, () => window.__PFLOW_DB__.dump()['users/uid-test/meta/settings'].couleurs.dep === null, null, '« Par défaut » enregistré');
  await until(page, () => document.documentElement.style.getPropertyValue('--c-dep') === '', null, 'couleur des dépenses revenue par défaut');
  await page.click('[data-act="colors-reset"]');
  await until(page, () => window.__PFLOW_DB__.dump()['users/uid-test/meta/settings'].couleurs.reste === null, null, 'toutes les couleurs remises par défaut');
  await until(page, () => document.documentElement.style.getPropertyValue('--c-reste') === '', null, 'couleur du reste revenue par défaut');
  s = (await dump(page))[SET];
  check(s.pro === true && s.taux['2026'] === 21.2 && s.periodicite === 'mensuelle', 'réglages toujours intacts après remise à zéro');
  check(errors.length === 0, 'aucune erreur dans la console' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await ctx.close();
}

// Accès : liste d'emails autorisés gérée par l'administrateur.
async function scenarioAcces(cfg, fx, tag) {
  let o = await open(cfg, fx.docs, { date: fx.expect._date, denied: true });
  await until(o.page, () => !document.getElementById('s-denied').hidden, null, 'compte hors liste : écran « accès pas encore autorisé »');
  check(await o.page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'compte hors liste : rien n\'est écrit');
  check(o.errors.length === 0, 'aucune erreur dans la console (refus)' + (o.errors.length ? ' : ' + o.errors.join(' | ') : ''));
  await o.ctx.close();

  o = await open(cfg, fx.docs, { date: fx.expect._date });
  await waitApp(o.page);
  await reglages(o.page);
  check(await o.page.locator('[data-act="sub"][data-sub="admin"]').isHidden() && await o.page.locator('#admin-card').isHidden(), 'non-administrateur : pas de gestion des accès');
  await o.ctx.close();

  o = await open(cfg, fx.docs, { date: fx.expect._date, admin: true });
  const page = o.page;
  await waitApp(page);
  await reglages(page, 'admin');
  check(await page.locator('#admin-card').isVisible(), 'administrateur : carte de gestion des accès visible');
  await page.fill('#allow-email', 'Parent@Example.invalid');
  await page.locator('#allow-form [type="submit"]').click();
  await until(page, () => 'allowlist/parent@example.invalid' in window.__PFLOW_DB__.dump(), null, 'email ajouté à la liste (en minuscules)');
  await until(page, () => document.getElementById('allow-list').textContent.includes('parent@example.invalid'), null, 'email affiché dans la liste');
  const del = page.locator('#allow-list [data-act="allow-del"][data-email="parent@example.invalid"]');
  await del.click(); await del.click();
  await until(page, () => !('allowlist/parent@example.invalid' in window.__PFLOW_DB__.dump()), null, 'email retiré après confirmation');
  check('allowlist/test@example.invalid' in (await dump(page)), 'son propre email reste dans la liste');
  check(o.errors.length === 0, 'aucune erreur dans la console' + (o.errors.length ? ' : ' + o.errors.join(' | ') : ''));
  await o.ctx.close();
}

// Sauvegardes : export complet, import qui remet seulement ce qui manque, Google Drive (simulé).
async function scenarioSauvegardes(cfg, fx, tag) {
  const E2 = 'users/uid-test/entries/e2', E3 = 'users/uid-test/entries/e3', R2 = 'users/uid-test/recurring/r2';
  const NB = (fx.expect.nb) || { entries: 4, recurring: 3 };

  // 1. Exporter : un fichier avec tout le compte
  let o = await open(cfg, fx.docs, { date: fx.expect._date });
  await waitApp(o.page); await reglages(o.page, 'donnees');
  const [dl] = await Promise.all([o.page.waitForEvent('download'), o.page.click('[data-act="backup-export"]')]);
  // Nom de fichier sans accent : Chromium sans écran refuse les chemins accentués pour l'envoi de fichier.
  const file = join(OUT, tag.normalize('NFD').replace(/[\u0300-\u036f]/g, '') + '-sauvegarde.json');
  await dl.saveAs(file);
  const bk = JSON.parse(readFileSync(file, 'utf8'));
  check(bk.app === 'P-Flow' && bk.format === 9 && bk.dataVersion === (Number(fx.docs['users/uid-test/meta/settings'].dataVersion) || 1) && bk.entries.length === NB.entries && bk.recurring.length === NB.recurring, 'export : toutes les opérations et tous les fixes');
  // Patch 4 : format 4, avec les paiements de l'URSSAF (liste vide s'il n'y en a pas).
  check(Array.isArray(bk.urssaf) && bk.urssaf.length === (NB.urssaf || 0), 'export : paiements de l\'URSSAF (' + (NB.urssaf || 0) + ')');
  check(bk.periodiques.length === (NB.periodiques || 0) && bk.epargne.length === (NB.epargne || 0), 'export : fixes non mensuels et épargne (' + bk.periodiques.length + ', ' + bk.epargne.length + ')');
  check(bk.entries.find(e => e.id === 'e2').champFutur === 'à conserver' && bk.settings.pro === true, 'export : champs et réglages complets');
  check(['dettes', 'dettes-versements'].every(c => Array.isArray(bk[c]) && bk[c].length === (NB[c] || 0)), 'export : dettes et remboursements en plus (patch 10)');
  check(['jours', 'soldes', 'pointages'].every(c => Array.isArray(bk[c]) && bk[c].length === (NB[c] || 0)), 'export : jours des fixes, soldes du compte et pointages (patch 3)');
  check(/^pofly-sauvegarde-\d{4}-\d{2}-\d{2}-\d{2}h\d{2}\.json$/.test(dl.suggestedFilename()), 'export : nom de fichier daté');
  await o.ctx.close();

  // 2. Importer dans un compte où il manque des choses, et où une opération a été modifiée depuis
  const docs = JSON.parse(JSON.stringify(fx.docs));
  delete docs[E3]; delete docs[R2]; docs[E2].amount = 99;
  o = await open(cfg, docs, { date: fx.expect._date });
  await waitApp(o.page); await reglages(o.page, 'donnees');
  await o.page.setInputFiles('#import-file', file);
  await until(o.page, () => !document.getElementById('restore-panel').hidden, null, 'import : résumé avant de restaurer');
  const txt = await o.page.locator('#restore-panel').innerText();
  check(txt.includes('1 opération et 1 fixe'), 'import : annonce exactement ce qui manque (' + txt.replace(/\s+/g, ' ').slice(0, 90) + '…)');
  const writes0 = await o.page.evaluate(() => window.__PFLOW_DB__.writes());
  check(writes0 === 0, 'import : rien n\'est écrit avant confirmation');
  await o.page.click('[data-act="restore-go"]');
  await until(o.page, ([a, b]) => { const d = window.__PFLOW_DB__.dump(); return a in d && b in d; }, [E3, R2], 'import : opération et fixe manquants remis');
  const db = await dump(o.page);
  check(JSON.stringify(db[E3]) === JSON.stringify(fx.docs[E3]) && JSON.stringify(db[R2]) === JSON.stringify(fx.docs[R2]), 'import : remis à l\'identique');
  check(db[E2].amount === 99, 'import : une opération modifiée depuis n\'est pas écrasée');
  check(Object.keys(db).filter(k => k.startsWith('users/')).length === Object.keys(fx.docs).length, 'import : aucun doublon, rien de supprimé');
  // Hors ligne : ni sauvegarde partielle, ni restauration calculée sur le cache de l'appareil
  await o.page.evaluate(() => { window.__PFLOW_OFFLINE__ = true; });
  const w1 = await o.page.evaluate(() => window.__PFLOW_DB__.writes());
  await o.page.setInputFiles('#import-file', file);
  await until(o.page, () => document.getElementById('backup-status').textContent.includes('connecté à internet'), null, 'hors ligne : import refusé avec un message clair');
  check(await o.page.locator('#restore-panel').isHidden() && await o.page.evaluate(() => window.__PFLOW_DB__.writes()) === w1, 'hors ligne : rien n\'est restauré');
  await o.page.click('[data-act="backup-export"]');
  await until(o.page, () => document.getElementById('backup-status').textContent.includes('connecté à internet'), null, 'hors ligne : export refusé (pas de sauvegarde incomplète)');
  await o.page.evaluate(() => { window.__PFLOW_OFFLINE__ = false; });
  // Fichier qui n'est pas une sauvegarde
  await o.page.setInputFiles('#import-file', { name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from('{"bonjour":1}') });
  await until(o.page, () => document.getElementById('backup-status').textContent.includes('pas une sauvegarde'), null, 'import : fichier étranger refusé');
  check(o.errors.length === 0, 'aucune erreur dans la console (fichier)' + (o.errors.length ? ' : ' + o.errors.join(' | ') : ''));
  await o.ctx.close();

  // 3. Google Drive : connexion, première copie, 12 copies gardées, restauration
  const drive = { files: [], calls: [] };
  o = await open(cfg, fx.docs, { date: fx.expect._date, driveToken: 'jeton-test', drive });
  const page = o.page;
  await waitApp(page); await reglages(page, 'donnees');
  await page.click('[data-act="drive-connect"]');
  await until(page, () => { const s = window.__PFLOW_DB__.dump()['users/uid-test/meta/settings'].sauvegarde; return s && s.drive === true && s.derniere > 0; }, null, 'Drive : connecté, date de la copie enregistrée dans le compte');
  const folders = drive.files.filter(f => f.folder), copies = () => drive.files.filter(f => !f.folder && !f.trashed);
  check(folders.length === 1 && folders[0].name === 'Pofly Sauvegardes', 'Drive : dossier « Pofly Sauvegardes » créé');
  check(copies().length === 1 && JSON.parse(copies()[0].content).entries.length === NB.entries, 'Drive : première copie complète');
  for (let i = 2; i <= 13; i++) {
    await until(page, () => !document.querySelector('[data-act="drive-now"]').disabled, null, 'Drive : prêt pour la copie ' + i);
    await page.click('[data-act="drive-now"]');
    await until(page, n => document.getElementById('backup-status').textContent.includes('Sauvegarde faite') && !document.querySelector('[data-act="drive-now"]').disabled, i, 'Drive : copie ' + i + ' faite');
  }
  check(copies().length === 12 && drive.files.filter(f => f.trashed).length === 1, 'Drive : 12 copies gardées, la plus ancienne à la corbeille (' + copies().length + ')');
  check(drive.files.filter(f => f.folder).length === 1, 'Drive : toujours un seul dossier');
  await page.click('[data-act="drive-list"]');
  await until(page, () => document.querySelectorAll('#drive-list [data-act="drive-pick"]').length === 12, null, 'Drive : les 12 copies sont proposées');
  await page.locator('#drive-list [data-act="drive-pick"]').first().click();
  await until(page, () => document.getElementById('restore-panel').innerText.includes('déjà tout'), null, 'Drive : restauration d\'une copie complète → rien à remettre');
  await page.click('[data-act="restore-cancel"]');
  await page.screenshot({ path: join(OUT, tag + '-sauvegarde.png'), fullPage: true });
  check(o.errors.length === 0, 'aucune erreur dans la console (Drive)' + (o.errors.length ? ' : ' + o.errors.join(' | ') : ''));
  await o.ctx.close();

  // 3 bis. Patch 15 : dossier d'avant (« P-Flow Sauvegardes ») renommé sur place, copies intactes ; refait par une version
  // d'avant restée sur un autre appareil : les copies des deux dossiers sont proposées, rien n'est déplacé ni jeté.
  const copie = (id, parent, h, app) => ({ id, name: 'p-flow-sauvegarde-' + h + '.json', parent, createdTime: h + 'T10:00:00.000Z', content: JSON.stringify(Object.assign(JSON.parse(copies()[0].content), { app })) });
  const drive3 = { files: [{ id: 'vieux', name: 'P-Flow Sauvegardes', folder: true, createdTime: '2026-01-01T10:00:00.000Z' }, copie('c1', 'vieux', '2026-01-02', 'P-Flow'), copie('c2', 'vieux', '2026-02-02', 'Pofly')], calls: [] };
  const avant = JSON.stringify(drive3.files.slice(1)), liste = (p, n) => until(p, k => document.querySelectorAll('#drive-list [data-act="drive-pick"]').length === k, n, 'Drive : ' + n + ' copies proposées');
  o = await open(cfg, due0(fx), { date: fx.expect._date, driveToken: 'jeton-test', drive: drive3 }); await waitApp(o.page); await reglages(o.page, 'donnees'); await o.page.click('[data-act="drive-list"]'); await liste(o.page, 2);
  check(drive3.files[0].id === 'vieux' && drive3.files[0].name === 'Pofly Sauvegardes' && !drive3.files[0].trashed && drive3.files.filter(f => f.folder).length === 1 && JSON.stringify(drive3.files.slice(1, 3)) === avant, 'Drive : dossier d\'avant renommé, copies intactes');
  await o.page.locator('#drive-list [data-act="drive-pick"]').first().click(); await until(o.page, () => document.getElementById('restore-panel').innerText.includes('déjà tout'), null, 'sauvegarde au nom Pofly : lue'); await o.page.click('[data-act="restore-cancel"]');
  drive3.files.push({ id: 'refait', name: 'P-Flow Sauvegardes', folder: true, createdTime: '2026-03-01T10:00:00.000Z' }, copie('c3', 'refait', '2026-03-02', 'P-Flow'));
  await o.page.click('[data-act="drive-now"]'); await until(o.page, () => document.getElementById('backup-status').textContent.includes('Sauvegarde faite'), null, 'Drive : copie faite'); await o.page.click('[data-act="drive-list"]'); await liste(o.page, 4);
  check(drive3.files.find(f => !f.folder && !/^c\d$/.test(f.id)).parent === 'vieux' && drive3.files.every(f => !f.trashed) && drive3.files.find(f => f.id === 'refait').name === 'P-Flow Sauvegardes', 'Drive : deux dossiers, écrit dans le nouveau, lit les deux'); noErr(o.errors, 'Drive, ancien dossier'); await o.ctx.close();

  // 4. Copie automatique due : bandeau (navigateur), puis copie en un toucher
  const due = JSON.parse(JSON.stringify(fx.docs));
  due['users/uid-test/meta/settings'].sauvegarde = { drive: true, frequence: 'mensuelle', derniere: Date.parse('2026-01-01') };
  const drive2 = { files: [], calls: [] };
  o = await open(cfg, due, { date: fx.expect._date, driveToken: 'consent', drive: drive2 });
  await waitApp(o.page);
  await until(o.page, () => !document.getElementById('backup-due').hidden, null, 'copie due : bandeau affiché');
  await o.page.click('[data-act="drive-due"]');
  await until(o.page, () => document.getElementById('backup-due').hidden, null, 'copie due : bandeau retiré après la copie');
  check(drive2.files.filter(f => !f.folder).length === 1, 'copie due : une copie envoyée');
  await o.ctx.close();
  const recent = JSON.parse(JSON.stringify(due));
  recent['users/uid-test/meta/settings'].sauvegarde.derniere = Date.parse('2026-03-10');
  o = await open(cfg, recent, { date: fx.expect._date, driveToken: 'consent' });
  await waitApp(o.page); await o.page.waitForTimeout(300);
  check(await o.page.locator('#backup-due').isHidden(), 'copie récente : pas de bandeau');
  await o.ctx.close();
}

// Mises à jour (navigateur) : vérification automatique, bandeau « Recharger », vérification manuelle.
const due0 = fx => { const d = JSON.parse(JSON.stringify(fx.docs)); d['users/uid-test/meta/settings'].sauvegarde = { drive: true, frequence: 'mensuelle', derniere: Date.parse(fx.expect._date) }; return d; }; // copies Drive activées, rien d'en retard
async function scenarioMisesAJour(cfg, fx, tag) {
  const v = { version: '0.1.1-beta', build: 999, apk: 'https://github.com/Lorn-noross/P-Flow/releases/download/v0.1.1-beta/P-Flow-0.1.1-beta.apk' };
  let o = await open(cfg, fx.docs, { date: fx.expect._date, version: v });
  await waitApp(o.page);
  await until(o.page, () => document.getElementById('update').innerText.includes('0.1.1 bêta'), null, 'mise à jour : bandeau « 0.1.1 bêta disponible »');
  check(await o.page.locator('#update [data-act="upd-reload"]').count() === 1, 'mise à jour : bouton Recharger (navigateur)');
  await reglages(o.page, 'apropos');
  check((await o.page.locator('#upd-status').innerText()).includes('0.1.1 bêta'), 'Réglages : nouvelle version annoncée');
  // Patch 4 : une seule ligne qui ouvre un petit menu en verre (5 choix, dont « une fois par mois »).
  check((await o.page.locator('#upd-auto').innerText()).includes('Une fois par jour'), 'Réglages : vérification automatique « Une fois par jour » d\'office');
  await o.page.click('#upd-auto');
  await until(o.page, () => document.querySelectorAll('.pop [role="option"]').length === 5, null, 'Réglages : menu de la vérification automatique (5 choix)');
  check(await o.page.locator('.pop [role="option"][data-v="jour"][aria-selected="true"]').count() === 1, 'Réglages : choix en cours coché');
  check(await o.page.locator('select').count() === 0, 'Réglages : pas de liste du système');
  await o.page.click('.pop [data-v="mois"]');
  await until(o.page, () => !document.querySelector('.pop') && document.getElementById('upd-auto').textContent.includes('Une fois par mois'), null, 'Réglages : « Une fois par mois » choisi, menu refermé');
  check(await o.page.evaluate(() => localStorage.getItem('pf-maj-auto')) === 'mois', 'Réglages : intervalle de vérification enregistré');
  await o.page.click('#upd-auto'); await until(o.page, () => !!document.querySelector('.pop [data-v="semaine"]'), null, 'Réglages : menu rouvert');
  await o.page.keyboard.press('Escape');
  await until(o.page, () => !document.querySelector('.pop'), null, 'Réglages : Échap referme sans rien changer');
  check(await o.page.evaluate(() => localStorage.getItem('pf-maj-auto')) === 'mois', 'Réglages : rien changé en refermant');
  await o.ctx.close();
  o = await open(cfg, fx.docs, { date: fx.expect._date });
  await waitApp(o.page);
  await reglages(o.page, 'apropos');
  await o.page.click('#upd-check');
  await until(o.page, () => document.getElementById('upd-status').textContent.includes('dernière version'), null, 'vérification manuelle : « Tu as la dernière version »');
  check(await o.page.locator('#update').isHidden(), 'pas de bandeau sans nouvelle version');
  check(o.errors.length === 0, 'aucune erreur dans la console' + (o.errors.length ? ' : ' + o.errors.join(' | ') : ''));
  await o.ctx.close();
}
// Patch 10 : mises à jour sur Android. L'appli prévient et ouvre la page de téléchargement dans le navigateur ;
// elle ne télécharge et n'installe plus rien elle-même (alerte Play Protect du 20/12/2026).
async function scenarioMajAndroid(cfg, fx, tag) {
  const v = { version: '0.2.1-beta', build: 9999, apk: 'https://pirate.example/faux.apk' };
  let o = await open(cfg, fx.docs, { date: fx.expect._date, version: v, android: true });
  await waitApp(o.page);
  await until(o.page, () => document.getElementById('update').innerText.includes('0.2.1 bêta'), null, 'Android : bandeau « 0.2.1 bêta est disponible »');
  const calls = () => o.page.evaluate(() => window.__NATIF__.filter(c => c.p === 'PFlowNative').map(c => c.f));
  check(!(await calls()).some(f => /apk/i.test(f)), 'Android : rien n\'est téléchargé en arrière-plan');
  check(!(await o.page.content()).includes('pirate.example'), 'Android : l\'adresse reçue d\'Internet n\'est jamais utilisée');
  if (process.env.SHOT) { await o.page.waitForTimeout(3500); await o.page.screenshot({ path: join(OUT, 'maj-bandeau-' + tag + '.png') }); }
  await o.page.click('#update [data-act="upd-get"]');
  await until(o.page, () => window.__NATIF__.filter(c => c.f === 'openUpdatePage').length === 1, null, 'Android : « Télécharger » ouvre la page dans le navigateur');
  check(await o.page.evaluate(() => { const c = window.__NATIF__.find(x => x.f === 'openUpdatePage'); return !c.o || !Object.keys(c.o).length; }), 'Android : aucune adresse transmise (elle est fixe dans le module natif)');
  await reglages(o.page, 'apropos');
  check((await o.page.locator('#upd-status').innerText()).includes('navigateur'), 'Android, Réglages : téléchargement dans le navigateur annoncé');
  check(await o.page.locator('#upd-actions [data-act="upd-get"]').count() === 1, 'Android, Réglages : bouton Télécharger');
  if (process.env.SHOT) { await o.page.waitForTimeout(900); await o.page.screenshot({ path: join(OUT, 'maj-reglages-' + tag + '.png') }); }
  await o.page.click('#upd-check');
  await until(o.page, () => document.getElementById('upd-status').textContent.includes('0.2.1 bêta'), null, 'Android : nouvelle vérification');
  check(await o.page.locator('#update').isVisible(), 'Android : le bandeau reste après une nouvelle vérification');
  noErr(o.errors, 'Android');
  await o.ctx.close();
  o = await open(cfg, fx.docs, { date: fx.expect._date, version: v, android: true, refuse: ['openUpdatePage'] });
  await waitApp(o.page);
  await reglages(o.page, 'apropos');
  await until(o.page, () => !!document.querySelector('#upd-actions [data-act="upd-get"]'), null, 'Android, sans navigateur : bouton Télécharger');
  await o.page.click('#upd-actions [data-act="upd-get"]');
  await until(o.page, () => document.getElementById('upd-status').textContent.includes('Aucun navigateur'), null, 'Android, sans navigateur : message clair');
  await o.ctx.close();
}

async function scenarioNouveauCompte(cfg, tag) {
  const { ctx, page, errors } = await open(cfg, {}, { date: '2026-03-15', news: true });
  await until(page, () => !document.getElementById('s-onboard').hidden, null, 'configuration guidée pour un nouveau compte');
  await page.screenshot({ path: join(OUT, tag + '-bienvenue.png') });
  // 1. Profil
  await page.click('#o-profile [data-pro="1"]');
  await page.click('#ob-next');
  check((await page.locator('#o-error').innerText()).includes('taux'), 'auto-entrepreneur : taux demandé');
  check(clean(await page.locator('#o-pro').innerText()).includes('tape21,98%'), 'patch 5 : aide du taux « Artisan (ex. électricien) : tape 21,98 % »');
  await page.fill('#o-rate', '21,2');
  await page.click('#ob-next');
  // 2. Revenus fixes : passer
  await until(page, () => document.getElementById('ob-count').textContent.includes('2 sur 6'), null, 'étape 2 sur 6 (plus d\'étape « L\'apparence »)');
  await page.click('#ob-skip');
  // 3. Charges fixes : boutons rapides (libellé modifiable) et charge au libellé libre
  await page.click('[data-ob="add"][data-l="Loyer"]');
  await page.fill('.ob-row[data-i="0"] [data-f="amount"]', '650');
  await page.click('[data-ob="add"][data-l="Assurance"]');
  await page.fill('.ob-row[data-i="1"] [data-f="amount"]', '300');
  // Patch 3 : plus de liste native, une pilule de choix aux couleurs de l'appli
  await page.click('.ob-row[data-i="1"] [data-ob="freq"]');
  await until(page, () => !!document.querySelector('.pop [role="option"][data-v="annee"]'), null, 'pilule de choix de la fréquence ouverte');
  await page.click('.pop [role="option"][data-v="annee"]');
  await until(page, () => !document.querySelector('.pop') && document.querySelector('.ob-row[data-i="1"] [data-ob="freq"]').textContent.includes('Annuel'), null, 'fréquence « Annuel » choisie');
  await page.click('[data-ob="add"][data-k="dep"][data-l=""]');
  await page.fill('.ob-row[data-i="2"] [data-f="label"]', 'Cantine des enfants');
  await page.click('#ob-next');
  check((await page.locator('#o-error').innerText()).includes('Cantine'), 'montant manquant signalé');
  await page.fill('.ob-row[data-i="2"] [data-f="amount"]', '45,50');
  await page.click('#ob-next');
  // 4. Compte en banque (patch 3, facultatif) : 1 500 € aujourd'hui
  await until(page, () => !!document.getElementById('o-solde'), null, 'étape « Ton compte en banque »');
  await page.click('#ob-step [data-ob="sign"][data-n="1"]');
  await page.click('#ob-step [data-ob="sign"][data-n="0"]');
  await page.fill('#o-solde', '1 500');
  await page.click('#ob-next');
  // 4. Épargne : Livret A, solde 1 200 €, 50 € chaque mois
  await page.click('[data-ob="ep"][data-v="1"]');
  await page.click('[data-ob="add"][data-k="ep"][data-l="Livret A"]');
  await page.fill('.ob-row[data-i="0"] [data-f="amount"]', '1 200');
  await page.fill('.ob-row[data-i="0"] [data-f="auto"]', '50');
  await page.click('#ob-next');
  // 5. Patch 5 : plus d'étape « L'apparence » (Réglages → Apparence)
  check(!(await page.locator('#ob-step').innerText()).includes('apparence'), 'pas d\'étape « L\'apparence »');
  // 6. Sauvegarde : plus tard
  await until(page, () => document.getElementById('ob-next').textContent.includes('parti'), null, 'dernière étape');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'rien n\'est écrit avant la fin');
  await page.click('#ob-next');
  await until(page, () => !document.getElementById('app').hidden && document.getElementById('hero-amount').textContent !== '…', null, 'l\'appli s\'ouvre');
  const db = await dump(page), U = 'users/uid-test/';
  const st = db[U + 'meta/settings'];
  check(st && st.pro === true && st.taux['2026'] === 21.2 && st.periodicite === 'mensuelle' && st.epargne === true && typeof st.createdAt === 'number', 'réglages du compte');
  const of = (col, f) => Object.entries(db).filter(([k, v]) => k.startsWith(U + col + '/') && f(v)).length;
  check(of('recurring', v => v.label === 'Loyer' && v.amount === 650 && v.type === 'depense' && v.start === '2026-03' && v.end === null && v.urssaf === false) === 1, 'Loyer : fixe mensuel (même document qu\'un ajout manuel)');
  check(of('periodiques', v => v.label === 'Assurance' && v.amount === 300 && v.freq === 'annee' && v.start === '2026-03' && v.type === 'depense') === 1, 'Assurance : fixe annuel');
  check(of('recurring', v => v.label === 'Cantine des enfants' && v.amount === 45.5) === 1, 'charge au libellé libre');
  check(of('epargne', v => v.op === 'solde' && v.label === 'Livret A' && v.amount === 1200 && v.date === '2026-03-15') === 1, 'solde du Livret A');
  check(of('periodiques', v => v.type === 'epargne' && v.label === 'Livret A' && v.amount === 50 && v.freq === 'mois' && v.start === '2026-04') === 1, 'versement automatique à partir du mois prochain');
  check(of('soldes', v => v.montant === 1500 && v.date === '2026-03-15') === 1, 'solde du compte courant noté au 15 mars');
  check(Object.keys(db).filter(k => k.startsWith(U)).length === 7, 'rien d\'autre n\'est écrit');
  await page.waitForTimeout(1200);
  check(await page.locator('#panel-bg').isHidden(), 'pas de « nouveautés » pour un nouveau compte');
  // Mars : aucun revenu, 650 + 300 + 45,50 de charges (le versement automatique commence en avril)
  await waitReste(page, -995.5, 'reste du mois du nouveau compte');
  await waitHero(page, 1500, 'prévu sur le compte le 31 (les fixes sont comptés au 1er, déjà passés)');
  await page.screenshot({ path: join(OUT, tag + '-apres-config.png') });
  noErr(errors);
  await ctx.close();
}

// ---------- patch 2 ----------
const hero = page => page.locator('#hero-amount').innerText().then(clean);
const waitHero = (page, v, label) => until(page, x => document.getElementById('hero-amount').textContent.replace(/[\s  ]/g, '').replace(/−/g, '-') === x, eur(v), label);
// Reste du mois lu dans la cascade (le gros chiffre peut être « Prévu sur ton compte » depuis le patch 3).
const reste = page => page.locator('#legend .tot dd').innerText().then(clean);
const waitReste = (page, v, label) => until(page, ([x, neg]) => { const r = document.querySelector('#legend .tot'); if (!r) return false; const d = r.querySelector('dd').textContent.replace(/[\s\u00a0\u202f]/g, ''); return d === x && r.querySelector('dt').textContent.includes('manque') === neg; }, [eur(Math.abs(v)), v < 0], label); // négatif : ligne « Il manque », montant sans signe

// Épargne et fixes trimestriels / annuels (jeux de données au nouveau format).
async function scenarioEpargne(cfg, fx, tag) {
  const E = fx.expect, EP = 'users/uid-test/epargne/', PER = 'users/uid-test/periodiques/';
  const { ctx, page, errors } = await open(cfg, fx.docs, { date: E._date });
  await waitApp(page);
  const card = clean(await page.locator('#ep-card').innerText());
  check(card.includes(eur(E.epargne.total)), 'épargne : total des comptes = ' + eur(E.epargne.total));
  for (const [k, v] of Object.entries(E.epargne)) if (k !== 'total') check(clean(await page.locator('#ep-card .row', { hasText: k }).innerText()).includes(eur(v)), 'épargne : solde ' + k + ' = ' + eur(v));
  check(await page.locator('#lists', { hasText: 'Épargne du mois' }).count() === 1, 'épargne du mois listée');
  // Solde à la fin du mois affiché : février = Livret A 1 000 + 50 (versement) et PEL 5 000 ; janvier = Livret A seul
  await page.click('[data-act="prev-month"]');
  await until(page, v => document.getElementById('ep-card').innerText.replace(/[\s\u00a0\u202f]/g, '').includes(v), eur(6050), 'épargne fin février = ' + eur(6050));
  await page.click('[data-act="prev-month"]');
  await until(page, v => document.getElementById('ep-card').innerText.replace(/[\s\u00a0\u202f]/g, '').includes(v) && !document.getElementById('ep-card').innerText.includes('PEL'), eur(1000), 'épargne fin janvier = ' + eur(1000) + ' (PEL pas encore noté)');
  await page.click('[data-act="today"]');
  await until(page, () => document.querySelector('#ctx h1').textContent === 'Mars 2026', null, 'retour en mars');
  await openFixedRev(page);
  check(await page.locator('#lists .row', { hasText: 'Prime' }).count() === 1, 'fixe trimestriel compté le mois où il tombe (Prime)');
  check(await page.locator('#lists .row', { hasText: 'Assurance auto' }).count() === 0, 'fixe trimestriel absent hors échéance (Assurance auto)');

  // Fixes : moyenne par mois et prochaine échéance
  await page.locator('[data-act="view"][data-view="fixes"]:visible').click();
  await until(page, () => !document.getElementById('v-fixes').hidden, null, 'vue Fixes');
  const ft = clean(await page.locator('#fix-totals').innerText());
  const F = E.fixesParMois;
  check(ft.includes(eur(Math.abs(F.reste))) && ft.includes(F.reste < 0 ? 'ilmanque' : 'iltereste') && ft.includes(eur(F.charges)) && ft.includes(eur(F.revenus)) && ft.includes(eur(F.epargne)), 'Fixes : « après les fixes » et moyennes par mois (' + ft.slice(0, 80) + ')');
  check(await page.locator('#fix-list .row', { hasText: 'Assurance auto' }).filter({ hasText: 'prochaine : avril 2026' }).count() === 1, 'Fixes : prochaine échéance du trimestriel (avril 2026)');
  check(await page.locator('#fix-list .row', { hasText: 'Assurance habitation' }).filter({ hasText: 'ce mois-ci' }).count() === 1, 'Fixes : échéance de l\'annuel ce mois-ci');

  // Nouveau fixe trimestriel depuis Fixes (bouton +)
  await page.locator('[data-act="add"]:visible').click();
  await until(page, () => !document.getElementById('sheet-bg').hidden && !document.getElementById('f-when-field').hidden && document.getElementById('f-when-label').textContent.includes('partir'), null, 'Fixes : + ouvre « Nouveau fixe »');
  await page.click('#freq-seg [data-f="trimestre"]');
  await page.fill('#f-amount', '90'); await page.fill('#f-label', 'Taxe trimestrielle');
  await page.click('#f-save');
  await until(page, p => Object.entries(window.__PFLOW_DB__.dump()).some(([k, v]) => k.startsWith(p) && v.label === 'Taxe trimestrielle' && v.freq === 'trimestre' && v.start === '2026-03' && v.type === 'depense' && v.end === null), PER, 'fixe trimestriel enregistré dans « periodiques »');
  let db = await dump(page);
  check(!Object.values(db).some(v => v.label === 'Taxe trimestrielle' && 'month' in v), 'le fixe trimestriel n\'est pas dans « recurring » ni « entries »');

  // Retour au mois : la taxe compte en mars
  await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  await waitReste(page, E.mars.reste - 90, 'reste de mars avec le nouveau trimestriel');

  // Modifier le fixe trimestriel en cours de route : l'ancien s'arrête, le nouveau garde le cycle et les champs inconnus
  await openFixedRev(page);
  await page.locator('#lists .row', { hasText: 'Prime' }).click();
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre du fixe trimestriel');
  await page.fill('#f-amount', '350');
  await until(page, () => document.getElementById('f-hint').textContent.includes('Ce changement compte'), null, 'avertissement « Ce changement compte à partir de… » (trimestriel)');
  await page.click('#f-save');
  await until(page, k => (window.__PFLOW_DB__.dump()[k] || {}).end === '2026-02', PER + 'p4', 'ancien trimestriel arrêté en février');
  db = await dump(page);
  const nP = Object.entries(db).filter(([k, v]) => k.startsWith(PER) && v.label === 'Prime' && k !== PER + 'p4');
  check(nP.length === 1 && nP[0][1].amount === 350 && nP[0][1].start === '2026-03' && nP[0][1].freq === 'trimestre' && nP[0][1].champFutur === 'périodique à conserver', 'nouveau trimestriel correct (mars, 350 €, champ inconnu reporté)');
  check(db[PER + 'p4'].amount === 300 && db[PER + 'p4'].champFutur === 'périodique à conserver', 'ancien trimestriel intact (300 €, champ inconnu)');

  // Passer un fixe mensuel en trimestriel en cours de route : l'ancien s'arrête (jamais supprimé), le nouveau garde le cycle
  await page.locator('[data-act="view"][data-view="fixes"]:visible').click();
  await page.locator('#fix-list .row', { hasText: 'Loyer' }).click();
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre du loyer');
  await page.click('#freq-seg [data-f="trimestre"]');
  const w0 = await page.evaluate(() => window.__PFLOW_DB__.writes());
  await page.click('#f-save');
  await until(page, k => (window.__PFLOW_DB__.dump()[k] || {}).end === '2026-02', 'users/uid-test/recurring/r1', 'loyer mensuel arrêté en février (pas supprimé)');
  db = await dump(page);
  const nL = Object.entries(db).filter(([k, v]) => k.startsWith(PER) && v.label === 'Loyer');
  check(nL.length === 1 && nL[0][1].freq === 'trimestre' && nL[0][1].start === '2026-03' && nL[0][1].amount === 500 && nL[0][1].end === null, 'loyer trimestriel à partir de mars');
  check(db['users/uid-test/recurring/r1'].start === '2025-09' && db['users/uid-test/recurring/r1'].amount === 500, 'ancien loyer intact pour les mois passés');
  const avR = fx.docs['users/uid-test/avances/r1'], nw = 2 + (fx.docs['users/uid-test/jours/r1'] ? 1 : 0) + (avR ? 1 : 0); // + le jour du fixe (patch 3) et qui le paie (patch 17), repris sur le nouveau
  check(!avR || JSON.stringify((db['users/uid-test/avances/' + nL[0][0].split('/').pop()] || {}).paliers) === JSON.stringify(avR.paliers), 'loyer trimestriel : payé par la même personne');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) - w0 === nw, 'changement de fréquence : ' + nw + ' écritures ensemble, rien d\'autre');
  await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  await waitReste(page, E.mars.reste - 90 + 50, 'mars inchangé par le passage au trimestriel');

  // Ajouter de l'épargne avec le bouton rond « Épargne »
  await page.click('[data-act="add-type"][data-type="epargne"]');
  await until(page, () => !document.getElementById('sheet-bg').hidden && !document.getElementById('op-seg').hidden, null, 'bouton Épargne : fenêtre en mode épargne');
  await page.fill('#f-amount', '20'); await page.fill('#f-label', 'Livret A'); await page.click('#f-save');
  await until(page, p => Object.entries(window.__PFLOW_DB__.dump()).some(([k, v]) => k.startsWith(p) && v.op === 'depot' && v.amount === 20 && v.month === '2026-03' && v.label === 'Livret A'), EP, 'dépôt d\'épargne enregistré');
  await waitReste(page, E.mars.reste - 90 + 50 - 20, 'le dépôt baisse le reste du mois');

  // Modifier un dépôt garde les champs inconnus
  await page.locator('#lists .row', { hasText: 'Livret A' }).filter({ hasText: '8 mars' }).click();
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre de modification du dépôt');
  check(await page.locator('#type-seg').isHidden() && await page.locator('#op-seg [data-op="depot"][aria-pressed="true"]').count() === 1, 'modification d\'épargne : type figé, « J\'ai mis de côté » choisi');
  await page.fill('#f-amount', '160'); await page.click('#f-save');
  await until(page, k => (window.__PFLOW_DB__.dump()[k] || {}).amount === 160, EP + 'ep2', 'dépôt modifié');
  db = await dump(page);
  check(db[EP + 'ep2'].champFutur === 'épargne à conserver' && db[EP + 'ep2'].op === 'depot' && db[EP + 'ep2'].createdAt === fx.docs[EP + 'ep2'].createdAt, 'dépôt : champ inconnu et date de création conservés');

  // Un solde (« J'ai actuellement ») ne change pas le reste
  await waitReste(page, E.mars.reste - 90 + 50 - 20 - 10, 'dépôt modifié pris en compte');
  const before = await reste(page);
  await page.click('[data-act="add-type"][data-type="epargne"]');
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre épargne');
  await page.click('#op-seg [data-op="solde"]');
  check(await page.locator('#f-freq-field').isHidden(), 'solde : pas de fréquence');
  await page.fill('#f-amount', '5100'); await page.fill('#f-label', 'PEL'); await page.click('#f-save');
  await until(page, p => Object.entries(window.__PFLOW_DB__.dump()).some(([k, v]) => k.startsWith(p) && v.op === 'solde' && v.amount === 5100), EP, 'solde enregistré');
  await page.waitForTimeout(600);
  check(await reste(page) === before, 'un solde ne change pas le reste du mois');
  await until(page, () => document.getElementById('ep-card').innerText.replace(/[\s  ]/g, '').includes('5100,00€'), null, 'nouveau solde du PEL affiché');

  // Désactiver l'épargne : plus affichée ni comptée, données gardées
  await reglages(page, 'compte');
  await page.click('#ep-toggle');
  await until(page, () => window.__PFLOW_DB__.dump()['users/uid-test/meta/settings'].epargne === false, null, 'épargne désactivée dans le compte');
  db = await dump(page);
  check(Object.keys(db).filter(k => k.startsWith(EP)).length === (E.nb ? E.nb.epargne : 4) + 2, 'épargne désactivée : les opérations d\'épargne restent enregistrées');
  check(db['users/uid-test/meta/settings'].pro === true && db['users/uid-test/meta/settings'].taux['2026'] === 21.2, 'les autres réglages sont intacts');
  await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  await until(page, () => document.getElementById('ep-card').offsetParent === null, null, 'carte Épargne masquée');
  await page.screenshot({ path: join(OUT, tag + '-epargne-off.png') });

  // Tout ce qui existait est encore là
  db = await dump(page);
  for (const [path, d] of Object.entries(fx.docs)) {
    check(path in db, 'document toujours présent : ' + path);
    if (path in db) for (const f of Object.keys(d)) check(f in db[path], 'champ « ' + f + ' » toujours présent dans ' + path);
  }
  noErr(errors);
  await ctx.close();
}

// Comptes d'avant le patch 2 : proposition légère d'activer l'épargne (enregistrée dans le compte).
async function scenarioOffreEpargne(cfg, fx, tag) {
  const SET = 'users/uid-test/meta/settings';
  let o = await open(cfg, fx.docs, { date: fx.expect._date });
  await waitApp(o.page);
  check(await o.page.locator('#ep-offer').isVisible(), 'compte existant : proposition d\'activer l\'épargne');
  check(await o.page.locator('[data-act="add-type"][data-type="epargne"]').isHidden(), 'épargne pas encore activée : pas de bouton Épargne');
  check(await o.page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'rien n\'est écrit tant qu\'on ne choisit pas');
  await o.page.click('[data-act="ep-offer"][data-v="1"]');
  await until(o.page, k => window.__PFLOW_DB__.dump()[k].epargne === true, SET, '« Activer » : épargne activée');
  await until(o.page, () => document.getElementById('ep-offer').hidden, null, 'proposition retirée');
  check(await o.page.locator('[data-act="add-type"][data-type="epargne"]').isVisible(), 'bouton Épargne affiché');
  const s = (await dump(o.page))[SET];
  check(s.pro === true && s.taux['2026'] === 21.2 && s.periodicite === 'mensuelle' && s.createdAt === fx.docs[SET].createdAt, 'les autres réglages sont intacts');
  noErr(o.errors);
  await o.ctx.close();
  o = await open(cfg, fx.docs, { date: fx.expect._date });
  await waitApp(o.page);
  await o.page.click('[data-act="ep-offer"][data-v="0"]');
  await until(o.page, k => window.__PFLOW_DB__.dump()[k].epargne === false, SET, '« Non merci » : choix enregistré (plus proposé sur les autres appareils)');
  await until(o.page, () => document.getElementById('ep-offer').hidden, null, 'proposition retirée');
  await o.ctx.close();
}

// Demande d'accès : la personne demande, l'administrateur accepte ou refuse dans l'appli.
async function scenarioDemandes(cfg, fx, tag) {
  const REQ = 'demandes/test@example.invalid';
  let o = await open(cfg, fx.docs, { date: fx.expect._date, denied: true });
  const page = o.page;
  await until(page, () => !document.getElementById('s-denied').hidden, null, 'écran « accès pas encore autorisé »');
  await page.fill('#req-msg', 'C\'est le voisin');
  await page.click('#req-send');
  await until(page, k => !!window.__PFLOW_DB__.dump()[k], REQ, 'demande enregistrée');
  const d = (await dump(page))[REQ];
  check(d.uid === 'uid-test' && d.message === 'C\'est le voisin' && typeof d.at === 'number' && Object.keys(d).sort().join() === 'at,message,nom,uid', 'demande : seulement uid, message, nom et date');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 1, 'demande : rien d\'autre n\'est écrit');
  await until(page, () => document.getElementById('req-intro').textContent.includes('envoyée'), null, 'confirmation « demande envoyée »');
  await page.screenshot({ path: join(OUT, tag + '-demande.png') });
  // L'administrateur accepte depuis un autre appareil : l'appli s'ouvre toute seule
  await page.evaluate(() => window.__PFLOW_DB__.set('allowlist/test@example.invalid', { addedAt: 1 }));
  await until(page, () => !document.getElementById('app').hidden, null, 'accès accordé : l\'appli s\'ouvre toute seule');
  noErr(o.errors, 'demande');
  await o.ctx.close();

  // Côté administrateur
  const docs = Object.assign({}, fx.docs, {
    'demandes/ami@example.invalid': { uid: 'uid-ami', message: 'Coucou', nom: 'Ami', at: Date.parse('2026-03-14') },
    'demandes/autre@example.invalid': { uid: 'uid-autre', message: '', nom: '', at: Date.parse('2026-03-14T10:00:00Z') },
  });
  o = await open(cfg, docs, { date: fx.expect._date, admin: true });
  await waitApp(o.page);
  await until(o.page, () => !document.getElementById('req-banner').hidden && document.getElementById('req-banner').textContent.includes('ami@example.invalid'), null, 'administrateur : bandeau de demande d\'accès');
  await o.page.click('#req-banner [data-act="req-accept"]');
  await until(o.page, () => { const d = window.__PFLOW_DB__.dump(); return 'allowlist/ami@example.invalid' in d && !('demandes/ami@example.invalid' in d); }, null, 'Accepter : ajouté à la liste, demande retirée');
  await reglages(o.page, 'admin');
  await until(o.page, () => document.getElementById('req-list').textContent.includes('autre@example.invalid'), null, 'Administration : demande restante listée');
  // Retour sur l'APK 152 : « Accepter » et « Refuser » étaient collés dans la liste (règle « rien ne se touche »).
  await until(o.page, () => { const [a, b] = document.querySelectorAll('#req-list .acts button'), A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); return B.left - A.right >= 8 || B.top - A.bottom >= 8; }, null, 'Administration : boutons Accepter et Refuser espacés'); // mesurés une fois la page posée (elle arrive en glissant)
  const ref = o.page.locator('#req-list [data-act="req-refuse"][data-email="autre@example.invalid"]');
  await ref.click();
  check('demandes/autre@example.invalid' in (await dump(o.page)), 'Refuser demande une confirmation');
  await o.page.locator('#req-list [data-act="req-refuse"][data-email="autre@example.invalid"]').click();
  await until(o.page, () => !('demandes/autre@example.invalid' in window.__PFLOW_DB__.dump()), null, 'Refuser : demande retirée');
  check(!('allowlist/autre@example.invalid' in (await dump(o.page))), 'Refuser : pas ajouté à la liste');
  noErr(o.errors, 'administrateur');
  await o.ctx.close();
}

// Nouveautés après une mise à jour : affichées une seule fois, retrouvables dans Réglages → À propos.
async function scenarioNouveautes(cfg, fx, tag) {
  const { ctx, page, errors } = await open(cfg, fx.docs, { date: fx.expect._date, news: true });
  await waitApp(page);
  await until(page, () => !document.getElementById('panel-bg').hidden, null, 'nouveautés affichées à la première ouverture');
  check((await page.locator('#panel-title').innerText()).includes('Nouveautés'), 'titre « Nouveautés »');
  check(await page.locator('#panel-body li').count() > 3, 'contenu des notes de version');
  await page.screenshot({ path: join(OUT, tag + '-nouveautes.png') });
  await page.click('#panel-close');
  await until(page, () => document.getElementById('panel-bg').hidden, null, 'fenêtre des nouveautés fermée');
  check(await page.evaluate(() => localStorage.getItem('pf-nouveautes')) === NOTES_VERSION, 'nouveautés marquées comme vues sur cet appareil');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'rien n\'est écrit dans le compte');
  await page.reload();
  await waitApp(page); await page.waitForTimeout(1200);
  check(await page.locator('#panel-bg').isHidden(), 'pas de nouveautés à la réouverture');
  await reglages(page, 'apropos');
  await page.click('[data-act="news"]');
  await until(page, () => !document.getElementById('panel-bg').hidden, null, '« À propos de cette mise à jour » rouvre les nouveautés');
  noErr(errors);
  await ctx.close();
}

// Apparence (propre à l'appareil) : thème, noir absolu, taille du texte, effets réduits.
async function scenarioApparence(cfg, fx, tag) {
  const { ctx, page, errors } = await open(cfg, fx.docs, { date: fx.expect._date });
  await waitApp(page);
  const attr = n => page.evaluate(n => document.documentElement.getAttribute(n), n);
  const bgc = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await reglages(page, 'apparence');
  await page.click('[data-act="theme"][data-t="sombre"]');
  await until(page, () => document.documentElement.getAttribute('data-scheme') === 'dark', null, 'thème sombre appliqué'); // patch 14 : en fondu
  await page.click('#noir-toggle');
  await until(page, () => document.documentElement.getAttribute('data-noir') === '' && getComputedStyle(document.body).backgroundColor === 'rgb(0, 0, 0)', null, 'noir absolu : fond noir pur');
  await page.screenshot({ path: join(OUT, tag + '-noir.png'), fullPage: true });
  await page.click('[data-act="theme"][data-t="clair"]');
  await until(page, () => document.documentElement.getAttribute('data-scheme') === 'light', null, 'thème clair appliqué'); check(await bgc() !== 'rgb(0, 0, 0)', 'thème clair : le noir absolu ne s\'applique pas');
  const fs0 = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  await page.click('[data-act="texte"][data-t="grand"]'); await until(page, () => document.documentElement.getAttribute('data-texte') === 'grand', null, 'grand texte appliqué');
  const fs1 = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  check(fs1 > fs0, 'grand texte (' + fs0 + ' → ' + fs1 + ' px)');
  await page.click('#effets-toggle');
  await until(page, () => document.documentElement.getAttribute('data-effets') === 'reduits', null, 'effets réduits');
  const ls = await page.evaluate(() => [localStorage.getItem('pf-theme'), localStorage.getItem('pf-noir'), localStorage.getItem('pf-texte'), localStorage.getItem('pf-effets')].join());
  check(ls === 'clair,1,grand,reduits', 'apparence gardée sur cet appareil (' + ls + ')');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'apparence : rien n\'est écrit dans le compte');
  await page.reload();
  await waitApp(page);
  check(await attr('data-scheme') === 'light' && await attr('data-texte') === 'grand' && await attr('data-noir') === '', 'apparence retrouvée après rechargement');
  // Couleur d'accentuation : enregistrée dans le compte (la même sur tous les appareils), appliquée tout de suite
  await reglages(page, 'apparence');
  const btnBg = () => page.locator('#ctx .back').evaluate(e => getComputedStyle(e).color); // le bouton « Réglages » prend la couleur d'accentuation
  const bg0 = await btnBg();
  await page.click('[data-act="accent"][data-a="violet"]');
  await until(page, () => document.documentElement.getAttribute('data-accent') === 'violet', null, 'couleur d\'accentuation appliquée tout de suite');
  check(await btnBg() !== bg0, 'bouton de retour à la couleur d\'accentuation');
  await until(page, () => window.__PFLOW_DB__.dump()['users/uid-test/meta/settings'].accent === 'violet', null, 'couleur d\'accentuation enregistrée dans le compte');
  const S1 = (await dump(page))['users/uid-test/meta/settings'], S0 = fx.docs['users/uid-test/meta/settings'];
  check(S1.pro === S0.pro && S1.taux['2026'] === S0.taux['2026'] && S1.createdAt === S0.createdAt && JSON.stringify(S1.couleurs) === JSON.stringify(S0.couleurs), 'les autres réglages sont intacts');
  await until(page, () => localStorage.getItem('pf-accent') === 'violet', null, 'couleur gardée pour l\'ouverture suivante');
  await page.click('[data-act="accent"][data-a="bleu"]');
  await until(page, () => window.__PFLOW_DB__.dump()['users/uid-test/meta/settings'].accent === 'bleu' && !document.documentElement.hasAttribute('data-accent'), null, 'retour au bleu');
  noErr(errors);
  await ctx.close();
}

// Navigation : barre en pilule, sous-pages des Réglages, glisser pour changer de mois.
async function scenarioNavigation(cfg, fx, tag) {
  const { ctx, page, errors } = await open(cfg, fx.docs, { date: fx.expect._date });
  await waitApp(page);
  if (cfg.isMobile && cfg.viewport.width < 900) {
    // Glisser vers la gauche → mois suivant ; vers la droite → mois précédent
    const swipe = async (dx, lent) => page.evaluate(async ([dx, lent]) => {
      const h = document.getElementById('v-mois'), r = h.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 200;
      const ev = (t, cx) => h.dispatchEvent(new PointerEvent(t, { pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: cx, clientY: y, bubbles: true }));
      ev('pointerdown', x); for (let i = 1; i <= 6; i++) { if (lent) await new Promise(r => setTimeout(r, 40)); ev('pointermove', x + dx * i / 6); } ev('pointerup', x + dx);
    }, [dx, !!lent]);
    await swipe(-160);
    await until(page, () => document.querySelector('#ctx h1').textContent === 'Avril 2026', null, 'glisser à gauche : mois suivant');
    await swipe(160); await swipe(160);
    await until(page, () => document.querySelector('#ctx h1').textContent === 'Février 2026', null, 'glisser à droite : mois précédent');
    await swipe(30, true);
    await page.waitForTimeout(200);
    check(await page.locator('#ctx h1').innerText() === 'Février 2026', 'petit glissement : rien ne change');
    check(await page.evaluate(() => { const g = document.querySelector('#v-mois .month-grid'); return !g.style.transform && !g.style.opacity; }), 'petit glissement : le mois revient à sa place');
    await swipe(-60); await until(page, () => document.querySelector('#ctx h1').textContent === 'Mars 2026' && !document.querySelector('#v-mois .month-grid').style.transform, null, 'geste vif et court : mois suivant'); await swipe(60);
    await until(page, () => document.querySelector('#ctx h1').textContent === 'Février 2026', null, 'geste vif et court : retour');
    check(await page.locator('.tabbar .fab').isVisible(), 'bouton + au centre de la barre');
    await reglages(page);
    await until(page, () => getComputedStyle(document.querySelector('.tabbar .fab')).opacity === '0', null, 'bouton + masqué dans Réglages');
  }
  // Haut de l'écran : pas de barre opaque, titre (et nuage sur téléphone) dans des pilules en verre.
  const topInfo = await page.evaluate(() => {
    const cs = getComputedStyle(document.querySelector('.top'));
    return { bg: cs.backgroundColor, pe: cs.pointerEvents, pillTop: document.querySelector('#ctx .pill').getBoundingClientRect().top,
      sync: getComputedStyle(document.querySelector('.top .sync')).display !== 'none' };
  });
  check(topInfo.bg === 'rgba(0, 0, 0, 0)' && topInfo.pe === 'none', 'barre du haut transparente, elle laisse passer les touchers');
  check(topInfo.sync === (cfg.viewport.width < 900), 'nuage de synchronisation en pilule (téléphone) ou dans la colonne (PC)');
  // Android 15+ : la page passe sous la barre d'état, dont la hauteur arrive dans --sat.
  await page.evaluate(() => document.documentElement.style.setProperty('--sat', '30px'));
  const pillTop2 = await page.evaluate(() => document.querySelector('#ctx .pill').getBoundingClientRect().top);
  check(Math.round(pillTop2 - topInfo.pillTop) === 30, 'pilules sous la barre d\'état (--sat)');
  await page.evaluate(() => document.documentElement.style.removeProperty('--sat'));
  if (await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 300)) {
    await page.evaluate(() => window.scrollTo(0, 260));
    await until(page, () => document.querySelector('.top').classList.contains('scrolled'), null, 'fondu en haut quand le contenu passe dessous');
    await page.evaluate(() => window.scrollTo(0, 0));
    await until(page, () => !document.querySelector('.top').classList.contains('scrolled'), null, 'pas de fondu en haut de la page');
  }
  await reglages(page, 'partage');
  check(await page.locator('#share-apk').isVisible(), 'Partager Pofly : liens affichés');
  check(await page.locator('#ctx .back.pill').isVisible(), 'sous-page : bouton retour en pilule');
  await page.click('[data-act="sub-back"]');
  await until(page, () => !document.getElementById('set-home').hidden, null, 'retour à la liste des réglages');
  noErr(errors);
  await ctx.close();
}

// Refaire la configuration : ajoute sans rien supprimer ni changer ce qui n'est pas touché.
async function scenarioRefaireConfig(cfg, fx, tag) {
  const { ctx, page, errors } = await open(cfg, fx.docs, { date: fx.expect._date });
  await waitApp(page);
  await reglages(page, 'compte');
  await page.click('[data-act="redo-setup"]');
  await until(page, () => !document.getElementById('s-onboard').hidden, null, 'configuration rouverte');
  check(await page.locator('#o-profile [data-pro="1"][aria-pressed="true"]').count() === 1, 'profil actuel prérempli (auto-entrepreneur)');
  await page.click('#ob-skip'); // profil inchangé
  await page.click('#ob-skip'); // revenus
  check((await page.locator('#ob-step').innerText()).includes('Déjà notés'), 'charges fixes déjà notées rappelées');
  await page.click('#ob-step [data-ob="add"][data-l="Internet"]');
  await page.fill('#ob-step .ob-row [data-f="amount"]', '30');
  await page.click('#ob-next');
  for (let i = 0; i < 3; i++) await page.click(i === 2 ? '#ob-next' : '#ob-skip'); // compte, épargne, sauvegarde
  await until(page, () => !document.getElementById('app').hidden, null, 'retour à l\'appli');
  await until(page, () => Object.values(window.__PFLOW_DB__.dump()).some(v => v.label === 'Internet' && v.amount === 30 && v.start === '2026-03' && v.end === null), null, 'charge ajoutée');
  const db = await dump(page), S0 = fx.docs['users/uid-test/meta/settings'], S1 = db['users/uid-test/meta/settings'];
  check(S1.pro === true && S1.taux['2026'] === 21.2 && S1.periodicite === S0.periodicite && S1.createdAt === S0.createdAt, 'réglages inchangés');
  for (const [path, d] of Object.entries(fx.docs)) check(path in db && Object.keys(d).every(f => f in db[path]), 'rien de supprimé : ' + path);
  noErr(errors);
  await ctx.close();
}

// ---------- patch 3 ----------
// Solde du compte courant, « déjà passée ? », calendriers maison, jour des fixes, URSSAF retenue par libellé,
// suppression d'un fixe avec historique, « Annuler », comptes d'épargne, mois à venir. Jeu de données 0.1.3.
async function scenarioPatch3(cfg, fx, tag) {
  const E = fx.expect, U = 'users/uid-test/';
  const { ctx, page, errors } = await open(cfg, fx.docs, { date: E._date });
  await waitApp(page);
  const sub = () => page.locator('#hero-sub').innerText().then(clean);
  const sheetOpen = () => until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout ouverte');
  const sheetClosed = () => until(page, () => document.getElementById('sheet-bg').hidden, null, 'fenêtre fermée');
  const natives = () => page.evaluate(() => document.querySelectorAll('select, input[type="date"], input[type="month"], input[type="color"], datalist').length);

  // 1. Gros chiffre : prévu sur le compte le 31, aujourd'hui, point le plus bas
  check(clean(await page.locator('#hero-label').innerText()) === 'Prévusurtoncomptele31mars', 'gros chiffre : « Prévu sur ton compte le 31 mars »');
  check(await hero(page) === eur(E.mars.compte), 'prévu le 31 = ' + eur(E.mars.compte));
  let sb = await sub();
  // Patch 4 (retour sur l'APK 65) : le solde noté porte sa date. Patch 5 : une seule ligne « Solde du 10 mars : X € · Mettre à jour » ;
  // plus de « Prévu aujourd'hui » ni de « Tu peux encore dépenser » (carte Fin du mois), point le plus bas seulement s'il passe sous 0.
  check(sb === 'Soldedu10mars:' + eur(1250) + '·Mettreàjour', 'une seule ligne : « Solde du 10 mars : ' + eur(1250) + ' · Mettre à jour » (' + sb.slice(0, 120) + ')');
  check(clean(await page.locator('#hero-sub [data-act="solde-open"]').innerText()) === 'Mettreàjour', 'lien « Mettre à jour »');
  check(E.compte.bas < 0 ? sb.includes('Pointleplusbas') : !sb.includes('Pointleplusbas'), 'point le plus bas seulement en alerte (' + eur(E.compte.bas) + ')');
  check((L => L.includes('Reste'))(await page.locator('#legend').innerText()), 'le reste du mois reste dans la cascade');
  await page.screenshot({ path: join(OUT, tag + '-compte.png'), fullPage: true });

  // 2. Petites explications de la cascade
  await page.click('#legend [data-act="info"][data-k="urssaf"]');
  await until(page, () => { const p = document.querySelector('#legend .cexp'); return !!p && p.textContent.length > 20; }, null, 'ⓘ URSSAF : explication affichée');
  await page.click('#legend [data-act="info"][data-k="urssaf"]');
  await until(page, () => !document.querySelector('#legend .cexp'), null, 'ⓘ : un second toucher referme');

  // 3. Calendrier du mois (pilule du mois) : pastilles, bulle du jour, + à cette date
  await page.click('#ctx .mtitle');
  await until(page, () => !!document.querySelector('.pop .cal-d[data-d="20"]'), null, 'calendrier du mois ouvert');
  check(await page.locator('.pop .cal-d[data-d="20"] .cdot').count() > 0, 'pastille le 20 (Assurance habitation, jour du fixe)');
  check(await page.locator('.pop .cal-d[data-d="5"] .cdot.d-fix').count() > 0, 'pastille « fixe » le 5 (Loyer)');
  await page.click('.pop .cal-d[data-d="20"]');
  await until(page, () => { const b = document.querySelector('.day-bubble'); return !!b && b.textContent.includes('Assurance habitation'); }, null, 'bulle du 20 : Assurance habitation');
  await page.screenshot({ path: join(OUT, tag + '-calendrier-mois.png') });
  await page.keyboard.press('Escape');
  await until(page, () => !document.querySelector('.pop'), null, 'Échap referme le calendrier');
  check(await page.locator('#sheet-bg').isHidden(), 'Échap n\'ouvre ni ne ferme rien d\'autre');

  // 4. Noter un nouveau solde : signe −, historique, puis reposer la question pour « pas encore passée »
  await page.click('[data-act="solde-open"]');
  await until(page, () => !document.getElementById('panel-bg').hidden && document.getElementById('panel-title').textContent.includes('compte en banque'), null, 'fenêtre « Mon compte en banque »');
  check(await page.locator('#panel-body .row.static').count() === E.nb.soldes, 'historique des soldes notés (' + E.nb.soldes + ')');
  await page.click('[data-act="sd-sign"][data-n="1"]');
  await page.fill('#sd-amount', '75,5');
  await page.click('[data-act="sd-save"]');
  await until(page, p => Object.entries(window.__PFLOW_DB__.dump()).some(([k, v]) => k.startsWith(p) && v.montant === -75.5 && v.date === '2026-03-15'), U + 'soldes/', 'solde à découvert enregistré (−75,50 € le 15 mars)');
  await until(page, () => !document.getElementById('panel-bg').hidden && document.getElementById('panel-title').textContent.includes('passées'), null, 'question reposée pour l\'opération « pas encore passée »');
  check((await page.locator('#panel-body').innerText()).includes('Remboursement'), 'question : Remboursement du 10 mars');
  await page.locator('#panel-body .pt-row [data-act="pt"][data-v="1"]').click();
  await until(page, k => (window.__PFLOW_DB__.dump()[k] || {}).passee === true, U + 'pointages/e3', '« Oui » : opération marquée passée');
  await page.click('#panel-close');
  // 1 250 → nouveau solde −75,50 le 15 ; ensuite −50 (18), −180 (20), +100 (25) : −205,50 le 31
  await waitHero(page, -205.5, 'prévu le 31 recalculé depuis le nouveau solde');
  sb = await sub();
  check(sb.includes('découvert'), 'compte à découvert signalé');
  check(await page.locator('#hero-amount.neg').count() === 1, 'gros chiffre en rouge quand le compte est prévu sous 0');
  let db = await dump(page);
  for (const [path, d] of Object.entries(fx.docs)) if (path.includes('/soldes/')) check(JSON.stringify(db[path]) === JSON.stringify(d), 'ancien solde intact : ' + path);

  // 5. Opération datée avant le dernier solde : « Elle était déjà passée ? » → Non, pas encore
  await page.locator('[data-act="add"]:visible').click(); await sheetOpen();
  check(await natives() === 0, 'aucune liste, date ou couleur native dans la fenêtre d\'ajout');
  await page.click('#f-when');
  await until(page, () => !!document.querySelector('.pop .cal-d[data-d="12"]'), null, 'calendrier maison de la date');
  await page.click('.pop .cal-d[data-d="12"]');
  check(await page.inputValue('#f-date') === '2026-03-12', 'date choisie au calendrier (12 mars)');
  await page.fill('#f-amount', '10'); await page.fill('#f-label', 'Pain'); await page.click('#f-save');
  await until(page, () => !document.getElementById('panel-bg').hidden && document.getElementById('panel-title').textContent.includes('Déjà passée'), null, 'question « Déjà passée sur ton compte ? »');
  await page.locator('#panel-body [data-act="pt"][data-v="0"]').click();
  await until(page, () => { const d = window.__PFLOW_DB__.dump(); const e = Object.entries(d).find(([k, v]) => k.includes('/entries/') && v.label === 'Pain'); return e && (d['users/uid-test/pointages/' + e[0].split('/').pop()] || {}).passee === false; }, null, '« Non, pas encore » rangé à part (pointages), pas dans l\'opération');
  db = await dump(page);
  const pain = Object.entries(db).find(([k, v]) => k.includes('/entries/') && v.label === 'Pain');
  check(pain && Object.keys(pain[1]).sort().join() === 'amount,createdAt,date,label,month,type,urssaf', 'l\'opération n\'a que les champs habituels');
  await waitHero(page, -215.5, '« pas encore passée » : retirée du prévu');

  // 6. URSSAF retenue par libellé
  await page.click('[data-act="add-type"][data-type="revenu"]'); await sheetOpen();
  await page.fill('#f-label', 'Remboursement'); await page.waitForTimeout(150);
  check(!(await page.isChecked('#f-urssaf')), 'libellé déjà utilisé sans URSSAF : case décochée');
  await page.fill('#f-label', 'Facture client A'); await page.waitForTimeout(150);
  check(await page.isChecked('#f-urssaf'), 'libellé déjà utilisé avec URSSAF : case cochée');
  await page.fill('#f-label', 'Tout nouveau client'); await page.waitForTimeout(150);
  check(await page.isChecked('#f-urssaf'), 'libellé jamais utilisé : cochée d\'office');
  await page.click('#sheet-close'); await sheetClosed();

  // 7. Fixe avec un jour : rangé à part (jours), jamais dans recurring
  await page.locator('[data-act="add"]:visible').click(); await sheetOpen();
  await page.click('#freq-seg [data-f="mois"]');
  check((await page.locator('#f-when-label').innerText()).includes('partir'), 'fixe : « À partir de »');
  await page.click('#f-when');
  await until(page, () => !!document.querySelector('.pop .cal-d[data-d="9"]'), null, 'calendrier du fixe');
  await page.click('.pop .cal-d[data-d="9"]');
  check((await page.locator('#f-when-txt').innerText()).includes('9 mars 2026'), 'jour du fixe affiché (9 mars 2026)');
  check(await page.locator('#f-preview').isHidden(), 'fixe mensuel : pas de phrase en double (la fréquence et la date sont déjà affichées)');
  await page.click('#freq-seg [data-f="trimestre"]');
  check((await page.locator('#f-preview').innerText()).includes('Tombe en mars, juin, sept. et déc.'), 'fixe trimestriel : seulement les mois où il tombe');
  await page.click('#freq-seg [data-f="mois"]');
  await page.fill('#f-amount', '15'); await page.fill('#f-label', 'Cantine'); await page.click('#f-save');
  await until(page, () => Object.values(window.__PFLOW_DB__.dump()).some(v => v.label === 'Cantine' && v.start === '2026-03'), null, 'fixe enregistré');
  db = await dump(page);
  const cant = Object.entries(db).find(([k, v]) => k.includes('/recurring/') && v.label === 'Cantine');
  check(cant && !('jour' in cant[1]) && Object.keys(cant[1]).sort().join() === 'amount,createdAt,end,label,start,type,urssaf', 'recurring : seulement les champs habituels');
  check(cant && (db[U + 'jours/' + cant[0].split('/').pop()] || {}).jour === 9, 'jour du fixe rangé à part (jours/{id} = 9)');

  // 8. Fixe commencé avant ce mois : « Arrêter » en principal, « Supprimer aussi des mois passés »
  await page.locator('[data-act="view"][data-view="fixes"]:visible').click();
  await until(page, () => !document.getElementById('v-fixes').hidden, null, 'vue Fixes');
  await page.locator('#fix-list .row', { hasText: 'Loyer' }).click(); await sheetOpen();
  check(await page.locator('#f-stop.lead:visible').count() === 1, '« Arrêter après… » en bouton principal');
  check((await page.locator('#f-delete').innerText()).includes('mois passés'), '« Supprimer aussi des mois passés »');
  check(await page.locator('#f-hint:visible').count() === 0 || !(await page.locator('#f-hint').innerText()).includes('Ce changement compte'), 'pas de phrase « Ce changement compte… » sans changement');
  await page.click('#sheet-close'); await sheetClosed();

  // 8a. Couleurs : Fixes, Épargne et Autres revenus réglables ; une couleur déjà prise est bloquée
  await reglages(page, 'apparence');
  for (const k of ['autres', 'fixes', 'ep']) {
    check(await page.locator('#colors [data-act="color-open"][data-k="' + k + '"]').count() === 1, 'couleur réglable : ' + k);
    check(await page.locator('#colors [data-k="' + k + '"] i.sw').evaluate(e => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)'), 'carré de couleur visible : ' + k);
  }
  await page.click('#colors [data-act="color-open"][data-k="fixes"]');
  const gris = page.locator('#colors [data-act="color-set"][data-k="fixes"][data-c="#6a7d90"]');
  check(await gris.isDisabled() && (await gris.getAttribute('aria-label')).includes('Dépenses'), 'gris déjà pris par « Dépenses » : bloqué pour Fixes');
  const w8 = await page.evaluate(() => window.__PFLOW_DB__.writes());
  // Patch 4 : le bouton est réactivé à la main pour vérifier que l'appli refuse elle-même (un clic sur un bouton désactivé ne fait rien).
  await page.evaluate(() => { const b = document.querySelector('#colors [data-act="color-set"][data-k="fixes"][data-c="#6a7d90"]'); b.disabled = false; b.click(); });
  await page.waitForTimeout(300);
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === w8, 'couleur prise : rien n\'est enregistré');
  await page.click('#colors [data-act="color-set"][data-k="fixes"][data-c="#d9488f"]');
  await until(page, () => ((window.__PFLOW_DB__.dump()['users/uid-test/meta/settings'].couleurs) || {}).fixes === '#d9488f', null, 'couleur des fixes enregistrée (rose)');
  check(JSON.stringify((await dump(page))['users/uid-test/meta/settings'].couleurs.reste) === JSON.stringify(fx.docs['users/uid-test/meta/settings'].couleurs.reste), 'les autres couleurs ne changent pas');
  await page.locator('[data-act="view"][data-view="fixes"]:visible').click();
  await until(page, () => !document.getElementById('v-fixes').hidden, null, 'retour à la vue Fixes');

  // 8b. Changer seulement le jour d'un fixe : jours/{id} mis à jour en fusion (champ inconnu gardé), le fixe ne bouge pas
  await page.locator('#fix-list .row', { hasText: 'Aide' }).click(); await sheetOpen();
  await page.click('#f-when');
  await until(page, () => !!document.querySelector('.pop .cal-d[data-d="26"]'), null, 'calendrier du fixe Aide');
  check((await page.locator('.pop .cal-title').innerText()).includes('Janvier 2026'), 'calendrier ouvert sur le mois de départ du fixe');
  await page.click('.pop .cal-d[data-d="26"]');
  check(!(await page.locator('#f-hint').innerText()).includes('départ passe'), 'même mois de départ : pas d\'avertissement');
  await page.click('#f-save');
  await until(page, k => (window.__PFLOW_DB__.dump()[k] || {}).jour === 26, U + 'jours/r3', 'jour du fixe changé (26)');
  db = await dump(page);
  check(db[U + 'jours/r3'].champFutur === 'jour à conserver' && db[U + 'jours/r3'].createdAt === fx.docs[U + 'jours/r3'].createdAt, 'jours/r3 : champ inconnu et date de création gardés');
  check(JSON.stringify(db[U + 'recurring/r3']) === JSON.stringify(fx.docs[U + 'recurring/r3']), 'le fixe lui-même n\'a pas changé');
  // Choisir un jour d'un autre mois change le départ : avertissement avant d'enregistrer
  await page.locator('#fix-list .row', { hasText: 'Aide' }).click(); await sheetOpen();
  await page.click('#f-when');
  await until(page, () => !!document.querySelector('.pop [data-c="today"]'), null, 'calendrier rouvert');
  await page.click('.pop [data-c="today"]');
  await until(page, () => document.getElementById('f-hint').textContent.includes('départ passe de janvier 2026 à mars 2026'), null, 'avertissement : le départ change et les mois d\'avant ne compteront plus');
  await page.click('#sheet-close'); await sheetClosed();
  check(JSON.stringify((await dump(page))[U + 'recurring/r3']) === JSON.stringify(fx.docs[U + 'recurring/r3']), 'fermer sans enregistrer : rien ne change');

  // 9. Supprimer puis « Annuler » : remis à l'identique (champs inconnus compris)
  await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  await page.locator('#lists .row', { hasText: 'Courses' }).click(); await sheetOpen();
  await page.click('#f-delete'); await page.click('#f-delete');
  await until(page, k => !(k in window.__PFLOW_DB__.dump()), U + 'entries/e2', 'opération supprimée');
  await until(page, () => !!document.querySelector('#toast:not([hidden]) .toast-undo'), null, 'message avec « Annuler »');
  await page.click('#toast .toast-undo');
  await until(page, ([k, v]) => JSON.stringify(window.__PFLOW_DB__.dump()[k]) === v, [U + 'entries/e2', JSON.stringify(fx.docs[U + 'entries/e2'])], '« Annuler » : opération remise à l\'identique');

  // 10. Épargne : choix du compte, nouveau compte avec ce qu'il y a déjà dessus, total et explication
  // Patch 5 : l'explication du total dans un ⓘ ; le total n'est plus répété sous « Épargne du mois ».
  check(!(await page.locator('#ep-card').innerText()).includes('fin du mois'), 'carte Épargne : explication repliée dans un ⓘ');
  await page.click('#ep-card [data-act="info"][data-k="ep-card"]');
  await until(page, () => { const p = document.querySelector('#ep-card .cexp'); return !!p && p.textContent.includes('fin du mois'); }, null, 'ⓘ de la carte Épargne : explication du total');
  check(!clean(await page.locator('#lists').innerText()).includes('Totalsurtescomptes'), 'plus de « Total sur tes comptes » répété sous l\'épargne du mois');
  await page.click('[data-act="add-type"][data-type="epargne"]'); await sheetOpen();
  check(await page.locator('#f-accounts [data-acc="LDDS"]').count() === 1 && await page.locator('#f-accounts [data-acc="Livret A"]').count() === 1, 'comptes existants proposés en pilules');
  await page.click('#f-accounts [data-acc="LDDS"]');
  check(await page.inputValue('#f-label') === 'LDDS' && await page.locator('#f-epstart-field').isHidden(), 'compte existant choisi (pas de solde de départ demandé)');
  await page.click('#f-accounts [data-acc=""]');
  await page.fill('#f-label', 'Livret jeune'); await page.dispatchEvent('#f-label', 'input');
  await until(page, () => !document.getElementById('f-epstart-field').hidden, null, 'nouveau compte : « Combien as-tu déjà dessus ? »');
  await page.fill('#f-epstart', '100'); await page.fill('#f-amount', '20'); await page.click('#f-save');
  await answerPassed(page, true);
  await until(page, () => Object.values(window.__PFLOW_DB__.dump()).filter(v => v.label === 'Livret jeune').length === 2, null, 'nouveau compte : solde de départ et dépôt enregistrés');
  db = await dump(page);
  const lj = Object.values(db).filter(v => v.label === 'Livret jeune');
  const sol = lj.find(v => v.op === 'solde'), dep = lj.find(v => v.op === 'depot');
  check(sol && dep && sol.amount === 100 && dep.amount === 20 && sol.date === dep.date && sol.createdAt < dep.createdAt, 'solde de départ noté avant le dépôt');
  await until(page, () => document.getElementById('ep-card').innerText.includes('Livret jeune'), null, 'nouveau compte dans la carte Épargne');
  check(clean(await page.locator('#ep-card .row', { hasText: 'Livret jeune' }).innerText()).includes(eur(120)), 'Livret jeune = 120 € (100 déjà dessus + 20)');

  // 10b. Interrupteur du gros chiffre : « Reste du mois » sans compter le solde, puis retour
  await until(page, () => !document.getElementById('hero-mode').hidden, null, 'interrupteur « Sur mon compte / Reste du mois » affiché');
  await page.click('#hero-mode [data-act="hero-mode"][data-v="reste"]');
  await until(page, () => document.getElementById('hero-label').textContent === 'Reste du mois', null, 'interrupteur : « Reste du mois »');
  await until(page, () => { const r = document.querySelector('#legend .tot'), c = t => t.replace(/[\s\u00a0\u202f]/g, '').replace(/−/g, '-');
    return c(document.getElementById('hero-amount').textContent) === (r.querySelector('dt').textContent.includes('manque') ? '-' : '') + c(r.querySelector('dd').textContent); }, null, 'le gros chiffre redevient le reste du mois');
  check(await page.evaluate(() => localStorage.getItem('pf-vue-compte')) === '0', 'choix gardé sur cet appareil');
  await page.click('#hero-mode [data-act="hero-mode"][data-v="compte"]');
  await until(page, () => document.getElementById('hero-label').textContent.includes('Prévu sur ton compte'), null, 'interrupteur : retour à « Prévu sur ton compte »');

  // 11. Année : total épargné par mois ; choix de l'année ; mois à venir en prévision
  await page.locator('[data-act="view"][data-view="annee"]:visible').click();
  await until(page, () => !document.getElementById('v-annee').hidden && document.querySelector('#v-annee table') && document.querySelector('#v-annee table').innerText.includes('total'), null, 'Année : colonne Épargne (total)');
  if (cfg.viewport.width < 600) check(await page.locator('#y-table').evaluate(e => e.scrollWidth <= e.clientWidth + 1), 'tableau de l\'année entier sur téléphone (rien de coupé)');
  await page.click('#ctx [data-act="year-pick"]');
  await until(page, () => !!document.querySelector('.pop [data-y="2025"]'), null, 'choix de l\'année ouvert');
  await page.click('.pop .cal-m[data-y="2025"]');
  await until(page, () => document.querySelector('#ctx h1').textContent.trim() === '2025', null, 'année 2025 choisie');
  await page.click('#ctx [data-act="year-pick"]'); await page.click('.pop .link[data-y]');
  await until(page, () => document.querySelector('#ctx h1').textContent.trim() === '2026', null, '« Cette année » : retour en 2026');
  await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  await page.click('[data-act="next-month"]');
  // Patch 5 : le gros chiffre suit l'interrupteur aussi pour un mois à venir.
  await until(page, () => document.getElementById('hero-label').textContent.replace(/\s/g, ' ') === 'Prévu sur ton compte le 30 avril' && document.getElementById('hero-amount').classList.contains('fut'), null, 'mois à venir : « Prévu sur ton compte le 30 avril », en gris');
  await page.click('#hero-mode [data-act="hero-mode"][data-v="reste"]');
  await until(page, () => document.getElementById('hero-label').textContent.includes('Prévu pour avril') && document.getElementById('hero-amount').classList.contains('fut'), null, 'mois à venir, « Reste du mois » : « Prévu pour avril », en gris');
  await page.click('#hero-mode [data-act="hero-mode"][data-v="compte"]');
  check(await natives() === 0, 'aucune fenêtre native dans la page');
  await page.screenshot({ path: join(OUT, tag + '-avril.png'), fullPage: true });

  // Tout ce qui existait est encore là (sauf ce qu'on a supprimé puis remis)
  db = await dump(page);
  for (const [path, d] of Object.entries(fx.docs)) {
    check(path in db, 'document toujours présent : ' + path);
    if (path in db) for (const f of Object.keys(d)) check(f in db[path], 'champ « ' + f + ' » toujours présent dans ' + path);
  }
  noErr(errors);
  await ctx.close();
}

// ---------- patch 4 : URSSAF payée, objectif de fin de mois, épargne possible (jeu 0.1.4) ----------
const EUR0T = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const eur0 = n => clean(EUR0T.format(Math.round(n)));
async function scenarioPatch4(cfg, fx, tag) {
  const E = fx.expect, P = E.patch4, U = 'users/uid-test/', ST = U + 'meta/settings';
  let { ctx, page, errors } = await open(cfg, fx.docs, { date: E._date });
  await waitApp(page);
  const fin = () => page.locator('#fin-card').innerText().then(clean);
  const panelOpen = t => until(page, x => !document.getElementById('panel-bg').hidden && document.getElementById('panel-title').textContent.includes(x), t, 'fenêtre « ' + t + ' »');
  const cas = async () => Object.fromEntries((await legend(page)).map(([k, v]) => [k.replace(/\s*\(.*\)/, ''), clean(v)]));
  const urssafNote = () => page.locator('#legend > div', { hasText: 'URSSAF' }).first().locator('small').innerText().catch(() => '');
  const urssafIs = (v, label) => until(page, x => { const r = Array.from(document.querySelectorAll('#legend > div')).find(d => d.textContent.includes('URSSAF')); return !!r && r.querySelector('dd').textContent.replace(/[\s  ]/g, '') === x; }, eur(v), label);

  // 1. Février : l'URSSAF payée (110 €) remplace l'estimation (106 €) dans la cascade, avec la mention « montant réel »
  await page.click('[data-act="prev-month"]');
  await until(page, () => document.querySelector('#ctx h1').textContent.includes('Février'), null, 'février affiché');
  let L = await cas();
  check(L['URSSAF'] === eur(P.fevrierReel), 'février : URSSAF = montant réel payé ' + eur(P.fevrierReel) + ' (' + L['URSSAF'] + ')');
  check((await urssafNote()) === 'montant réel', 'février : mention « montant réel »');
  await page.click('#legend [data-act="info"][data-k="urssaf"]');
  await until(page, v => { const p = document.querySelector('#legend .cexp'); return !!p && p.textContent.includes('réellement payé') && p.textContent.replace(/[\s  ]/g, '').includes(v); }, eur(P.fevrierEstime), 'ⓘ URSSAF : montant payé, estimation de ' + eur(P.fevrierEstime));
  await page.click('[data-act="urssaf-toggle"]');
  await until(page, () => document.getElementById('urssaf-line').textContent.includes('Payée le 12'), null, 'ligne URSSAF de février : « payée le 12 mars »');
  check(clean(await page.locator('#uc-info').innerText()).includes('estimation:' + eur(P.fevrierEstime)), 'carte URSSAF : montant réel et estimation');
  // Modifier le paiement : la date, la création et un champ ajouté par une version plus récente sont gardés
  await page.click('#uc-info [data-act="up-open"]');
  await panelOpen('URSSAF de février');
  check(await page.inputValue('#up-amount') === '110', 'montant payé pré-rempli (110)');
  await page.fill('#up-amount', '115'); await page.click('[data-act="up-save"]');
  await until(page, k => (window.__PFLOW_DB__.dump()[k] || {}).montant === 115, U + 'urssaf/2026-02', 'paiement modifié (115 €)');
  let db = await dump(page);
  const pf = db[U + 'urssaf/2026-02'];
  check(pf.champFutur === 'paiement à conserver' && pf.date === '2026-03-12' && pf.createdAt === fx.docs[U + 'urssaf/2026-02'].createdAt, 'paiement modifié : date, création et champ inconnu gardés');
  // Retirer le paiement (confirmation en deux temps) puis « Annuler » : remis à l'identique
  await page.click('#uc-info [data-act="up-open"]'); await panelOpen('URSSAF de février');
  await page.click('[data-act="up-del"]');
  check(await page.locator('[data-act="up-del"].armed').count() === 1, 'retirer le paiement : confirmation demandée');
  await page.click('[data-act="up-del"]');
  await until(page, k => !(k in window.__PFLOW_DB__.dump()), U + 'urssaf/2026-02', 'paiement retiré');
  await urssafIs(P.fevrierEstime, 'sans paiement : l\'estimation revient (' + eur(P.fevrierEstime) + ')');
  await page.click('#toast .toast-undo');
  await until(page, k => (window.__PFLOW_DB__.dump()[k] || {}).champFutur === 'paiement à conserver', U + 'urssaf/2026-02', '« Annuler » : paiement remis à l\'identique');
  await urssafIs(115, 'paiement remis : 115 € dans la cascade');
  await page.click('[data-act="urssaf-toggle"]');
  await page.click('[data-act="next-month"]');
  await until(page, () => document.querySelector('#ctx h1').textContent.includes('Mars'), null, 'retour en mars');

  // 2. Mars : prévu le 31 avec l'URSSAF de février payée 115 € le 12 ; carte « Fin du mois »
  const end = r2(E.mars.compte - 5), possible = P.epargnePossible - 5; // paiement de février passé de 110 à 115 €
  await waitHero(page, end, 'prévu le 31 mars = ' + eur(end));
  let f = await fin();
  check(f.includes('Objectifdefindemois') && f.includes(eur(P.objectif)) && f.includes('touslesmois'), 'objectif de fin de mois : ' + eur(P.objectif) + ', tous les mois (' + f.slice(0, 120) + ')');
  // Patch 5 : un seul montant, « Disponible d'ici le 31 », puis « Soit ~X € par jour » ; le calcul détaillé dans un ⓘ.
  check(f.includes('Disponibled\'icile31:' + eur0(possible)), 'disponible = ' + eur0(possible) + ' (prévu − objectif − URSSAF de mars due) (' + f.slice(0, 200) + ')');
  const left = 17; // du 15 au 31 mars
  check(f.includes('Soit~' + eur0(possible / left) + 'parjour.Tonobjectifetl\'URSSAFsontdéjàmisàpart.'), '« Soit ~' + eur0(possible / left) + ' par jour », objectif et URSSAF mis à part');
  check(!clean(await page.locator('#hero-sub').innerText()).includes('dépenser'), 'plus de « Tu peux encore dépenser » sous le gros chiffre');
  await page.click('#fin-card [data-act="info"][data-k="fin"]');
  await until(page, v => { const p = document.querySelector('#fin-card .cexp'); return !!p && p.textContent.replace(/[\s  ]/g, '').includes(v); }, 'URSSAFàpayer' + eur(P.dueMars), 'ⓘ Fin du mois : URSSAF de mars mise à part (' + eur(P.dueMars) + ')');
  await page.click('#fin-card .cexp');
  await until(page, () => !document.querySelector('#fin-card .cexp'), null, 'toucher la bulle la ferme');
  await page.screenshot({ path: join(OUT, tag + '-fin-du-mois.png'), fullPage: true });

  // 3. Objectif pour mars seulement, puis retiré : les autres mois et les autres réglages ne bougent pas
  const before = (await dump(page))[ST];
  await page.click('#fin-card [data-act="obj-open"]'); await panelOpen('Objectif de fin de mois');
  check(await page.inputValue('#obj-amount') === '300', 'objectif pré-rempli (300)');
  check(await page.locator('[data-act="obj-scope"][data-v="tous"][aria-pressed="true"]').count() === 1, '« Tous les mois » choisi d\'office');
  await page.click('[data-act="obj-scope"][data-v="mois"]');
  check((await page.locator('#obj-scope-hint').innerText()).includes('mars 2026'), 'explication : seulement mars 2026');
  await page.fill('#obj-amount', '200'); await page.click('[data-act="obj-save"]');
  await until(page, k => ((window.__PFLOW_DB__.dump()[k] || {}).objectifs || {})['2026-03'] === 200, ST, 'objectif de mars seulement enregistré (200 €)');
  db = await dump(page);
  check(db[ST].objectif === 300 && db[ST].objectifs['2026-04'] === 500, 'objectif de tous les mois et celui d\'avril inchangés');
  for (const k of Object.keys(before)) if (k !== 'objectifs') check(JSON.stringify(db[ST][k]) === JSON.stringify(before[k]), 'réglage « ' + k + ' » intact');
  await until(page, () => document.getElementById('fin-card').innerText.includes('seulement en mars'), null, 'carte : « seulement en mars »');
  f = await fin();
  check(f.includes('Disponibled\'icile31:' + eur0(possible + 100)), 'disponible avec 200 € d\'objectif = ' + eur0(possible + 100));
  await page.click('#fin-card [data-act="obj-open"]'); await panelOpen('Objectif de fin de mois');
  check(await page.locator('[data-act="obj-scope"][data-v="mois"][aria-pressed="true"]').count() === 1, 'mois réglé à part : « Seulement mars » choisi');
  await page.click('[data-act="obj-del"]');
  check(await page.locator('[data-act="obj-del"].armed').count() === 1, 'retirer l\'objectif : confirmation demandée');
  await page.click('[data-act="obj-del"]');
  await until(page, k => ((window.__PFLOW_DB__.dump()[k] || {}).objectifs || {})['2026-03'] === null, ST, 'objectif de mars retiré (mars reprend celui de tous les mois)');
  await until(page, () => document.getElementById('fin-card').innerText.includes('tous les mois'), null, 'carte : retour à l\'objectif de tous les mois');
  // Avril : son propre objectif, pas d'épargne proposée pour un mois à venir
  await page.click('[data-act="next-month"]');
  await until(page, () => document.getElementById('fin-card').innerText.includes('seulement en avril'), null, 'avril : objectif réglé à part');
  f = await fin();
  check(f.includes(eur(P.objectifAvril)) && !f.includes('Disponible'), 'avril : ' + eur(P.objectifAvril) + ', pas d\'épargne proposée pour un mois à venir');
  await page.click('[data-act="prev-month"]');
  await until(page, () => document.querySelector('#ctx h1').textContent.includes('Mars'), null, 'retour en mars');

  // 4. « Mettre de côté » : dépôt d'épargne pré-rempli avec le montant proposé
  await until(page, () => !!document.querySelector('#fin-card [data-act="ep-suggest"]'), null, 'bouton « Mettre de côté »');
  await page.click('#fin-card [data-act="ep-suggest"]');
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'épargne ouverte');
  check(await page.inputValue('#f-amount') === String(possible), 'montant pré-rempli (' + possible + ')');
  check(await page.locator('#type-seg [data-type="epargne"][aria-pressed="true"]').count() === 1, 'type « Épargne » choisi');
  await page.click('#f-accounts [data-acc="Livret A"]'); await page.click('#f-save');
  await until(page, n => Object.values(window.__PFLOW_DB__.dump()).some(v => v.op === 'depot' && v.amount === n && v.date === '2026-03-15'), possible, 'dépôt d\'épargne enregistré');
  await until(page, () => document.getElementById('fin-card').innerText.replace(/[\s  ]/g, '').includes('Disponibled\'icile31:0€'), null, 'après le dépôt : plus rien de disponible');
  await waitHero(page, r2(end - possible), 'prévu le 31 après le dépôt');
  check(await page.locator('select, input[type="date"], input[type="month"], input[type="color"], datalist').count() === 0, 'aucune fenêtre native dans la page');
  noErr(errors, 'mars');
  await ctx.close();

  // 5. Payer l'URSSAF de mars avant l'échéance : montant réel dans la cascade, retiré du compte le jour du paiement
  ({ ctx, page, errors } = await open(cfg, fx.docs, { date: E._date }));
  await waitApp(page);
  await page.click('[data-act="urssaf-toggle"]');
  await page.click('#uc-info [data-act="up-open"]'); await panelOpen('URSSAF de mars');
  check(await page.inputValue('#up-amount') === '212', 'montant pré-rempli avec l\'estimation (212)');
  check((await page.locator('#up-date-txt').innerText()).includes('Aujourd'), 'date du paiement : aujourd\'hui (échéance pas encore passée)');
  await page.fill('#up-amount', '220'); await page.click('[data-act="up-save"]');
  await until(page, k => { const d = window.__PFLOW_DB__.dump()[k]; return !!d && d.payee === true && d.montant === 220 && d.date === '2026-03-15'; }, U + 'urssaf/2026-03', 'paiement de mars enregistré (220 € le 15 mars)');
  await urssafIs(220, 'cascade de mars : URSSAF = 220 € (réel)');
  await waitReste(page, r2(E.mars.reste - 8), 'reste de mars avec l\'URSSAF réelle');
  await waitHero(page, r2(E.mars.compte - 220), 'prévu le 31 : URSSAF de mars retirée le 15');
  // Plus d'URSSAF due à la fin du mois : seulement l'objectif. Bas du mois : 1 220 − 220 − 50 − 180 = 770 le 20.
  f = await fin();
  const p2 = Math.floor(Math.min(E.mars.compte - 220 - P.objectif, 770));
  check(f.includes('Disponibled\'icile31:' + eur0(p2)), 'disponible une fois l\'URSSAF payée = ' + eur0(p2) + ' (' + f.slice(0, 200) + ')');
  await page.click('#ctx .mtitle');
  await until(page, () => !!document.querySelector('.pop .cal-d[data-d="15"] .cdot.d-urs'), null, 'calendrier : URSSAF le jour du paiement (15)');
  await page.keyboard.press('Escape');
  noErr(errors, 'paiement de mars');
  await ctx.close();

  // 6. Après l'échéance : « URSSAF de mars payée ? » (Pas encore, puis Oui à la date de l'échéance)
  ({ ctx, page, errors } = await open(cfg, fx.docs, { date: '2026-05-02' }));
  await waitApp(page);
  await until(page, () => !document.getElementById('urs-ask').hidden && document.getElementById('urs-ask').innerText.includes('Celle de mars'), null, '« Celle de mars est payée ? » proposée après l\'échéance, dans le bloc URSSAF');
  check(clean(await page.locator('#urs-ask').innerText()).includes('Celledemars(' + eur(P.dueMars) + ')estpayée?'), 'question : « Celle de mars (' + eur(P.dueMars) + ') est payée ? »');
  await page.screenshot({ path: join(OUT, tag + '-urssaf-payee.png'), fullPage: true });
  await page.click('#urs-ask [data-act="up-later"]');
  await until(page, k => (window.__PFLOW_DB__.dump()[k] || {}).payee === false, U + 'urssaf/2026-03', '« Pas encore » rangé à part (urssaf/2026-03)');
  await until(page, () => document.getElementById('urs-ask').hidden, null, '« Pas encore » : question mise de côté jusqu\'à demain');
  check(await page.evaluate(() => localStorage.getItem('pf-urs-plus-tard')) === '2026-05-02|2026-03', 'rappel demain (propre à l\'appareil)');
  await page.evaluate(() => localStorage.removeItem('pf-urs-plus-tard'));
  await page.click('[data-act="next-month"]'); await page.click('[data-act="prev-month"]');
  await until(page, () => !document.getElementById('urs-ask').hidden, null, 'le lendemain : question reposée');
  await page.click('#urs-ask [data-act="up-open"]'); await panelOpen('URSSAF de mars');
  check(clean(await page.locator('#up-date-txt').innerText()).includes('30avril'), 'date proposée : l\'échéance (30 avril)');
  await page.click('[data-act="up-save"]');
  await until(page, k => { const d = window.__PFLOW_DB__.dump()[k]; return !!d && d.payee === true && d.montant === 212 && d.date === '2026-04-30'; }, U + 'urssaf/2026-03', '« Oui » : payée le 30 avril, 212 €');
  await until(page, () => document.getElementById('urs-ask').hidden, null, 'question retirée une fois payée');
  noErr(errors, 'après l\'échéance');
  await ctx.close();

  // 6 b. Deux URSSAF en attente (février et mars) : « Pas encore » sur chacune les met de côté toutes les deux pour
  // la journée ; un nouveau solde noté repose la question tout de suite.
  const two = JSON.parse(JSON.stringify(fx.docs));
  delete two[U + 'urssaf/2026-02'];
  ({ ctx, page, errors } = await open(cfg, two, { date: '2026-05-02' }));
  await waitApp(page);
  await until(page, () => !document.getElementById('urs-ask').hidden && document.getElementById('urs-ask').innerText.includes('Celle de février'), null, 'deux en attente : la plus ancienne d\'abord (février)');
  await page.click('#urs-ask [data-act="up-later"]');
  await until(page, () => !document.getElementById('urs-ask').hidden && document.getElementById('urs-ask').innerText.includes('Celle de mars'), null, 'puis mars');
  await page.click('#urs-ask [data-act="up-later"]');
  await until(page, () => document.getElementById('urs-ask').hidden, null, '« Pas encore » deux fois : plus rien à demander aujourd\'hui');
  check(await page.evaluate(() => localStorage.getItem('pf-urs-plus-tard')) === '2026-05-02|2026-02,2026-03', 'les deux périodes mises de côté pour la journée');
  await page.click('[data-act="next-month"]'); await page.click('[data-act="prev-month"]');
  await page.waitForTimeout(300);
  check(await page.locator('#urs-ask').isHidden(), 'février ne revient pas le même jour');
  await page.click('[data-act="solde-open"]');
  await until(page, () => !document.getElementById('panel-bg').hidden && document.getElementById('panel-title').textContent.includes('compte en banque'), null, 'fenêtre « Mon compte en banque » (6 b)');
  await page.fill('#sd-amount', '900');
  await page.click('[data-act="sd-save"]');
  await until(page, p => Object.entries(window.__PFLOW_DB__.dump()).some(([k, v]) => k.startsWith(p) && v.montant === 900 && v.date === '2026-05-02'), U + 'soldes/', 'nouveau solde enregistré (6 b)');
  await page.waitForTimeout(600);
  if (await page.locator('#panel-bg').isVisible()) { await page.click('#panel-close'); await page.waitForTimeout(400); }
  await until(page, () => !document.getElementById('urs-ask').hidden && document.getElementById('urs-ask').innerText.includes('Celle de février'), null, 'nouveau solde : « URSSAF payée ? » reposée tout de suite');
  noErr(errors, 'deux URSSAF en attente');
  await ctx.close();

  // 7. Déclaration trimestrielle : le montant réel du trimestre est réparti selon le chiffre d'affaires de chaque mois
  const q = JSON.parse(JSON.stringify(fx.docs));
  q[ST].periodicite = 'trimestrielle';
  delete q[U + 'urssaf/2026-02'];
  q[U + 'urssaf/2026-T1'] = { payee: true, date: '2026-04-20', montant: 300, createdAt: 1776643200000 };
  ({ ctx, page, errors } = await open(cfg, q, { date: E._date }));
  await waitApp(page);
  await urssafIs(200, 'trimestriel : mars = 200 € (1 000 sur 1 500 facturés)');
  check((await urssafNote()) === 'part du montant réel', 'trimestriel : mention « part du montant réel »');
  await page.click('[data-act="prev-month"]');
  await urssafIs(100, 'trimestriel : février = 100 € (500 sur 1 500 facturés)');
  noErr(errors, 'trimestriel');
  await ctx.close();
}

// ---------- patch 5 : écran Mois allégé, un seul bloc URSSAF, nouveau ⓘ, aide du taux (jeu 0.1.4) ----------
async function scenarioPatch5(cfg, fx, tag) {
  const E = fx.expect, P = E.patch4, U = 'users/uid-test/', ST = U + 'meta/settings';
  let { ctx, page, errors } = await open(cfg, fx.docs, { date: E._date });
  await waitApp(page);
  // 1. Gros chiffre en premier, puis les boutons, puis un seul bloc URSSAF ; une seule ligne sous le gros chiffre
  check(await page.evaluate(() => { const h = document.querySelector('#v-mois .hero'); return !h.previousElementSibling && h.nextElementSibling && h.nextElementSibling.id === 'urssaf-block'; }), 'rien au-dessus du gros chiffre ; bloc URSSAF juste sous les boutons d\'ajout');
  check(clean(await page.locator('#urssaf-line').innerText()) === 'URSSAFdemars' + eur(P.dueMars) + 'Àpayerd\'icile30avril', 'bloc URSSAF : « URSSAF de mars · ' + eur(P.dueMars) + ' · À payer d\'ici le 30 avril » (' + clean(await page.locator('#urssaf-line').innerText()) + ')');
  check(await page.locator('#hero-sub > span').count() === 1, 'une seule ligne sous le gros chiffre');
  check(!clean(await page.locator('#hero-sub').innerText()).includes('parrapport'), 'la comparaison des dépenses n\'est plus sous le gros chiffre');
  check(await page.evaluate(() => { const c = document.querySelector('#legend .cmp'); return !c || c.closest('#legend > div').textContent.includes('Dépenses'); }), 'comparaison avec le mois d\'avant sous la ligne Dépenses du calcul');
  // Déplier le bloc : « Je l'ai payée » et le simulateur sont toujours dedans
  await page.click('#urssaf-line');
  await until(page, () => !document.getElementById('urssaf-card').hidden && !!document.querySelector('#uc-info [data-act="up-open"]') && !!document.getElementById('sim-btn'), null, 'bloc URSSAF déplié : « Je l\'ai payée » et « Simuler une facture »');
  await page.waitForFunction(() => document.getElementById('s-boot').hidden, null, { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, tag + '-p5-mois.png') });
  await page.evaluate(() => document.getElementById('fin-card').scrollIntoView({ block: 'start' })); await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, tag + '-p5-fin.png') });
  await page.click('#urssaf-line');

  // 2. Nouveau ⓘ : pastille à l'accent, zone de toucher de 40 px, une seule bulle ouverte à la fois
  const box = await page.evaluate(() => {
    const b = document.querySelector('#legend [data-act="info"][data-k="urssaf"]');
    b.scrollIntoView({ block: 'center' }); // elementFromPoint ne voit que ce qui est à l'écran
    const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
    const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && e.closest('.cinfo') === b; };
    return { w: Math.round(r.width), bg: cs.backgroundColor, round: cs.borderRadius, edge: hit(r.right + 7, r.top + r.height / 2) && hit(r.left + r.width / 2, r.bottom + 7) };
  });
  check(box.w === 22 && box.round === '50%' && box.bg !== 'rgba(0, 0, 0, 0)', 'ⓘ : pastille ronde teintée (' + JSON.stringify(box) + ')');
  check(box.edge, 'ⓘ : se touche aussi juste à côté (zone de 40 px)');
  await page.click('#legend [data-act="info"][data-k="urssaf"]');
  await until(page, () => !!document.querySelector('#legend .cexp[data-k="urssaf"] .cexp-t') && document.querySelector('#legend [data-k="urssaf"].cinfo').getAttribute('aria-expanded') === 'true', null, 'ⓘ ouvert : bulle avec la ligne du temps, pastille pleine');
  await page.screenshot({ path: join(OUT, tag + '-p5-info.png') });
  await page.click('#legend [data-act="info"][data-k="net"]');
  await until(page, () => document.querySelectorAll('.cexp').length === 1 && !!document.querySelector('#legend .cexp[data-k="net"]'), null, 'ouvrir un autre ⓘ ferme le précédent');
  if (cfg.name === 'téléphone clair') {
    // Fermeture seule après le temps de lecture : 2,5 s + 0,35 s par mot, entre 6 et 12 s
    const words = await page.evaluate(() => document.querySelector('#legend .cexp').textContent.trim().split(/\s+/).length);
    const want = Math.min(12000, Math.max(6000, 2500 + 350 * words)), t0 = Date.now();
    await page.waitForFunction(() => !document.querySelector('#legend .cexp'), null, { timeout: 15000 }).catch(() => {});
    const dt = Date.now() - t0;
    check(dt > want - 1200 && dt < want + 1200, 'bulle fermée seule après ~' + (want / 1000) + ' s (' + words + ' mots, ' + (dt / 1000).toFixed(1) + ' s)');
    await page.click('#legend [data-act="info"][data-k="net"]');
    await until(page, () => !!document.querySelector('#legend .cexp'), null, 'retoucher le ⓘ : la bulle revient');
    // Patch 6 (point 0b) : retoucher le ⓘ ouvert ferme la bulle en fondu (elle reste un instant, puis disparaît).
    await page.waitForTimeout(450);
    await page.enRoute('#legend [data-act="info"][data-k="net"]');
    check(await page.evaluate(() => !!document.querySelector('#legend .cexp[data-k="net"]') && document.querySelector('#legend [data-k="net"].cinfo').getAttribute('aria-expanded') === 'false'), 'retoucher le ⓘ : la bulle part en fondu');
    await until(page, () => !document.querySelector('#legend .cexp'), null, 'retoucher le ⓘ : bulle fermée après le fondu');
  }
  await page.click('[data-act="next-month"]');
  await until(page, () => !document.querySelector('.cexp'), null, 'changer de mois ferme la bulle');

  // 3. Mois à venir : sans rien à payer, pas de ligne « 0,00 € · URSSAF de … »
  await page.click('[data-act="next-month"]'); await page.click('[data-act="next-month"]');
  await until(page, () => document.querySelector('#ctx h1').textContent.includes('Juin'), null, 'juin affiché');
  const juin = await page.evaluate(() => { const r = Array.from(document.querySelectorAll('#legend > div')).find(d => d.textContent.includes('URSSAF')); return { zero: !!r && /^0[,.]00/.test(r.querySelector('dd').textContent.trim()), hidden: document.getElementById('urssaf-block').hidden }; });
  check(juin.hidden === juin.zero, 'mois à venir : bloc URSSAF caché seulement s\'il est à 0 € (' + JSON.stringify(juin) + ')');
  await page.click('[data-act="today"]');

  // 4. Aide du taux URSSAF dans Réglages → Auto-entrepreneur, la même phrase qu'au premier démarrage
  await reglages(page, 'pro');
  // Patch 8 : le versement libératoire se règle à part (carte du dessous), il ne s'ajoute plus à la main au taux.
  check(clean(await page.locator('#sub-pro .rate-help').innerText()) === clean('Artisan (ex. électricien) : tape 21,98 %, sans le versement libératoire (réglé à part). Avec l\'ACRE la première année, le taux est réduit : regarde ton espace URSSAF.'), 'Réglages : aide du taux « tape 21,98 % »');
  noErr(errors, 'patch 5');
  await ctx.close();

  // 5. Sans objectif ni épargne suivie (comme les parents) : « Tu peux encore dépenser ~X € par jour » (gardé à la
  // demande du propriétaire), puis « Fixer un objectif » ; ni « Disponible » ni « Mettre de côté »
  const par = JSON.parse(JSON.stringify(fx.docs));
  delete par[ST].objectif; delete par[ST].objectifs; par[ST].epargne = false;
  ({ ctx, page, errors } = await open(cfg, par, { date: E._date }));
  await waitApp(page);
  await until(page, () => !document.getElementById('fin-card').hidden, null, 'carte Fin du mois affichée');
  const f = clean(await page.locator('#fin-card').innerText());
  check(/Tupeuxencoredépenser~[\d ]+€parjourjusqu'au31mars/.test(f) && f.includes('Fixerunobjectif') && !f.includes('Disponible') && !f.includes('Mettredecôté'), 'sans objectif ni épargne : « ~X € par jour » et « Fixer un objectif » (' + f + ')');
  await page.click('#fin-card [data-act="info"][data-k="fin"]');
  await until(page, () => { const p = document.querySelector('#fin-card .cexp'); return !!p && p.textContent.includes('Prévu le 31'); }, null, 'ⓘ : calcul du montant par jour');
  noErr(errors, 'sans objectif ni épargne');
  await ctx.close();
}

// ---------- patch 5, étape 2 : écran Année « Sur mon compte / Reste de l'année » (jeu 0.1.4 + un solde en janvier) ----------
async function scenarioPatch5Annee(cfg, fx, tag) {
  const E = fx.expect, U = 'users/uid-test/';
  const docs = JSON.parse(JSON.stringify(fx.docs));
  docs[U + 'soldes/test-janvier'] = { montant: 1800, date: '2026-01-05', createdAt: 1767600000000 };
  const { ctx, page, errors } = await open(cfg, docs, { date: E._date });
  await waitApp(page);
  await page.locator('[data-act="view"][data-view="annee"]:visible').click();
  await until(page, () => !document.getElementById('v-annee').hidden && !!document.querySelector('#v-annee table'), null, 'écran Année');
  // 1. Interrupteur affiché, « Sur mon compte » d'office (même réglage que l'écran Mois)
  check(await page.locator('#kpis [data-act="hero-mode"][data-v="compte"][aria-pressed="true"]').count() === 1, 'Année : interrupteur, « Sur mon compte » choisi');
  check(clean(await page.locator('#kpis .eyebrow').innerText()) === 'Prévusurtoncomptele31décembre', 'gros chiffre : « Prévu sur ton compte le 31 décembre »');
  check(clean(await page.locator('#kpis .hero-sub').innerText()).endsWith('depuistonsoldedu5janvier'), 'évolution depuis le premier solde de l\'année (' + clean(await page.locator('#kpis .hero-sub').innerText()) + ')');
  const col = await page.$$eval('#y-table tbody tr', trs => trs.map(tr => tr.lastElementChild.textContent.replace(/[\s  ]/g, '')));
  check(col.length === 12 && col.every(v => v !== '—'), 'colonne « Compte » remplie de janvier à décembre (' + col.join(' ') + ')');
  check(col[2] === clean(new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(E.mars.compte))), 'mars : même solde que l\'écran Mois (' + col[2] + ')');
  check(clean(await page.locator('#y-table thead th:last-child').innerText()) === 'Comptefindumois', 'en-tête « Compte · fin du mois »');
  check(clean(await page.locator('#chart-title').textContent()) === 'Surtoncompteàlafindechaquemois', 'titre du graphique');
  // 2. Mêmes mots que l'écran Mois (point 23) : « Autres revenus », une seule case « Épargne »
  const minis = clean(await page.locator('#kpis .minis').innerText());
  check(minis.includes('Autresrevenus') && !minis.includes('SansURSSAF') && !minis.includes('Totalépargné') && !minis.includes('Misdecôté') && minis.includes('cetteannée'), 'cases : mêmes mots que l\'écran Mois (' + minis + ')');
  // 3. Seuils : une ligne, le détail dans un ⓘ (point 24)
  if (await page.locator('#y-meters-note').isVisible()) {
    check(clean(await page.locator('#y-meters-note').innerText()) === 'Servicesetartisanat·ChoisirAu-delàde37500€,laTVAs\'appliquel\'annéesuivante.', 'seuils : l\'activité, puis une seule ligne (' + clean(await page.locator('#y-meters-note').innerText()) + ')');
    await page.click('#y-meters-note [data-act="info"]');
    await until(page, () => { const p = document.querySelector('#y-meters-note .cexp'); return !!p && /41\s250/.test(p.textContent); }, null, 'ⓘ des seuils : le détail (41 250 €)');
  }
  await page.waitForFunction(() => document.getElementById('s-boot').hidden, null, { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(700);
  await page.screenshot({ path: join(OUT, tag + '-p5-annee-compte.png') });
  // 4. Bulle d'un mois : solde à la fin du mois et évolution sur le mois
  await page.click('#chart .bar-g[data-i="1"]');
  await until(page, () => { const b = document.getElementById('bubble'); return !b.hidden && b.textContent.includes('Sur ton compte') && b.textContent.includes('Sur le mois'); }, null, 'bulle : solde fin février et évolution du mois');
  await page.screenshot({ path: join(OUT, tag + '-p5-annee-bulle.png') });
  await page.click('#kpis .eyebrow');
  await until(page, () => document.getElementById('bubble').hidden, null, 'bulle refermée en touchant à côté');
  // 5. « Reste de l'année » : comme avant ; le choix suit dans l'écran Mois
  await page.evaluate(() => { window.__seg = document.getElementById('y-mode'); });
  await page.click('#kpis [data-act="hero-mode"][data-v="reste"]');
  await until(page, () => /l'année$/.test(document.querySelector('#kpis .eyebrow').textContent) && document.querySelector('#y-table thead th:last-child').textContent === 'Reste', null, '« Reste de l\'année » : gros chiffre et colonne Reste');
  // Retour sur l'APK 79 : l'interrupteur reste le même élément (transition et rebond du bouton, comme dans l'écran Mois)
  check(await page.evaluate(() => window.__seg === document.getElementById('y-mode') && window.__seg.isConnected), 'Année : l\'interrupteur n\'est pas redessiné (bascule douce)');
  check(await page.evaluate(() => localStorage.getItem('pf-vue-compte')) === '0', 'choix gardé sur l\'appareil (pf-vue-compte)');
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, tag + '-p5-annee-reste.png') });
  await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  await until(page, () => document.getElementById('hero-label').textContent === 'Reste du mois', null, 'écran Mois : même choix (« Reste du mois »)');
  await page.click('#hero-mode [data-act="hero-mode"][data-v="compte"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, tag + '-p5-mois-large.png') });
  // Retour sur l'APK 80 : l'année suivante garde l'interrupteur et la prévision du compte (les opérations depuis le
  // dernier solde sont chargées), et le mois de janvier aussi ; la fin de décembre est la même dans Mois et Année.
  const dec = await page.evaluate(() => { const y = +document.querySelector('#ctx h1').textContent.slice(-4); return y; });
  await page.locator('[data-act="view"][data-view="annee"]:visible').click();
  await until(page, () => !document.getElementById('v-annee').hidden && !!document.getElementById('y-mode'), null, 'retour à l\'Année');
  await page.waitForTimeout(800); // le gros chiffre défile d'une vue à l'autre
  const end = clean(await page.locator('#kpis .big').textContent());
  await page.evaluate(() => { window.__segY = document.getElementById('y-mode'); });
  await page.click('[data-act="next-year"]');
  await until(page, y => document.querySelector('#ctx h1').textContent.trim() === String(y) && !!document.getElementById('y-mode') && /^Prévu\s+sur\s+ton\s+compte\s+le\s+31\s+décembre/.test(document.querySelector('#kpis .eyebrow').textContent), dec + 1, 'année suivante : interrupteur et « Prévu sur ton compte le 31 décembre »');
  // Patch 6 (point 0c) : changer d'année garde le même interrupteur (pas retiré puis recréé pendant le chargement).
  check(await page.evaluate(() => window.__segY === document.getElementById('y-mode') && window.__segY.isConnected), 'Année suivante : l\'interrupteur n\'est pas redessiné');
  await page.click('[data-act="prev-year"]');
  await until(page, y => document.querySelector('#ctx h1').textContent.trim() === String(y), dec, 'retour à l\'année du jeu');
  await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  for (let i = 0; i < 14 && !(await page.locator('#ctx h1').textContent()).includes(String(dec + 1)); i++) { await page.click('[data-act="next-month"]'); await page.waitForTimeout(120); }
  await until(page, () => !document.getElementById('hero-mode').hidden && /^Prévu\s+sur\s+ton\s+compte\s+le\s+31\s+janvier/.test(document.getElementById('hero-label').textContent), null, 'janvier de l\'année suivante : prévision du compte gardée');
  await page.click('[data-act="prev-month"]');
  await until(page, v => /^Prévu\s+sur\s+ton\s+compte\s+le\s+31\s+décembre$/.test(document.getElementById('hero-label').textContent) && document.getElementById('hero-amount').textContent.replace(/\s/g, '').replace(/−/g, '-') === v, end, 'décembre : même montant dans Mois et dans Année (' + end + ')');
  // 6. Sans aucun solde : pas d'interrupteur dans l'Année
  noErr(errors, 'Année, sur mon compte');
  await ctx.close();
  const none = JSON.parse(JSON.stringify(fx.docs));
  for (const k of Object.keys(none)) if (k.startsWith(U + 'soldes/')) delete none[k];
  const o = await open(cfg, none, { date: E._date });
  await waitApp(o.page);
  await o.page.locator('[data-act="view"][data-view="annee"]:visible').click();
  await until(o.page, () => !document.getElementById('v-annee').hidden && !!document.querySelector('#v-annee table'), null, 'écran Année (sans solde)');
  check(await o.page.locator('#kpis .hero-mode').count() === 0 && /l'année$/.test(await o.page.locator('#kpis .eyebrow').textContent()), 'sans solde noté : pas d\'interrupteur, le reste de l\'année');
  noErr(o.errors, 'Année sans solde');
  await o.ctx.close();
}

// ---------- patch 5, étape 2 : mise en page selon la place (tablette, grand écran) : Mois, Fixes, Réglages ----------
async function scenarioPatch5Ecrans(cfg, fx, tag) {
  const E = fx.expect;
  const { ctx, page, errors } = await open(cfg, fx.docs, { date: E._date });
  await waitApp(page);
  await page.waitForFunction(() => document.getElementById('s-boot').hidden, null, { timeout: 5000 }).catch(() => {});
  const W = cfg.viewport.width, inner = await page.evaluate(() => { const m = document.querySelector('.main'), cs = getComputedStyle(m); return m.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); });
  // Mois : 1 colonne sous ~680 px de zone de contenu, 2 colonnes jusqu'à ~1300 px, 3 au-delà
  const cols = await page.evaluate(() => getComputedStyle(document.querySelector('.month-grid')).gridTemplateColumns.split(' ').length);
  check(cols === (inner >= 1300 ? 3 : inner >= 680 ? 2 : 1), 'Mois : ' + cols + ' colonne(s) pour ' + Math.round(inner) + ' px de contenu');
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, tag + '-p5-mois-cols.png') });
  // Fixes : charges | revenus côte à côte dès 1000 px
  await page.locator('[data-act="view"][data-view="fixes"]:visible').click();
  await until(page, () => !document.getElementById('v-fixes').hidden && !!document.querySelector('#fix-list .fx-c1'), null, 'Fixes : deux blocs');
  const fx2 = await page.evaluate(() => { const a = document.querySelector('.fx-c1').getBoundingClientRect(), b = document.querySelector('.fx-c2').getBoundingClientRect(); return b.left > a.right - 1; });
  check(fx2 === (inner >= 1000), 'Fixes : charges et revenus côte à côte seulement sur grand écran');
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, tag + '-p5-fixes.png') });
  // Réglages : la liste reste à gauche et la page choisie à droite dès 1000 px ; sinon, sous-page comme avant
  await page.locator('[data-act="view"][data-view="reglages"]:visible').click();
  await until(page, () => !document.getElementById('v-reglages').hidden, null, 'Réglages');
  if (inner >= 1000) check(await page.locator('#sub-compte').isVisible() && await page.locator('#set-home').isVisible(), 'Réglages : la liste et « Mon compte » côte à côte');
  await page.click('#set-home [data-act="sub"][data-sub="apparence"]');
  await until(page, () => !document.getElementById('sub-apparence').hidden, null, 'Réglages → Apparence');
  check(await page.locator('#set-home').isVisible() === (inner >= 1000), 'la liste reste affichée seulement sur grand écran');
  if (inner >= 1000) check(await page.locator('#set-home [data-sub="apparence"][aria-current="page"]').count() === 1, 'page choisie surlignée dans la liste');
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, tag + '-p5-reglages.png') });
  noErr(errors, 'mise en page');
  await ctx.close();
}

// Patch 7 (jeu le plus récent) : Mois en 2 colonnes (gros chiffre, URSSAF, fin du mois, épargne | cascade, listes ;
// rien de collé), fondu du haut sur toute la largeur (tablette, PC), graphique de l'Année qui rétrécit, bulle qui se
// ferme seule (5 s, défilement), export tableur (formules neutralisées, URSSAF payée réelle), rappel de sauvegarde,
// date qui change pendant que l'appli reste en mémoire (rechargée seulement sans fenêtre ouverte).
async function scenarioPatch7(cfg, fx, tag) {
  const E = fx.expect, U = 'users/uid-test/', phone = cfg.name === 'téléphone clair';
  let { ctx, page, errors } = await open(cfg, fx.docs, { date: E._date, ls: phone ? { 'pf-copie-uid-test': '2026-03-01' } : {} });
  await waitApp(page);
  await page.waitForFunction(() => document.getElementById('s-boot').hidden, null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(900);
  // 1. Mois : place des blocs selon la largeur
  const inner = await page.evaluate(() => { const m = document.querySelector('.main'), cs = getComputedStyle(m); return m.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); });
  const R = await page.evaluate(() => {
    const r = s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top + scrollY), b: Math.round(b.bottom + scrollY) }; };
    return { hero: r('#v-mois .hero'), urs: r('#urssaf-block'), fin: r(document.querySelector('#rp-card').hidden ? '#fin-card' : '#rp-card'), casc: r('#v-mois .casc-card'), ep: r('#ep-card'), lists: r('#lists'), pos: getComputedStyle(document.querySelector('.col-a')).position };
  });
  check(R.hero && R.urs && R.fin && R.casc && R.ep && R.lists, 'Mois : tous les blocs affichés (' + JSON.stringify(R) + ')');
  if (R.hero && R.urs && R.fin && R.casc && R.ep && R.lists) {
    if (inner >= 1300) check(R.casc.l > R.hero.l && R.lists.l > R.casc.l, 'Mois, 3 colonnes : inchangé (A | B | C)');
    else if (inner >= 680) {
      check(R.casc.l > R.hero.l + 50 && Math.abs(R.casc.t - R.hero.t) < 40 && R.lists.l === R.casc.l && R.lists.t > R.casc.b, 'Mois, 2 colonnes : cascade en haut à droite, listes dessous (' + JSON.stringify(R) + ')');
      check(R.ep.l === R.hero.l && R.ep.t > R.fin.b && R.ep.t - R.fin.b < 40 && R.urs.l === R.hero.l, 'Mois, 2 colonnes : gros chiffre, URSSAF, fin du mois et épargne à gauche, serrés');
      check(R.pos !== 'sticky', 'Mois, 2 colonnes : plus de colonne collée');
    } else check(R.hero.t < R.urs.t && R.urs.t < R.fin.t && R.fin.t < R.casc.t && R.casc.t < R.ep.t && R.ep.t < R.lists.t, 'Mois, téléphone : même ordre qu\'avant');
  }
  // 2. Fondu du haut : dès 900 px d'écran, la colonne de gauche reçoit le même fondu (même hauteur, bord à bord), sous ses pilules
  const fade = () => page.evaluate(() => { const t = document.querySelector('.top'), s = document.querySelector('.side'), tb = getComputedStyle(t, '::before'), sb = getComputedStyle(s, '::before'), tr = t.getBoundingClientRect(), sr = s.getBoundingClientRect(); return { to: tb.opacity, so: sb.opacity, sd: getComputedStyle(s).display, th: Math.round(tr.height), sh: Math.round(parseFloat(sb.height)), sz: sb.zIndex, gap: Math.round(tr.left - sr.right), bg: tb.backgroundImage === sb.backgroundImage }; });
  await page.evaluate(() => window.scrollTo(0, 300)); await page.waitForTimeout(350);
  let F = await fade();
  if (cfg.viewport.width >= 900) check(F.to === '1' && F.so === '1' && F.th === F.sh && F.gap === 0 && F.sz === '-1' && F.bg, 'fondu du haut aussi sur la colonne de gauche, même hauteur, bord à bord (' + JSON.stringify(F) + ')');
  else check(F.to === '1' && F.sd === 'none', 'téléphone : fondu du haut comme avant');
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(350);
  F = await fade();
  check(F.to === '0' && (F.sd === 'none' || F.so === '0'), 'fondu du haut retiré en haut de page');
  // 3. Rappel de sauvegarde (téléphone) : « Plus tard » → dans 30 jours
  if (phone) {
    check(await page.locator('#bk-remind').isVisible(), 'rappel de sauvegarde affiché (compte sans Google Drive)');
    await page.click('[data-act="bk-remind-later"]');
    await until(page, () => document.getElementById('bk-remind').hidden && localStorage.getItem('pf-copie-uid-test') === '2026-04-14', null, 'rappel de sauvegarde : « Plus tard » = dans 30 jours');
  } else check(await page.evaluate(() => document.getElementById('bk-remind').hidden && localStorage.getItem('pf-copie-uid-test') === '2026-03-29'), 'rappel de sauvegarde : pas tout de suite (première fois : dans 14 jours)');
  // 4. Export tableur (PC) : libellé « formule » neutralisé, URSSAF de février = montant payé (110 €, pas 106 €)
  if (!cfg.isMobile) {
    await page.evaluate(([p]) => window.__PFLOW_DB__.set(p, { type: 'depense', label: '=1+1 frais', amount: 12, urssaf: false, date: '2026-03-09', month: '2026-03', createdAt: 1773014400000 }), [U + 'entries/eq']);
    await until(page, () => document.getElementById('lists').innerText.includes('=1+1 frais'), null, 'libellé « =1+1 frais » affiché tel quel');
    await reglages(page, 'donnees');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="export"]')]);
    const csv = readFileSync(await dl.path(), 'utf8');
    check(csv.includes(';"\'=1+1 frais";') && !csv.includes(';"=1+1 frais";'), 'export : libellé commençant par = gardé en texte');
    check(/2026-02-03;2026-02;Revenu;"Chantier B";500;oui;110;/.test(csv), 'export : URSSAF de février = montant payé (110 €)');
    check(/2026-03-05;2026-03;Revenu;"Facture client A";1000;oui;212;/.test(csv), 'export : URSSAF de mars = estimation (212 €)');
    await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  }
  // 5. Année : bulle qui se ferme seule (5 s), au défilement ; graphique qui rétrécit avec la fenêtre
  await page.locator('[data-act="view"][data-view="annee"]:visible').click();
  await until(page, () => !document.getElementById('v-annee').hidden && !!document.querySelector('#chart .bar-g'), null, 'Année : graphique');
  await page.waitForTimeout(700);
  const bar = page.locator('#chart .bar-g[data-i="1"] .b-hit');
  await bar.click();
  await until(page, () => !document.getElementById('bubble').hidden, null, 'bulle ouverte');
  if (!cfg.isMobile) { const bb = await page.locator('#bubble').boundingBox(); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); /* sans défiler */ await page.waitForTimeout(5600); check(!(await page.evaluate(() => document.getElementById('bubble').hidden)), 'bulle gardée tant que la souris est dessus'); await page.mouse.move(2, 400); }
  await page.waitForTimeout(5400);
  check(await page.evaluate(() => document.getElementById('bubble').hidden), 'bulle fermée seule après 5 s sans geste');
  await bar.click();
  await until(page, () => !document.getElementById('bubble').hidden, null, 'bulle rouverte');
  await page.evaluate(() => window.scrollBy(0, 40)); await page.waitForTimeout(450);
  check(await page.evaluate(() => document.getElementById('bubble').hidden), 'bulle fermée au défilement');
  await page.evaluate(() => window.scrollTo(0, 0));
  const vw = cfg.viewport;
  await page.setViewportSize({ width: Math.max(360, Math.round(vw.width * 0.6)), height: vw.height }); await page.waitForTimeout(600);
  const fit = await page.evaluate(() => { const w = document.querySelector('.chart-wrap'), s = document.querySelector('#chart svg'), c = document.querySelector('#v-annee .chart-card').getBoundingClientRect(); return s && s.getBoundingClientRect().width <= w.clientWidth + 1 && w.getBoundingClientRect().right <= c.right + 1; });
  check(fit, 'graphique de l\'Année qui rétrécit avec la fenêtre (rien de coupé)');
  await page.setViewportSize(vw); await page.waitForTimeout(400);
  noErr(errors, 'patch 7');
  await ctx.close();
  // 6. Date qui change (téléphone) : rechargée au retour dans l'appli, mais pas tant qu'une fenêtre est ouverte
  if (!phone) return;
  ({ ctx, page, errors } = await open(cfg, fx.docs, { date: E._date }));
  await waitApp(page);
  await page.locator('[data-act="add"]:visible').first().click();
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout ouverte');
  await page.evaluate(() => { window.__mark = 1; });
  await page.clock.setFixedTime(new Date('2026-03-16T08:00:00+01:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(2600);
  check(await page.evaluate(() => window.__mark === 1), 'jour changé, fenêtre ouverte : pas rechargée');
  const loaded = page.waitForEvent('load', { timeout: 8000 }).then(() => true, () => false);
  await page.click('#sheet-close');
  check(await loaded, 'jour changé : rechargée une fois la fenêtre fermée');
  await waitApp(page);
  check(await page.evaluate(() => window.__mark === undefined), 'nouvelle date prise en compte (appli rechargée)');
  noErr(errors, 'date qui change');
  await ctx.close();
}

// ---------- lancement ----------
// Un scénario qui plante compte comme un échec, et les suivants continuent.
async function run(fn, name) {
  try { await fn(); } catch (e) { check(false, 'scénario ' + (name || '') + ' interrompu : ' + String(e.message).split('\n')[0]); if (process.env.DEBUG) console.log(String(e.message).split('\n').slice(0, 30).join('\n')); }
}
// Patch 7 : triés par numéro de version (0.1.10 après 0.1.9), pas par ordre alphabétique.
const verKey = f => (f.match(/\d+/g) || []).map(Number);
// Patch 10 : dettes (jeu 0.2.0) : carte, calculs, ajout, remboursement en plus, modification, clôture, suppression, sauvegarde.
async function scenarioPatch10(cfg, fx, tag) {
  const U = 'users/uid-test/', E = fx.expect, mois = p => p.locator('[data-act="view"][data-view="mois"]:visible').click();
  const docs = Object.assign({}, fx.docs, {
    // Données abîmées ou piégées : ignorées ou affichées en texte, jamais exécutées.
    [U + 'dettes/mauvaise']: { label: 'Abîmée', total: 'beaucoup', mensualite: 10, start: '2026-01', createdAt: 1 },
    [U + 'dettes-versements/orphelin']: { dette: 'inconnue', montant: 5, date: '2026-03-12', createdAt: 1 },
  });
  let { ctx, page, errors } = await open(cfg, docs, { date: E._date, ls: { 'pf-showFixed': '1' } });
  await waitApp(page);
  const card = () => page.locator('#dt-card').innerText().then(clean);
  const db = () => dump(page), one = async re => { const d = await db(); const k = Object.keys(d).filter(x => re.test(x)); return k.length === 1 ? [k[0], d[k[0]]] : [null, k]; };
  const opened = t => until(page, x => !document.getElementById('panel-bg').hidden && document.getElementById('panel-title').textContent.replace(/\s/g, ' ').trim() === x, t, 'fenêtre « ' + t + ' »');
  const closed = () => until(page, () => document.getElementById('panel-bg').hidden && document.getElementById('sheet-bg').hidden, null, 'fenêtre refermée');
  const shot = async n => { if (process.env.SHOT) { await page.waitForTimeout(700); await page.screenshot({ path: join(OUT, 'dette-' + n + '-' + tag + '.png') }); } };

  // 1. Carte, charges fixes, calendrier et Fixes
  let c = await card();
  check(c.includes(eur(E.dettes.total)) && c.includes('Créditvoiture') && c.includes(eur(470)) && c.includes('30€/mois·finjuillet2027') && c.includes('sur720€') && c.includes('finaoût2026'), 'carte Dettes : total, reste, mensualité et fin (' + c + ')');
  check(!c.includes('Ancienprêt') && !c.includes('Abîmée'), 'carte Dettes : ni dette soldée, ni donnée abîmée');
  check(c.indexOf('Créditvoiture') < c.indexOf('Canapé'), 'carte Dettes : la plus grosse d\'abord');
  check(await page.locator('#dt-card .bar i').first().evaluate(e => e.style.width) === '34%', 'carte Dettes : barre à 34 % (250 € payés sur 720 €)');
  const fixed = () => page.locator('#lists').innerText().then(clean);
  check(/chargesfixes·5/i.test(await fixed()) && /Créditvoiture.*Banqueetcrédits·le5/.test(await fixed()), 'Mois : mensualité dans les charges fixes, rangée dans Banque et crédits, le 5 (' + (await fixed()).slice(-420) + ')');
  check((await fixed()).includes('12mars·payéenplus'), 'Mois : remboursement en plus dans les dépenses ponctuelles, à sa date');
  await page.locator('[data-act="view"][data-view="fixes"]:visible').click();
  await until(page, () => /jusqu'à\s*juil\.\s*2027/.test(document.getElementById('fix-list').innerText), null, 'Fixes : dette dans les charges, avec sa fin');
  await page.click('[data-act="toggle-ended"]');
  await until(page, () => document.getElementById('fix-list').innerText.includes('Ancien prêt'), null, 'Fixes → Terminés : dette soldée gardée');
  await mois(page);
  // Décembre 2025 : la carte suit le mois affiché (Ancien prêt soldée ce mois-là).
  for (let i = 0; i < 3; i++) await page.click('#ctx [data-act="prev-month"]');
  await until(page, () => { const t = document.getElementById('dt-card').innerText; return t.includes('soldée le 1er') && t.includes('à la fin de décembre 2025'.normalize()); }, null, 'décembre 2025 : « Ancien prêt » soldée ce mois-là');
  await page.click('#back-today');
  await page.evaluate(() => document.getElementById('dt-card').scrollIntoView({ block: 'center' })); await shot('carte'); await page.evaluate(() => scrollTo(0, 0));

  // 2. Ajout : Dépense → Dette → Dépense garde « Une fois » ; doublon d'un fixe signalé ; mensualité ↔ durée
  await page.locator('[data-act="add-type"][data-type="depense"]').first().click();
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre du +');
  await page.click('#type-seg [data-type="dette"]');
  check(await page.locator('#f-mens-field').isVisible() && await page.locator('#f-freq-field').isHidden() && await page.locator('#f-cat-field').isHidden(), '+ Dette : ses champs seulement');
  await page.click('#type-seg [data-type="depense"]');
  check(await page.locator('#freq-seg [data-f="once"]').getAttribute('aria-pressed') === 'true' && await page.locator('#f-mens-field').isHidden(), '+ retour à Dépense : « Une fois »');
  await page.click('#type-seg [data-type="dette"]');
  await page.click('#f-save');
  check((await page.locator('#f-error').innerText()).includes('montant'), '+ Dette vide : message clair');
  await page.fill('#f-amount', '3600'); await page.fill('#f-label', 'Loyer');
  check((await page.locator('#f-hint').innerText()).includes('déjà dans tes fixes'), '+ Dette : même nom qu\'un fixe, prévenu (compterait deux fois)');
  await page.fill('#f-label', 'Prêt travaux');
  check(await page.locator('#f-hint').isHidden(), '+ Dette : plus d\'avertissement');
  await page.fill('#f-mens', '150');
  check(clean(await page.locator('#f-preview').innerText()) === '24mois·finienfévrier2028', '+ Dette : 24 mois, fini en février 2028');
  await page.click('#know-seg [data-k="duree"]');
  check(await page.inputValue('#f-mens') === '24' && clean(await page.locator('#f-preview').innerText()) === '150€parmois·finienfévrier2028', '+ Dette : « La durée » convertie en 24 mois');
  // Revue du 20/12/2026 : regarder « La durée » ne change pas la mensualité tapée (175 € donnait 171,43 €).
  await page.click('#know-seg [data-k="mens"]'); await page.fill('#f-mens', '175'); await page.click('#know-seg [data-k="duree"]');
  check(await page.inputValue('#f-mens') === '21' && clean(await page.locator('#f-preview').innerText()).startsWith('175€parmois'), '+ Dette : « La durée » affichée, toujours 175 € par mois');
  await page.click('#know-seg [data-k="mens"]');
  check(await page.inputValue('#f-mens') === '175', '+ Dette : la mensualité tapée revient telle quelle');
  await page.click('#know-seg [data-k="duree"]');
  await page.fill('#f-mens', '12');
  check(clean(await page.locator('#f-preview').innerText()) === '300€parmois·finienfévrier2027', '+ Dette : 12 mois = 300 € par mois');
  await page.click('#know-seg [data-k="mens"]');
  check(await page.inputValue('#f-mens') === '300', '+ Dette : retour à la mensualité, convertie');
  await page.fill('#f-mens', '1');
  await page.click('#f-save');
  check((await page.locator('#f-error').innerText()).includes('50 ans'), '+ Dette : plus de 50 ans refusé');
  await page.fill('#f-mens', '150');
  await page.click('#f-when');
  await until(page, () => !!document.querySelector('.pop .cal-grid'), null, '+ Dette : calendrier maison');
  await page.locator('.pop .cal-d', { hasText: /^20$/ }).click();
  await until(page, () => document.getElementById('f-when-txt').textContent.includes('20 mars 2026'), null, '+ Dette : première mensualité le 20 mars');
  await shot('ajout');
  // Brouillon : fermer en passant, rouvrir, rien de perdu
  await page.locator('#f-mens').blur(); await page.keyboard.press('Escape');
  await until(page, () => !document.getElementById('draft').hidden, null, '+ Dette : brouillon gardé');
  await page.click('[data-act="draft-open"]');
  await until(page, () => !document.getElementById('sheet-bg').hidden && document.getElementById('f-mens').value === '150', null, '+ Dette : brouillon repris tel quel');
  check(await page.locator('#type-seg [data-type="dette"]').getAttribute('aria-pressed') === 'true' && (await page.locator('#f-when-txt').innerText()).includes('20 mars'), '+ Dette : type et date du brouillon');
  const before = Object.keys(await db());
  await page.waitForTimeout(400);
  await page.click('#f-save'); await closed();
  const nk = Object.keys(await db()).filter(k => !before.includes(k));
  check(nk.length === 1 && nk[0].startsWith(U + 'dettes/'), 'ajout : un seul document, dans `dettes` (' + nk + ')');
  const { createdAt, ...nd } = (await db())[nk[0]];
  check(JSON.stringify(nd, Object.keys(nd).sort()) === JSON.stringify({ jour: 20, label: 'Prêt travaux', mensualite: 150, start: '2026-03', total: 3600 }) && createdAt > 0, 'ajout : document exact (' + JSON.stringify(nd) + ')');
  const hero = v => until(page, a => document.getElementById('hero-amount').textContent.replace(/[\s  ]/g, '').replace('−', '-') === a, eur(v).replace('−', '-'), 'compte prévu : ' + v + ' €');
  await hero(E.mars.compte - 150);
  check((await card()).includes(eur(E.dettes.total + 3600)), 'carte : nouvelle dette comptée');
  const NID = nk[0].split('/').pop();

  // 3. Détail et remboursement en plus
  await page.click('#dt-card [data-id="' + NID + '"]'); await opened('Prêt travaux');
  let t = clean(await page.locator('#panel-body').innerText());
  check(t.includes('Resteàpayer3600€') && t.includes('0€payéssur3600€') && t.includes('150€,le20dumois') && t.includes('février2028(24mois)'), 'détail : reste, payé, mensualité, fin (' + t + ')');
  await shot('detail');
  await page.click('[data-act="dv-open"]'); await opened('Rembourser en plus');
  await page.fill('#dv-amount', '5000'); await page.click('[data-act="dv-save"]');
  check(clean(await page.locator('#dv-error').innerText()).includes('Ilneresteque3600€'), 'remboursement trop grand refusé');
  await page.fill('#dv-amount', '600'); await page.evaluate(() => { document.getElementById('dv-error').textContent = ''; }); await shot('plus'); await page.click('[data-act="dv-save"]'); await closed();
  const vk = Object.entries(await db()).find(([k, v]) => k.startsWith(U + 'dettes-versements/') && v.dette === NID);
  check(!!vk && vk[1].montant === 600 && vk[1].date === E._date, 'remboursement en plus rangé à part');
  await hero(E.mars.compte - 750);
  check((await card()).includes(eur(3000)) && (await card()).includes('finoctobre2027'), 'remboursement en plus : reste 3 000 €, finie 4 mois plus tôt');
  // Modifier puis retirer celui du jeu de données (champ inconnu gardé, « Annuler » à l'identique)
  await page.click('#dt-card [data-id="d1"]'); await opened('Crédit voiture');
  await page.click('[data-act="dv-open"][data-v="dv1"]'); await opened('Remboursement en plus');
  await page.fill('#dv-amount', '50'); await page.click('[data-act="dv-save"]');
  await until(page, k => window.__PFLOW_DB__.dump()[k].montant === 50, U + 'dettes-versements/dv1', 'remboursement modifié');
  check((await db())[U + 'dettes-versements/dv1'].champFutur === 'remboursement à conserver', 'remboursement modifié : champ inconnu gardé');
  await closed();
  await page.click('#dt-card [data-id="d1"]'); await opened('Crédit voiture');
  await page.click('[data-act="dv-open"][data-v="dv1"]'); await opened('Remboursement en plus');
  const v0 = (await db())[U + 'dettes-versements/dv1'];
  await page.click('[data-act="dv-del"]'); check(U + 'dettes-versements/dv1' in (await db()), 'retirer : confirmation demandée'); await page.click('[data-act="dv-del"]');
  await until(page, k => !(k in window.__PFLOW_DB__.dump()), U + 'dettes-versements/dv1', 'remboursement retiré');
  await page.click('#toast .toast-undo');
  await until(page, k => k in window.__PFLOW_DB__.dump(), U + 'dettes-versements/dv1', 'remboursement remis');
  check(JSON.stringify((await db())[U + 'dettes-versements/dv1']) === JSON.stringify(v0), 'remboursement remis à l\'identique');
  await closed();

  // 4. Mensualité changée en cours de route : les mois d'avant gardent l'ancienne, champs inconnus gardés
  await page.click('#dt-card [data-id="d1"]'); await opened('Crédit voiture');
  await page.click('[data-act="edit-dette"]');
  await until(page, () => !document.getElementById('sheet-bg').hidden && document.getElementById('f-mens').value === '30', null, 'modifier la dette : mensualité actuelle');
  check(await page.locator('#type-seg').isHidden() && await page.locator('#f-know-field').isHidden() && clean(await page.locator('#f-delete').innerText()).includes('moispassés'), 'modifier : type figé, suppression annoncée pour les mois passés');
  await page.fill('#f-amount', '100');
  check(clean(await page.locator('#f-hint').innerText()).includes('Tuasdéjàpayé260€'), 'modifier : total plus petit que ce qui est déjà payé, prévenu');
  await page.fill('#f-amount', '720'); await page.fill('#f-mens', '60');
  check(clean(await page.locator('#f-hint').innerText()).includes('àpartirdemars2026.Lesmoisd\'avantgardent30€'), 'modifier : « compte à partir de mars »');
  await page.click('#f-save'); await closed();
  const d1 = (await db())[U + 'dettes/d1'];
  check(d1.mensualite === 30 && JSON.stringify(d1.paliers) === '[{"des":"2026-03","mensualite":60}]' && d1.champFutur === 'dette à conserver' && d1.createdAt === fx.docs[U + 'dettes/d1'].createdAt, 'modifier : passé gardé, champ inconnu gardé (' + JSON.stringify(d1) + ')');
  await page.click('#ctx [data-act="prev-month"]');
  await until(page, () => /Crédit voiture[\s\S]*?30,00/.test(document.getElementById('lists').innerText), null, 'février : toujours 30 €');
  await page.click('#back-today');

  // 5. Clore : « Ne plus compter » (et reprendre), « Je viens de les payer »
  await page.click('#dt-card [data-id="d2"]'); await opened('Canapé en 10 fois');
  await page.click('[data-act="dette-done"]'); await opened('C\'est soldé ?');
  check(clean(await page.locator('#panel-body').innerText()).includes('Ilrestait120€'), 'c\'est soldé : reste annoncé');
  await shot('solde');
  await page.click('[data-act="dette-close"][data-v="0"]');
  await until(page, k => window.__PFLOW_DB__.dump()[k].soldee === '2026-03-15', U + 'dettes/d2', 'ne plus compter : date notée, rien d\'effacé');
  await until(page, () => document.getElementById('dt-card').innerText.includes('soldée le 15'), null, 'carte : soldée le 15 mars');
  await closed();
  await page.click('#dt-card [data-id="d2"]'); await opened('Canapé en 10 fois');
  await page.click('[data-act="dette-reprend"]');
  await until(page, k => window.__PFLOW_DB__.dump()[k].soldee === null, U + 'dettes/d2', 'reprendre');
  await closed();
  await page.click('#dt-card [data-id="d2"]'); await opened('Canapé en 10 fois');
  await page.click('[data-act="dette-done"]'); await opened('C\'est soldé ?');
  await page.click('[data-act="dette-close"][data-v="1"]');
  await until(page, () => Object.entries(window.__PFLOW_DB__.dump()).some(([k, v]) => k.includes('/dettes-versements/') && v.dette === 'd2' && v.montant === 120), null, 'je viens de les payer : 120 € comptés aujourd\'hui');
  await until(page, () => /Canapé en 10 fois[\s\S]*?soldée le 15/.test(document.getElementById('dt-card').innerText), null, 'carte : dette soldée ce mois-ci');

  // 6. Supprimer une dette (avec ses remboursements), puis « Annuler » : compte identique
  await closed();
  const full = JSON.stringify(await db());
  await page.click('#dt-card [data-id="d1"]'); await opened('Crédit voiture');
  await page.click('[data-act="edit-dette"]'); await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'modifier');
  await page.waitForTimeout(450);
  await page.click('#f-delete'); await page.click('#f-delete');
  await until(page, ks => ks.every(k => !(k in window.__PFLOW_DB__.dump())), [U + 'dettes/d1', U + 'dettes-versements/dv1'], 'dette et remboursements supprimés ensemble');
  await page.click('#toast .toast-undo');
  await until(page, ks => ks.every(k => k in window.__PFLOW_DB__.dump()), [U + 'dettes/d1', U + 'dettes-versements/dv1'], '« Annuler » remet la dette');
  const sorted = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
  check(sorted(await db()) === sorted(JSON.parse(full)), '« Annuler » : compte identique');
  const d0 = await db();
  check(Object.keys(docs).filter(k => /\/(entries|recurring|periodiques|epargne|soldes|jours|hebdo|urssaf|categories|meta)\//.test(k)).every(k => JSON.stringify(d0[k]) === JSON.stringify(docs[k])), 'dettes : rien d\'autre ne bouge dans le compte');
  // 7. Année : catégorie et détail
  await page.locator('[data-act="view"][data-view="annee"]:visible').click();
  await page.waitForTimeout(700);
  noErr(errors, 'dettes');
  await ctx.close();

  // 7 bis. Revue du 20/12/2026 : début et mensualité corrigés ensemble ; effacer un mois qui avait fini une dette ;
  // remboursement en plus retrouvé dans un relevé de banque (même en changeant de mois).
  {
    const D = U + 'dettes/', W = U + 'dettes-versements/';
    const p = await open(cfg, Object.assign({}, fx.docs, {
      [D + 'n1']: { label: 'Prêt futur', total: 1000, mensualite: 150, start: '2026-05', createdAt: 5 },
      [D + 'n2']: { label: 'Petit prêt', total: 500, mensualite: 50, start: '2026-01', createdAt: 6 },
      [W + 'w2']: { dette: 'n2', montant: 350, date: '2026-03-10', createdAt: 7 }, // 3 × 50 + 350 = 500 : finie le 10 mars
      [D + 'n3']: { label: 'Prêt relevé', total: 2000, mensualite: 60, start: '2026-01', createdAt: 8 },
      [W + 'w3']: { dette: 'n3', montant: 321, date: '2026-02-28', createdAt: 9 },
      [W + 'w4']: { dette: 'n3', montant: 123, date: '2026-03-13', createdAt: 10 },
      [U + 'pointages/w4']: { passee: false, createdAt: 11 },
    }), { date: E._date });
    const q = p.page, dbq = () => dump(q);
    await waitApp(q);
    await q.click('#dt-card [data-id="n1"]'); await until(q, () => document.getElementById('panel-title').textContent === 'Prêt futur', null, 'dette à venir ouverte');
    await q.click('[data-act="edit-dette"]'); await until(q, () => !document.getElementById('sheet-bg').hidden, null, 'dette à venir : modifier');
    await q.waitForTimeout(450);
    await q.evaluate(() => { const s = document.getElementById('f-start'); s.value = '2026-01'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
    await q.fill('#f-mens', '100');
    check(clean(await q.locator('#f-preview').innerText()).startsWith('10mois'), 'début et mensualité corrigés : 10 mois à 100 € (' + clean(await q.locator('#f-preview').innerText()) + ')');
    await q.click('#f-save'); await until(q, () => document.getElementById('sheet-bg').hidden, null, 'dette à venir : enregistrée');
    const n1 = (await dbq())[D + 'n1'];
    check(n1.start === '2026-01' && n1.mensualite === 100 && !n1.paliers, 'début et mensualité corrigés ensemble : toute la dette à 100 € (' + JSON.stringify(n1) + ')');
    // Effacer mars : « Petit prêt » n'est plus soldée, c'est dit avant.
    await reglages(q, 'donnees');
    await q.evaluate(() => window.scrollTo(0, 0));
    await q.locator('[data-act="view"][data-view="mois"]:visible').click();
    await q.click('#ctx [data-act="er-menu"]'); await q.locator('.pop [role="option"], .pop button', { hasText: /ffacer/ }).first().click();
    await until(q, () => /Seront effacés/.test((document.getElementById('er-body') || {}).textContent || ''), null, 'effacer mars : récapitulatif');
    const er = await q.locator('#er-body').innerText();
    check(/Dette plus soldée : Petit prêt\. Les mensualités reprendront\./.test(er.replace(/\s+/g, ' ')) && !/Prêt relevé\./.test(er), 'effacer mars : la dette qui reprendrait est annoncée (' + er.replace(/\s+/g, ' ').slice(0, 260) + ')');
    await q.click('#panel-close');
    // Relevé : 321 € notés le 28 février et débités le 2 mars ; 123 € « pas encore passés », débités le 14 mars.
    await reglages(q, 'donnees');
    const tr = (d, a, n) => '<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>' + d + '<TRNAMT>' + a + '<FITID>' + d + n.length + '<NAME>' + n + '</STMTTRN>';
    const ofx = 'OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>' + tr('20260302', -321, 'VIR BANQUE X') + tr('20260314', -123, 'VIR BANQUE X') + tr('20260313', -77.7, 'CB LIBRAIRIE') + '</BANKTRANLIST><LEDGERBAL><BALAMT>900.00<DTASOF>20260315</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
    await q.setInputFiles('#imp-bank', { name: 'releve.ofx', mimeType: 'application/x-ofx', buffer: Buffer.from(ofx, 'utf8') });
    await until(q, () => document.getElementById('panel-title').textContent === 'Importer un relevé' && /déjà dans Pofly/.test(document.getElementById('panel-body').textContent), null, 'relevé : fenêtre');
    check(/2 lignes déjà dans Pofly/.test((await q.locator('#panel-body').textContent()).replace(/[\u00a0\u202f]/g, ' ')), 'relevé : les deux remboursements en plus sont reconnus');
    await q.click('[data-act="imp-go"]');
    await until(q, () => Object.values(window.__PFLOW_DB__.dump()).some(v => v.amount === 77.7), null, 'relevé : importé');
    const di = await dbq();
    check(!Object.entries(di).some(([k, v]) => /\/entries\//.test(k) && (v.amount === 321 || v.amount === 123)), 'relevé : aucun remboursement compté deux fois');
    check(di[U + 'pointages/w4'].passee === true, 'relevé : remboursement « pas encore passé » maintenant passé (sinon retiré deux fois du compte prévu)');
    noErr(p.errors, 'revue des dettes');
    await p.ctx.close();
  }

  // 8. Restaurer une sauvegarde dans un compte où les dettes manquent ; sans dette, aucune carte
  const sans = Object.fromEntries(Object.entries(fx.docs).filter(([k]) => !k.includes('/dettes')));
  let o = await open(cfg, fx.docs, { date: E._date }); await waitApp(o.page); await reglages(o.page, 'donnees');
  const [dl] = await Promise.all([o.page.waitForEvent('download'), o.page.click('[data-act="backup-export"]')]);
  const file = join(OUT, tag.normalize('NFD').replace(/[̀-ͯ]/g, '') + '-dettes.json'); await dl.saveAs(file); await o.ctx.close();
  o = await open(cfg, sans, { date: E._date }); await waitApp(o.page);
  check(await o.page.locator('#dt-card').isHidden(), 'sans dette : pas de carte');
  await reglages(o.page, 'donnees');
  await o.page.setInputFiles('#import-file', file);
  await until(o.page, () => !!document.querySelector('[data-act="restore-go"]'), null, 'restauration proposée');
  await o.page.click('[data-act="restore-go"]');
  await until(o.page, ks => { const d = window.__PFLOW_DB__.dump(); return ks.every(k => k in d); }, Object.keys(fx.docs).filter(k => k.includes('/dettes')), 'restauration : dettes et remboursements remis');
  const r = await dump(o.page);
  check(Object.keys(fx.docs).filter(k => k.includes('/dettes')).every(k => sorted(r[k]) === sorted(fx.docs[k])), 'restauration : à l\'identique, champs inconnus compris');
  noErr(o.errors, 'restauration des dettes');
  await o.ctx.close();
}

const fixtures = readdirSync(join(ROOT, 'tests/fixtures')).filter(f => f.endsWith('.json')).sort((a, b) => { const A = verKey(a), B = verKey(b); for (let i = 0; i < Math.max(A.length, B.length); i++) if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) - (B[i] || 0); return a.localeCompare(b); });
// Patch 6 : catégories, fixe chaque semaine, brouillon du +, didacticiel, rappel du solde, import (tableau et relevé).
// « Annuler le dernier import » : deux touchers. Un rendu encore en attente (données de l'import) peut remettre le bouton
// à zéro entre les deux sur une machine chargée : on attend que tout soit redessiné, puis on vérifie la confirmation.
async function impUndo(page) {
  await page.waitForTimeout(800);
  await page.click('[data-act="imp-undo"]');
  await until(page, () => document.querySelector('[data-act="imp-undo"]').classList.contains('armed'), null, 'annuler l\'import : confirmation demandée');
  await page.click('[data-act="imp-undo"]');
}
async function scenarioPatch6(cfg, fx, tag) {
  const E = fx.expect, U = 'users/uid-test/';
  let { ctx, page, errors } = await open(cfg, fx.docs, { date: E._date });
  await waitApp(page);
  const closed = () => until(page, () => document.getElementById('sheet-bg').hidden, null, 'fenêtre fermée');
  // 1. Catégories devinées d'après le libellé (dépenses seulement), corrigées d'un toucher
  if (await page.locator('#lists [data-act="toggle-fixed"]').getAttribute('aria-expanded') !== 'true') { await page.click('#lists [data-act="toggle-fixed"]'); await page.waitForTimeout(600); }
  const cats = () => page.$$eval('#lists .row', rs => rs.map(r => [r.querySelector('.row-label').firstChild.textContent.trim(), (r.querySelector('.row-meta .cat') || {}).textContent || '']));
  let cs = await cats();
  const catOf = l => (cs.find(c => c[0] === l) || [])[1];
  check(catOf('Loyer') === 'Logement' && catOf('Courses') === '' && catOf('Assurance habitation') === 'Assurances', 'catégories devinées, sauf si c\'est le même mot (' + JSON.stringify(cs) + ')');
  check(!catOf('Facture client A'), 'pas de catégorie pour un revenu');
  await page.locator('#lists .row[data-act="edit-entry"]', { hasText: 'Courses' }).first().click();
  await until(page, () => !document.getElementById('f-cat-field').hidden && document.getElementById('f-cat-txt').textContent === 'Courses · auto', null, 'fenêtre : catégorie « Courses · auto »');
  await page.click('#f-cat');
  await until(page, () => document.querySelectorAll('.pop [role="option"]').length >= 13, null, 'liste des catégories (maison)');
  await page.click('.pop [data-v="famille"]');
  await page.click('#f-save'); await closed();
  let db = await dump(page);
  check(db[U + 'categories/courses'] && db[U + 'categories/courses'].cat === 'famille', 'correction notée pour ce libellé (categories/courses)');
  await page.waitForTimeout(300); cs = await cats();
  check(catOf('Courses') === 'Famille', 'la liste montre la catégorie corrigée');

  // 2. Fixe chaque semaine : 3 dimanches à partir du 15 mars ; dataVersion 2 dans la même écriture
  const reste0 = await page.evaluate(() => document.getElementById('legend').innerText);
  await page.locator('[data-act="add"]:visible').first().click();
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout ouverte');
  check(await page.locator('#freq-seg button:visible').count() === 5, 'fréquence : 5 choix');
  const fb = await page.$$eval('#freq-seg button', bs => bs.filter(b => !b.hidden).map(b => b.scrollWidth <= b.clientWidth + 1));
  check(fb.every(Boolean), 'fréquence : chaque mot tient dans son bouton');
  await page.fill('#f-amount', '35'); await page.fill('#f-label', 'Plein hebdo');
  await page.click('#freq-seg [data-f="semaine"]');
  await until(page, () => /^Dimanche 15/.test(document.getElementById('f-when-txt').textContent) && /3 fois en mars/.test(document.getElementById('f-preview').textContent), null, 'semaine : dimanche 15, 3 fois en mars');
  check((await page.locator('#f-preview').innerText()).includes('105,00'), 'semaine : total du mois (105 €)');
  check((await page.locator('#f-cat-txt').innerText()).startsWith('Transport'), 'catégorie devinée en tapant : Transport');
  await page.click('#f-save'); await closed();
  db = await dump(page);
  const hb = Object.entries(db).filter(([k]) => k.startsWith(U + 'hebdo/'));
  check(hb.length === 1 && hb[0][1].wday === 7 && hb[0][1].start === E._date && hb[0][1].amount === 35 && hb[0][1].end === null, 'fixe hebdo enregistré (' + JSON.stringify(hb) + ')');
  check(db[U + 'meta/settings'].dataVersion === 2 && db[U + 'meta/settings'].pro === true, 'dataVersion 2 écrit, réglages gardés');
  await page.waitForTimeout(900);
  check(await hero(page) === eur(E.mars.compte - 105), 'prévu le 31 : 3 dimanches de moins (' + eur(E.mars.compte - 105) + ')');
  const row = page.locator('#lists .row[data-act="edit-heb"]').first();
  check((await row.innerText()).includes('chaque dimanche · 3 fois') && clean(await row.innerText()).includes(eur(105).replace('-', '')), 'Mois : « chaque dimanche · 3 fois », 105 €');
  check(reste0 !== await page.evaluate(() => document.getElementById('legend').innerText), 'le calcul du mois compte le fixe hebdo');
  await page.locator('[data-act="view"][data-view="fixes"]:visible').click();
  await until(page, () => /\/sem\./.test(document.getElementById('fix-list').innerText) && /chaque dimanche/.test(document.getElementById('fix-list').innerText), null, 'Fixes : « chaque dimanche », 35 €/sem.');
  // Modifier : la fenêtre garde la fréquence, la date de départ revient
  await page.locator('#fix-list .row[data-act="edit-heb"]').first().click();
  await until(page, () => !document.getElementById('sheet-bg').hidden && document.getElementById('f-freq-field').hidden && /^Dimanche 15/.test(document.getElementById('f-when-txt').textContent), null, 'modifier un fixe hebdo : départ repris, fréquence fixe');
  await page.click('#sheet-close'); await closed();

  // 3. Brouillon : toucher le fond garde la saisie ; on navigue, on y revient
  const w0 = await page.evaluate(() => window.__PFLOW_DB__.writes());
  await page.locator('[data-act="add"]:visible').first().click();
  await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout ouverte (brouillon)');
  await page.fill('#f-amount', '12'); await page.fill('#f-label', 'Café');
  await page.click('#sheet-bg', { position: { x: 6, y: 6 } });
  await until(page, () => !document.getElementById('draft').hidden && document.getElementById('draft-txt').textContent.replace(/\s/g, ' ') === 'Brouillon · 12,00 € · Café', null, 'brouillon en pilule : « Brouillon · 12,00 € · Café »');
  await page.locator('[data-act="view"][data-view="annee"]:visible').click();
  check(await page.locator('#draft').isVisible(), 'la pilule reste en changeant d\'écran');
  await page.click('#draft .draft-open');
  await until(page, () => !document.getElementById('sheet-bg').hidden && document.getElementById('f-amount').value === '12' && document.getElementById('f-label').value === 'Café', null, 'brouillon rouvert avec la saisie');
  await page.click('#sheet-close'); await closed();
  check(await page.locator('#draft').isHidden() && await page.evaluate(() => window.__PFLOW_DB__.writes()) === w0, 'brouillon abandonné avec ×, rien d\'enregistré');

  // 4. Année : par catégorie (l'URSSAF dans « Impôts et URSSAF »)
  await page.click('#y-top-mode [data-v="cat"]');
  await until(page, () => /Impôts et URSSAF/.test(document.getElementById('y-top').innerText) && /Logement/.test(document.getElementById('y-top').innerText), null, 'Année : dépenses par catégorie');
  await page.click('#y-top-mode [data-v="lib"]');

  // 5. Didacticiel depuis Réglages : étapes, Suivant, Échap
  await reglages(page, 'compte');
  await page.click('#sub-compte [data-act="tuto-start"]');
  await until(page, () => !document.getElementById('tuto').hidden && /^1 sur \d+$/.test(document.getElementById('tuto-n').textContent), null, 'didacticiel : étape 1');
  check(await page.evaluate(() => location.hash === '#mois' && !document.getElementById('v-mois').hidden), 'didacticiel : sur l\'écran Mois');
  const hole = await page.evaluate(() => { const h = document.querySelector('.tuto-hole').getBoundingClientRect(), t = document.querySelector('#v-mois .hero').getBoundingClientRect(); return h.left <= t.left + 1 && h.right >= t.right - 1 && h.top <= t.top + 1; });
  check(hole, 'didacticiel : le montant principal est mis en lumière');
  await page.click('[data-tuto="next"]');
  await until(page, () => /^2 sur/.test(document.getElementById('tuto-n').textContent), null, 'didacticiel : Suivant');
  await page.screenshot({ path: join(OUT, tag + '-p6-tuto.png') });
  if (cfg.isMobile) {
    // Retour sur l'APK 90 : vers une étape plus bas, la page défile en douceur (pas de saut) et la bulle revient ensuite.
    for (let k = 0; k < 8 && !/opérations/.test(await page.locator('#tuto-t').textContent()); k++) {
      const n0 = await page.locator('#tuto-n').textContent();
      const y0 = await page.evaluate(() => scrollY);
      await page.click('[data-tuto="next"]');
      await until(page, n => document.getElementById('tuto-n').textContent !== n, n0, 'didacticiel : étape suivante');
      const y1 = await page.evaluate(() => scrollY);
      // Téléphone (une colonne) seulement : sur tablette, les opérations sont en haut de la 2e colonne, la visite y remonte.
      if (cfg.viewport.width < 600 && /opérations/.test(await page.locator('#tuto-t').textContent())) check(y1 > y0, 'didacticiel : la visite descend vers les opérations (' + y0 + ' → ' + y1 + ')');
    }
    // Retour arrière puis Suivant : prise de mesures pendant la transition (position À L'ÉCRAN du contenu : depuis
    // l'APK 92, la page saute à sa place et le contenu revient en transform).
    const vis = () => page.evaluate(() => ({ top: Math.round(document.getElementById('v-mois').getBoundingClientRect().top), op: getComputedStyle(document.querySelector('.tuto-bub')).opacity }));
    await page.click('[data-tuto="prev"]'); await page.waitForTimeout(1100);
    const ya = (await vis()).top;
    // Relevé à chaque image pendant 700 ms, pas à un instant fixe : le mouvement attend que tout soit dessiné, plus ou moins longtemps selon l'appareil.
    await page.evaluate(() => { const L = window.__suit = [], t0 = performance.now(), v = document.getElementById('v-mois'), b = document.querySelector('.tuto-bub'); (function f() { L.push([Math.round(v.getBoundingClientRect().top), +getComputedStyle(b).opacity]); if (performance.now() - t0 < 700) requestAnimationFrame(f); })(); });
    await page.enRoute('[data-tuto="next"]'); await page.waitForTimeout(1200);
    const suit = await page.evaluate(() => window.__suit);
    const yb = (await vis()).top;
    // Tablette (deux colonnes) : les deux étapes peuvent être visibles sans défiler, la page ne bouge alors pas du tout.
    const entre = suit.filter(([y]) => Math.min(ya, yb) < y && y < Math.max(ya, yb)), bouge = ya !== yb;
    if (cfg.viewport.width >= 600 && !bouge) check(suit.every(([y]) => y === ya), 'didacticiel : rien à faire défiler, la page ne bouge pas');
    else check(bouge && entre.length > 5, 'didacticiel : défilement progressif à l\'écran (' + ya + ' → ' + yb + ', ' + entre.length + ' images entre les deux)');
    const bas = Math.min(...(bouge ? entre : suit).map(x => x[1])), fondu = suit.filter(([, o]) => o > 0.05 && o < 0.95).length;
    check(bas < 0.1 && fondu > 1, 'didacticiel : la bulle part en fondu pendant le défilement (au plus bas ' + bas + ', ' + fondu + ' images en fondu)');
    check(await page.evaluate(() => getComputedStyle(document.querySelector('.tuto-bub')).opacity) === '1', 'didacticiel : la bulle revient');
  }
  await page.keyboard.press('Escape');
  await until(page, () => document.getElementById('tuto').hidden, null, 'didacticiel : Échap ferme');

  // 6. Rappel du solde : jours choisis dans Réglages (calendrier maison à cocher)
  await reglages(page, 'compte');
  check((await page.locator('#rappel-txt').innerText()) === 'Le dernier jour du mois', 'rappel : le dernier jour du mois d\'office');
  await page.click('#rappel-pick');
  await until(page, () => document.querySelectorAll('.pop-days .cal-d').length === 31, null, 'rappel : 31 jours à cocher');
  await page.click('.pop-days .cal-d[data-d="15"]'); await page.click('.pop-days [data-c="ok"]');
  await until(page, () => document.getElementById('rappel-txt').textContent === 'Le 15 et le dernier jour du mois', null, 'rappel : le 15 et le dernier jour');
  db = await dump(page);
  check(JSON.stringify(db[U + 'meta/settings'].rappelSolde) === '[15,31]', 'rappel : réglage synchronisé [15, 31]');

  // 7. Import d'un tableau CSV : doublon ignoré, sens choisi, annulable
  await reglages(page, 'donnees');
  const csv = 'Date;Quoi;Montant\n07/03/2026;Courses;85,40\n03/03/2026;Pharmacie;12,30\n06/03/2026;Cinéma;9,50\n';
  await page.setInputFiles('#imp-table', { name: 'mes-depenses.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
  await until(page, () => document.getElementById('panel-title').textContent === 'Importer un tableau' && /Ajouter 2 opérations/.test(document.querySelector('[data-act="imp-go"]').textContent), null, 'import tableau : 2 à ajouter (Courses déjà là)');
  check(/1 ligne déjà dans Pofly/.test(await page.locator('#panel-body').innerText()), 'import tableau : doublon signalé');
  check(await page.locator('#imp-sign').isVisible(), 'import tableau : « Dépenses / Revenus » proposé (montants sans signe)');
  // Changer de sens garde le même .seg (sinon sa transition ne se joue pas) et met l'aperçu à jour.
  await page.evaluate(() => { document.getElementById('imp-sign').__garde = 1; });
  await page.click('#imp-sign [data-v="revenu"]');
  await until(page, () => /\+/.test(document.getElementById('imp-trest').textContent), null, 'import tableau : aperçu en revenus');
  check(await page.evaluate(() => document.getElementById('imp-sign').__garde === 1 && document.querySelector('#imp-sign [data-v="revenu"]').getAttribute('aria-pressed') === 'true'), 'import tableau : « Dépenses / Revenus » gardé (pas recréé)');
  await page.click('#imp-sign [data-v="depense"]');
  await page.click('[data-act="imp-go"]');
  await until(page, () => Object.keys(window.__PFLOW_DB__.dump()).filter(k => /\/entries\/imt/.test(k)).length === 2, null, 'import tableau : 2 opérations créées');
  db = await dump(page);
  const ph = Object.values(db).find(v => v.label === 'Pharmacie');
  check(ph && ph.type === 'depense' && ph.amount === 12.3 && ph.date === '2026-03-03' && ph.month === '2026-03', 'import tableau : opération normale (' + JSON.stringify(ph) + ')');
  // Le même fichier une seconde fois : rien de plus
  await page.setInputFiles('#imp-table', { name: 'mes-depenses.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
  await until(page, () => /Rien à ajouter/.test(document.querySelector('[data-act="imp-go"]').textContent), null, 'réimport du même fichier : rien à ajouter');
  await page.click('#panel-close');
  await until(page, () => !document.getElementById('imp-last').hidden, null, 'Réglages : « Annuler le dernier import »');
  await impUndo(page);
  await until(page, () => Object.keys(window.__PFLOW_DB__.dump()).filter(k => /\/entries\/imt/.test(k)).length === 0, null, 'import annulé : opérations retirées');

  // 8. Relevé de banque (OFX) : loyer déjà compté par le fixe, Netflix repéré comme fixe, solde noté
  const tr = (d, a, n) => '<STMTTRN><TRNTYPE>' + (a < 0 ? 'DEBIT' : 'CREDIT') + '<DTPOSTED>' + d + '<TRNAMT>' + a + '<FITID>' + d + n.length + '<NAME>' + n + '</STMTTRN>';
  const ofx = 'OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>' + tr('20260108', -13.49, 'PRLV SEPA NETFLIX') + tr('20260208', -13.49, 'PRLV SEPA NETFLIX') + tr('20260308', -13.49, 'PRLV SEPA NETFLIX') +
    tr('20260305', -500, 'VIR LOYER MARS') + tr('20260312', -40.1, 'CB CARREFOUR 11/03') +
    tr('20260311', 50, 'VIR REMBOURSEMENT') + tr('20260210', -95.37, 'PRLV SEPA URSSAF') + '</BANKTRANLIST><LEDGERBAL><BALAMT>1000.00<DTASOF>20260314</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
  // Avant l'import : URSSAF de janvier « pas encore payée » ; le Remboursement (e3) est « pas encore passé » dans le jeu de données.
  await page.evaluate(u => window.__PFLOW_DB__.set(u + 'urssaf/2026-01', { payee: false, createdAt: 1 }), U);
  await page.setInputFiles('#imp-bank', { name: 'releve.ofx', mimeType: 'application/x-ofx', buffer: Buffer.from(ofx, 'utf8') });
  await until(page, () => document.getElementById('panel-title').textContent === 'Importer un relevé' && /Fixes repérés/.test(document.getElementById('panel-body').textContent), null, 'relevé : fenêtre, fixes repérés');
  const pb = (await page.locator('#panel-body').textContent()).replace(/[\u00a0\u202f]/g, ' ');
  check(/Netflix/.test(pb) && /le 8 de chaque mois/.test(pb), 'relevé : Netflix, le 8 de chaque mois');
  check(/2 lignes déjà dans Pofly/.test(pb), 'relevé : le loyer (fixe) et le Remboursement (opération) sont reconnus');
  check(/URSSAF de janvier 2026 : 95,37 €/.test(pb), 'relevé : URSSAF de janvier payée proposée');
  check(/1 000,00 € le 14 mars/.test(pb), 'relevé : solde proposé');
  check(await page.locator('#imp-rest .imp-line').count() === 1 && (await page.inputValue('#imp-rest .imp-lab')) === 'Carrefour', 'relevé : reste Carrefour, libellé nettoyé');
  await page.click('[data-act="imp-go"]');
  await until(page, () => Object.values(window.__PFLOW_DB__.dump()).some(v => v.label === 'Netflix' && v.start === '2026-01'), null, 'relevé : fixe Netflix créé (depuis janvier)');
  db = await dump(page);
  check(Object.values(db).filter(v => v.label === 'Carrefour' && v.amount === 40.1 && v.type === 'depense').length === 1, 'relevé : opération Carrefour créée');
  check(!Object.entries(db).some(([k, v]) => /\/entries\//.test(k) && /loyer|netflix/i.test(v.label || '')), 'relevé : ni loyer ni Netflix en double');
  check(Object.values(db).some(v => v.montant === 1000 && v.date === '2026-03-14'), 'relevé : solde du 14 mars noté');
  check(db[U + 'pointages/e3'] && db[U + 'pointages/e3'].passee === true, 'relevé : Remboursement retrouvé, passé au nouveau solde (pas compté deux fois)');
  check(db[U + 'urssaf/2026-01'] && db[U + 'urssaf/2026-01'].payee === true && db[U + 'urssaf/2026-01'].montant === 95.37, 'relevé : URSSAF de janvier payée');
  // Annuler : ce qui existait avant l'import est remis tel quel, le reste est retiré.
  await until(page, () => !document.getElementById('imp-last').hidden, null, 'relevé : « Annuler le dernier import »');
  await impUndo(page);
  await until(page, () => !Object.values(window.__PFLOW_DB__.dump()).some(v => v.label === 'Netflix'), null, 'relevé annulé : fixe Netflix retiré');
  db = await dump(page);
  check(JSON.stringify(db[U + 'pointages/e3']) === JSON.stringify({ passee: false, createdAt: 1773216000000 }), 'relevé annulé : pointage du Remboursement remis (' + JSON.stringify(db[U + 'pointages/e3']) + ')');
  check(JSON.stringify(db[U + 'urssaf/2026-01']) === JSON.stringify({ payee: false, createdAt: 1 }), 'relevé annulé : URSSAF de janvier « pas encore » remise (' + JSON.stringify(db[U + 'urssaf/2026-01']) + ')');
  check(!Object.values(db).some(v => v.montant === 1000 && v.date === '2026-03-14') && db[U + 'soldes/s2'] && db[U + 'urssaf/2026-02'] && db[U + 'urssaf/2026-02'].champFutur, 'relevé annulé : solde importé retiré, le reste intact');
  noErr(errors, 'patch 6');
  await ctx.close();

  // 9. Rappel du solde : le dernier jour du mois, à l'ouverture ; « Plus tard »
  ({ ctx, page, errors } = await open(cfg, fx.docs, { date: '2026-03-31', ls: { 'pf-solde-plus-tard': '' } }));
  await waitApp(page);
  await until(page, () => !document.getElementById('panel-bg').hidden && /^Ton\s+solde\s\?$/.test(document.getElementById('panel-title').textContent), null, 'rappel du solde le 31 : « Ton solde ? »');
  await page.click('[data-act="sd-later"]');
  await until(page, () => document.getElementById('panel-bg').hidden && localStorage.getItem('pf-solde-plus-tard') === '2026-03-31', null, 'rappel : « Plus tard » reposera demain');
  noErr(errors, 'rappel du solde');
  await ctx.close();
}

// Patch 8 (jeu le plus récent, date 15/03/2026) : versement libératoire ajouté au taux ; effacer un mois (« ⋯ » de l'écran
// Mois, copie en fichier, « Annuler » = tout remis à l'identique), un jour (Mes données, copie sur Google Drive simulé),
// une année (« ⋯ » de l'écran Année) ; hors ligne rien n'est effacé ; tout remettre à zéro (SUPPRIMER, premier démarrage,
// liste d'accès et apparence gardées) puis « Remettre une copie » = toutes les données identiques.
async function scenarioPatch8(cfg, fx, tag) {
  const U = 'users/uid-test/', S0 = U + 'meta/settings';
  const userKeys = Object.keys(fx.docs).filter(k => k.startsWith(U));
  const gone = (db, ks) => ks.every(k => !(k in db));
  const sameExcept = (db, ks) => userKeys.filter(k => !ks.includes(k)).every(k => JSON.stringify(db[k]) === JSON.stringify(fx.docs[k])) &&
    Object.keys(db).filter(k => k.startsWith(U)).length === userKeys.length - ks.length;
  const fileName = s => join(OUT, (tag + '-' + s).normalize('NFD').replace(/[̀-ͯ]/g, '') + '.json');
  let { ctx, page, errors } = await open(cfg, fx.docs, { date: fx.expect._date, ls: { 'pf-groupe': '1', 'pf-urs-plus-tard': '2026-03-15|2026-02', 'pf-import-uid-test': '{"at":1,"refs":[]}' } });
  await waitApp(page);

  // 1. Versement libératoire : 1,7 % ajouté au taux (21,2 % → 22,9 %), réglé par année, autres réglages intacts
  await reglages(page, 'pro');
  check(clean(await page.locator('#vl-rates').innerText()).includes('2026Non'), 'versement libératoire : « Non » par défaut');
  await page.click('[data-act="vl-open"][data-year="2026"]');
  await until(page, () => !!document.querySelector('.pop [role="option"][data-v="1.7"]'), null, 'versement libératoire : liste maison (4 choix)');
  await page.click('.pop [role="option"][data-v="1.7"]');
  await until(page, () => { const s = window.__PFLOW_DB__.dump()['users/uid-test/meta/settings']; return s.vl && s.vl['2026'] === 1.7; }, null, 'versement libératoire 2026 enregistré (vl)');
  let db = await dump(page);
  const { vl, ...rest } = db[S0];
  check(JSON.stringify(rest) === JSON.stringify(fx.docs[S0]), 'versement libératoire : autres réglages intacts');
  // Attendre le nouveau rendu des Réglages (un rendu par image après la synchronisation) : lu trop tôt, l'ancien texte restait.
  await until(page, a => document.getElementById('sh-pro').textContent.replace(/[\s  ]/g, '').includes(a), '+impôt1,7%', 'Réglages : « Taux 21,2 % + impôt 1,7 % »');
  await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  await until(page, ([a, b]) => { const t = document.getElementById('legend').innerText.replace(/[\s  ]/g, ''); return t.includes(a) && t.includes(b); }, ['22,9%', eur(229)], 'Mois : URSSAF à 22,9 % (229 € au lieu de 212 €)');
  await reglages(page, 'pro');
  await page.click('[data-act="vl-open"][data-year="2026"]');
  await page.click('.pop [role="option"][data-v="0"]');
  await until(page, () => window.__PFLOW_DB__.dump()['users/uid-test/meta/settings'].vl['2026'] === 0, null, 'versement libératoire retiré (0)');
  await page.locator('[data-act="view"][data-view="mois"]:visible').click();
  await until(page, a => document.getElementById('legend').innerText.replace(/[\s  ]/g, '').includes(a), eur(212), 'Mois : URSSAF revenue à 212 €');
  // remet les réglages d'origine pour la suite (comparaisons à l'identique)
  await page.evaluate(([k, v]) => window.__PFLOW_DB__.set ? window.__PFLOW_DB__.set(k, v) : null, [S0, fx.docs[S0]]);

  // 2. Effacer mars depuis « ⋯ » (écran Mois) : récapitulatif, copie en fichier, puis « Annuler »
  await page.click('#ctx [data-act="er-menu"]');
  await until(page, () => !!document.querySelector('.pop [role="option"][data-v="er"]'), null, '« ⋯ » : menu maison');
  check(clean(await page.locator('.pop [role="option"][data-v="er"]').innerText()).includes('Effacermars2026'), '« ⋯ » : « Effacer mars 2026 »');
  await page.click('.pop [role="option"][data-v="er"]');
  await until(page, () => /Seront effacés/.test((document.getElementById('er-body') || {}).textContent || ''), null, 'Effacer mars : récapitulatif chiffré');
  const recap = clean(await page.locator('#er-body').innerText());
  const DVT = userKeys.some(k => k.includes('/dettes-versements/')) ? '1remboursementdedette,' : ''; // patch 10
  const NVT = userKeys.some(k => k.includes('/notes/')) ? ',2soldesnotéset1note' : 'et2soldesnotés'; // patch 12
  check(recap.includes('3opérations,' + DVT + '4mouvementsd\'épargne' + NVT) && recap.includes('Lesfixesrestent'), 'récapitulatif : 3 opérations, 4 mouvements d\'épargne, 2 soldes ; les fixes restent (' + recap.slice(0, 120) + ')');
  const w0 = await page.evaluate(() => window.__PFLOW_DB__.writes());
  await page.waitForTimeout(400);
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === w0, 'rien n\'est effacé avant « Effacer »');
  const avecQui = ks => ks.concat(userKeys.filter(k => (k.startsWith(U + 'qui/') || k.startsWith(U + 'avances/')) && ks.some(x => /\/(entries|epargne|dettes-versements)\//.test(x) && x.split('/').pop() === k.split('/').pop()))); // patch 13 : « Qui ? » part avec l'opération ; patch 17 : qui l'a payée aussi
  const MARS = avecQui(['entries/e1', 'entries/e2', 'entries/e3', 'epargne/ep2', 'epargne/ep3', 'epargne/ep5', 'epargne/ep6', 'soldes/s1', 'soldes/s2', 'pointages/e3'].concat(DVT ? ['dettes-versements/dv1'] : [], userKeys.some(k => k.includes('/notes/')) ? ['notes/2026-03'] : []).map(k => U + k));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="er-do"]')]);
  await until(page, ks => { const d = window.__PFLOW_DB__.dump(); return ks.every(k => !(k in d)); }, MARS, 'mars effacé');
  db = await dump(page);
  check(sameExcept(db, MARS), 'mars : rien d\'autre ne bouge (autres mois, fixes, URSSAF de février, réglages, catégories)');
  await dl.saveAs(fileName('copie-mars'));
  const bk = JSON.parse(readFileSync(fileName('copie-mars'), 'utf8'));
  check(bk.app === 'P-Flow' && bk.entries.length === 6 && bk.epargne.length === 6 && bk.soldes.length === 2, 'copie complète faite juste avant (fichier)');
  await until(page, () => !!document.querySelector('#toast .toast-undo'), null, '« Annuler » proposé');
  await page.click('#toast .toast-undo');
  await until(page, ks => { const d = window.__PFLOW_DB__.dump(); return ks.every(k => k in d); }, MARS, '« Annuler » : mars remis');
  db = await dump(page);
  check(sameExcept(db, []), '« Annuler » : compte identique à avant');
  noErr(errors, 'effacer un mois');

  // 3. Hors ligne : la fenêtre le dit, rien n'est effacé
  await page.evaluate(() => { window.__PFLOW_OFFLINE__ = true; });
  await page.click('#ctx [data-act="er-menu"]');
  await page.click('.pop [role="option"][data-v="er"]');
  await until(page, () => /connecté à internet/.test((document.getElementById('er-body') || {}).textContent || ''), null, 'hors ligne : message clair, rien de proposé');
  check(!(await page.locator('[data-act="er-do"]').count()), 'hors ligne : pas de bouton « Effacer »');
  await page.click('#panel-close');
  await page.evaluate(() => { window.__PFLOW_OFFLINE__ = false; });

  // 4. Année 2026 depuis « ⋯ » (écran Année) : tout ce qui est daté en 2026 part, les fixes restent
  await page.locator('[data-act="view"][data-view="annee"]:visible').click();
  await page.waitForTimeout(400);
  await page.click('#ctx [data-act="er-menu"]');
  await page.click('.pop [role="option"][data-v="er"]');
  await until(page, () => /Seront effacés/.test((document.getElementById('er-body') || {}).textContent || ''), null, 'Effacer 2026 : récapitulatif');
  check(clean(await page.locator('#er-body').innerText()).includes('6opérations,' + DVT + '6mouvementsd\'épargne,2soldesnotés' + (NVT.includes('note') && NVT.includes('1note') ? ',2paiementsURSSAFet1note' : 'et2paiementsURSSAF')), 'année : 6 opérations, 6 mouvements d\'épargne, 2 soldes, 2 paiements URSSAF');
  const Y = avecQui(userKeys.filter(k => /\/(entries|epargne|soldes|pointages|urssaf|dettes-versements|notes)\//.test(k))); // patch 17 : le dernier « C'est remboursé » reste, il a réglé le loyer (un fixe, qui reste)
  await Promise.all([page.waitForEvent('download'), page.click('[data-act="er-do"]')]);
  await until(page, ks => { const d = window.__PFLOW_DB__.dump(); return ks.every(k => !(k in d)); }, Y, '2026 effacée');
  db = await dump(page);
  check(sameExcept(db, Y), 'année : fixes (mensuels, périodiques, hebdo, jours), catégories et réglages intacts');
  await page.click('#toast .toast-undo').catch(() => {});
  await until(page, ks => { const d = window.__PFLOW_DB__.dump(); return ks.every(k => k in d); }, Y, '« Annuler » : 2026 remise');

  // 5. Tout remettre à zéro : SUPPRIMER obligatoire, premier démarrage, liste d'accès et apparence de l'appareil gardées
  await reglages(page, 'donnees');
  await page.click('[data-act="er-reset"]');
  await until(page, () => !!document.getElementById('er-confirm'), null, 'remise à zéro : saisie demandée');
  check(await page.locator('[data-act="er-do"]').isDisabled(), 'remise à zéro : bouton bloqué sans SUPPRIMER');
  await page.fill('#er-confirm', 'supprime');
  check(await page.locator('[data-act="er-do"]').isDisabled(), 'remise à zéro : mot incomplet refusé');
  await page.fill('#er-confirm', 'supprimer');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="er-do"]')]);
  await until(page, () => !document.getElementById('s-onboard').hidden, null, 'remise à zéro : premier démarrage guidé');
  db = await dump(page);
  check(Object.keys(db).every(k => !k.startsWith(U)) && 'allowlist/test@example.invalid' in db, 'remise à zéro : tout le compte vidé, liste d\'accès gardée');
  check(await page.evaluate(() => localStorage.getItem('pf-groupe') === '1' && localStorage.getItem('pf-urs-plus-tard') === null && localStorage.getItem('pf-import-uid-test') === null), 'remise à zéro : clés du compte vidées, réglages de l\'appareil gardés');
  await dl2.saveAs(fileName('copie-tout'));
  noErr(errors, 'remise à zéro');
  await ctx.close();

  // 6. Après le premier démarrage, « Remettre une copie » : toutes les données reviennent à l'identique
  ({ ctx, page, errors } = await open(cfg, { [S0]: fx.docs[S0] }, { date: fx.expect._date }));
  await waitApp(page); await reglages(page, 'donnees');
  await page.setInputFiles('#import-file', fileName('copie-tout'));
  await until(page, () => !document.getElementById('restore-panel').hidden, null, 'copie de la remise à zéro relue');
  await page.click('[data-act="restore-go"]');
  await until(page, ks => { const d = window.__PFLOW_DB__.dump(); return ks.every(k => k in d); }, userKeys, 'copie remise');
  db = await dump(page);
  check(sameExcept(db, []), 'remise à zéro puis copie remise : données identiques');
  await ctx.close();

  // 7. Un jour (Mes données, calendrier maison) avec Google Drive activé : la copie part sur Drive
  const docs = JSON.parse(JSON.stringify(fx.docs));
  docs[S0].sauvegarde = { drive: true, frequence: 'mensuelle', derniere: Date.parse('2026-03-14T12:00:00Z') };
  const opts = { date: fx.expect._date, driveToken: 'jeton-test' };
  ({ ctx, page, errors } = await open(cfg, docs, opts));
  await waitApp(page); await reglages(page, 'donnees');
  await page.click('[data-act="er-mode"][data-v="jour"]');
  await page.click('#er-pick');
  await page.click('.pop [data-c="prev"]');
  await page.click('.pop .cal-d[data-d="12"]');
  check(clean(await page.locator('#er-txt').innerText()) === '12février2026', 'jour choisi au calendrier maison : 12 février 2026');
  await page.click('[data-act="er-open"]');
  await until(page, () => /Seront effacés/.test((document.getElementById('er-body') || {}).textContent || ''), null, 'Effacer le 12 février : récapitulatif');
  check(clean(await page.locator('#er-body').innerText()).includes('1opération.') && clean(await page.locator('#er-body').innerText()).includes('GoogleDrive'), 'jour : 1 opération, copie sur Google Drive');
  await page.click('[data-act="er-do"]');
  await until(page, k => !(k in window.__PFLOW_DB__.dump()), U + 'entries/e4', 'le 12 février effacé');
  db = await dump(page);
  check(userKeys.filter(k => k !== U + 'entries/e4' && k !== U + 'avances/e4' && k !== S0).every(k => JSON.stringify(db[k]) === JSON.stringify(fx.docs[k])), 'jour : rien d\'autre ne bouge (e5 du 3 février gardée)');
  const up = (opts.drive && opts.drive.files || []).filter(f => !f.folder);
  check(up.length === 1 && JSON.parse(up[0].content).entries.length === 6, 'jour : copie complète envoyée sur Google Drive avant');
  noErr(errors, 'effacer un jour');
  await ctx.close();
}

// Patch 9 (sécurité) : tentative d'injection de code. Tous les textes du compte (libellés, noms de comptes, demandes
// d'accès) sont remplacés par du code piégé ; on parcourt tous les écrans et fenêtres : rien ne doit s'exécuter.
async function scenarioPatch9(cfg, fx, tag) {
  const PIEGE = ['<img src=x onerror="window.__xss=1">', '"><svg onload="window.__xss=2">', "'><script>window.__xss=3<\/script>", '<a href="javascript:window.__xss=4">x</a>'];
  let k = 0;
  const trap = v => PIEGE[k++ % PIEGE.length] + ' ' + v;
  const docs = {};
  for (const [p, d] of Object.entries(fx.docs)) {
    const c = JSON.parse(JSON.stringify(d));
    if (p.startsWith('users/') && typeof c.label === 'string') c.label = trap(c.label);
    docs[p] = c;
  }
  docs['demandes/pirate@example.invalid'] = { uid: 'uid-pirate', message: trap('Message'), nom: trap('Nom'), at: Date.parse('2026-03-14') };
  const { ctx, page, errors } = await open(cfg, docs, { date: fx.expect._date, admin: true, ls: { 'pf-groupe': '1' } });
  await waitApp(page);
  const pwned = () => page.evaluate(() => window.__xss || (document.querySelector('img[src="x"],svg[onload],a[href^="javascript"]') ? 'element' : 0));
  for (const v of ['mois', 'fixes', 'annee']) {
    await page.locator('[data-act="view"][data-view="' + v + '"]:visible').click();
    await page.waitForTimeout(400);
    // Ouvre la première ligne cliquable de l'écran (fenêtre de modification ou détail)
    const row = page.locator('#v-' + v + ' button.row:visible').first();
    if (await row.count()) { await row.click().catch(() => {}); await page.waitForTimeout(300); await page.keyboard.press('Escape'); }
  }
  // Patch 10 : toutes les fenêtres d'une dette (détail, remboursement en plus, « C'est soldé ? », modification)
  if (Object.keys(docs).some(p => p.includes('/dettes/'))) {
    await page.locator('[data-act="view"][data-view="mois"]:visible').click(); await page.waitForTimeout(400);
    for (const act of ['dv-open', 'dette-done', 'edit-dette']) {
      await page.locator('#dt-card button.row').first().click(); await page.waitForTimeout(400);
      await page.locator('#panel-body [data-act="' + act + '"]').last().click(); await page.waitForTimeout(400);
      check(!(await pwned()), 'dette piégée : rien ne s\'exécute (' + act + ')');
      await page.keyboard.press('Escape'); await page.waitForTimeout(350);
    }
  }
  for (const sub of ['compte', 'pro', 'donnees', 'admin']) await reglages(page, sub);
  // Recherche de libellés (suggestions sous le champ) dans la fenêtre d'ajout
  check(!(await pwned()), 'code piégé dans les libellés et les demandes : rien ne s\'exécute (' + (await pwned()) + ')');
  // Les textes s'affichent tels quels (échappés), pas transformés en éléments
  check((await page.locator('body').innerText()).includes('<img src=x'), 'le texte piégé s\'affiche comme du texte');
  noErr(errors.filter(e => !/Failed to load resource/.test(e)), 'injection');
  await ctx.close();
}

// Patch 11 : fonds (Réglages → Apparence). Sept tuiles, décor propre à chaque fond, couleur unie (claire ou sombre selon
// le thème), réglage de l'appareil seulement (rien dans le compte), retrouvé après rechargement, fond qui suit les onglets.
// Retour sur l'APK 152 (« micro clignotement » de « Sur mon compte / Reste ») : le fond qui glisse sortait de sa bulle
// pendant ~30 ms. Joue le geste, fige l'animation et la parcourt (toutes les 4 ms) : place laissée dans le cadre, en px
// (négatif = dehors). `ind` = surlignage, `box` = cadre (sélecteurs) ; null = pas d'animation.
async function placeGoutte(page, click, ind, box) {
  await page.waitForTimeout(900); // geste d'avant terminé
  return page.evaluate(async ([click, ind, box]) => {
    const vu = s => [...document.querySelectorAll(s)].find(e => e.offsetWidth);
    vu(click).click();
    for (let i = 0; i < 40; i++) {
      await new Promise(r => requestAnimationFrame(r));
      const el = vu(ind), A = el && el.getAnimations().find(a => !(a instanceof CSSTransition));
      if (!A) continue;
      const tout = [A]; for (let w = el.parentElement; w && w.classList.contains('mv-w'); w = w.parentElement) tout.push(...w.getAnimations()); // patch 14 : la goutte avance dans ses enveloppes
      tout.forEach(a => a.pause());
      const B = vu(box), T = A.effect.getComputedTiming().duration; let min = 99;
      for (let t = 0; t < T; t += 4) { tout.forEach(a => { a.currentTime = t; }); const r = el.getBoundingClientRect(), b = B.getBoundingClientRect(); min = Math.min(min, r.left - b.left, b.right - r.right, r.top - b.top, b.bottom - r.bottom); }
      tout.forEach(a => a.play());
      return +min.toFixed(1);
    }
    return null;
  }, [click, ind, box]);
}
async function scenarioGoutte(cfg, fx) {
  const { ctx, page, errors } = await open(cfg, fx.docs, { date: fx.expect._date });
  await waitApp(page);
  const dans = async (click, ind, box, label) => { const m = await placeGoutte(page, click, ind, box); check(m != null && m >= 1, label + ' : le fond qui glisse reste dans son cadre (' + m + ' px)'); };
  await page.evaluate(() => { document.querySelector('#ctx .pill').dataset.temoin = '1'; });
  await dans('#hero-mode [data-v="reste"]', '#hero-mode .seg-ind', '#hero-mode', 'Mois, vers « Reste »');
  await dans('#hero-mode [data-v="compte"]', '#hero-mode .seg-ind', '#hero-mode', 'Mois, vers « Sur mon compte »');
  check(await page.evaluate(() => !!document.querySelector('#ctx .pill[data-temoin]')), 'Mois : la pilule du haut n\'est pas recréée par la bascule');
  // Barre du bas (téléphone) ou menu de gauche (tablette, PC) : même goutte, aller et retour entre le premier et le dernier onglet.
  const nav = await page.locator('.tabbar').isVisible() ? ['.tabbar', '.tab-ind', '.tab-bg'] : ['.side .nav', '.nav-ind', '.side .nav'];
  await dans(nav[0] + ' [data-view="fixes"]', nav[1], nav[2], 'navigation, Mois → Fixes');
  await dans(nav[0] + ' [data-view="annee"]', nav[1], nav[2], 'navigation, Fixes → Année');
  await page.waitForTimeout(900);
  await dans('#y-mode [data-v="reste"]', '#y-mode .seg-ind', '#y-mode', 'Année, vers « Reste »');
  await dans('#y-mode [data-v="compte"]', '#y-mode .seg-ind', '#y-mode', 'Année, vers « Sur mon compte »');
  await dans('#y-top-mode [data-v="cat"]', '#y-top-mode .seg-ind', '#y-top-mode', 'Année, « Par catégorie »');
  await dans('#y-top-mode [data-v="lib"]', '#y-top-mode .seg-ind', '#y-top-mode', 'Année, « Par libellé »');
  await dans(nav[0] + ' [data-view="mois"]', nav[1], nav[2], 'navigation, Année → Mois');
  // Retour sur l'APK 153 (clignotement à l'arrivée) : un seul fond, jamais remplacé, jamais invisible ; texte immobile.
  await page.waitForTimeout(900);
  const cale = () => page.evaluate(() => { const s = document.getElementById('hero-mode'), i = s.querySelector('.seg-ind').getBoundingClientRect(), b = s.querySelector('[aria-pressed="true"]').getBoundingClientRect(); return Math.max(Math.abs(i.left - b.left), Math.abs(i.right - b.right), Math.abs(i.top - b.top), Math.abs(i.bottom - b.bottom)); });
  const seg = await page.evaluate(async () => {
    const s = document.getElementById('hero-mode'), ind = s.querySelector('.seg-ind'), W = t => new Promise(r => setTimeout(r, t)), B = v => s.querySelector('[data-v="' + v + '"]');
    const vide = e => /, 0\)$|^transparent$/.test(getComputedStyle(e).backgroundColor), out = { vide: 0, autre: 0, texte: 0, n: 0, saut: 0 };
    let x0 = null;
    const voir = () => { out.n++; const i = s.querySelectorAll('.seg-ind'); if (i.length !== 1 || i[0] !== ind) out.autre++; if (!i[0] || i[0].hidden || vide(i[0])) out.vide++; for (const b of s.querySelectorAll('button')) if (b.getAnimations().some(a => !(a instanceof CSSTransition)) || getComputedStyle(b).transform !== 'none') out.texte++; };
    for (const gap of [700, 120, 250, 400, 530, 700]) {
      const avant = ind.getBoundingClientRect().left; B(B('reste').getAttribute('aria-pressed') === 'true' ? 'compte' : 'reste').click();
      await new Promise(r => requestAnimationFrame(r)); // première image : il part de là où il était, même en plein trajet
      out.saut = Math.max(out.saut, Math.abs(ind.getBoundingClientRect().left - avant));
      for (const t0 = performance.now(); performance.now() - t0 < gap;) { await new Promise(r => requestAnimationFrame(r)); voir(); }
    }
    out.fin = ind.getAnimations().length; await W(700); voir();
    return out;
  });
  check(seg.n > 20 && !seg.vide && !seg.autre && !seg.texte, 'bascule, même très rapide : un seul fond, toujours visible, texte immobile (' + JSON.stringify(seg) + ')');
  check(seg.saut < 30, 'bascule en plein trajet : le fond repart de là où il est (' + seg.saut.toFixed(1) + ' px)');
  check(await cale() < 0.1, 'bascule : fond calé sur le bouton choisi');
  check(await page.$$eval('#hero-mode button', bs => bs.every(b => getComputedStyle(b).willChange === 'transform')), 'bascule : une couche fixe par bouton (texte aligné, quel que soit le choix)');
  const vp = page.viewportSize();
  await page.setViewportSize({ width: vp.width - 37, height: vp.height }); await page.waitForTimeout(150);
  check(await cale() < 0.1, 'fenêtre redimensionnée : fond toujours calé');
  await page.setViewportSize(vp); await page.waitForTimeout(150);
  await page.evaluate(() => document.documentElement.style.setProperty('--u', '1.2px')); await page.waitForTimeout(150);
  check(await cale() < 0.1, 'texte agrandi : fond toujours calé');
  await page.evaluate(() => { document.documentElement.style.removeProperty('--u'); const [a, b] = document.querySelectorAll('#hero-mode button'), v = a.getAttribute('aria-pressed'); a.setAttribute('aria-pressed', b.getAttribute('aria-pressed')); b.setAttribute('aria-pressed', v); });
  await page.waitForTimeout(150);
  check(await cale() < 0.1, 'choix changé sans toucher : le fond suit');
  check(await page.evaluate(() => { const r = document.documentElement, s = document.getElementById('hero-mode'); return !r.classList.contains('lg') || (getComputedStyle(s).backdropFilter === 'none' && getComputedStyle(s, '::before').backdropFilter === 'none'); }), 'sélecteur : aucun verre à recalculer pendant qu\'il glisse (patch 14)');
  noErr(errors);
  await ctx.close();
}
async function scenarioPatch11(cfg, fx, tag) {
  const { ctx, page, errors } = await open(cfg, fx.docs, { date: fx.expect._date });
  await waitApp(page);
  const attr = n => page.evaluate(n => document.documentElement.getAttribute(n), n);
  const count = sel => page.evaluate(s => document.querySelectorAll(s).length, sel);
  const bgc = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await reglages(page, 'apparence');
  check(await count('#fonds .fond-t') === 7 && await page.getAttribute('#fonds [data-t="reflets"]', 'aria-pressed') === 'true', 'fonds : 7 tuiles, « Reflets » par défaut');
  const pick = async (k, sel, n, label) => {
    await page.click('#fonds [data-t="' + k + '"]');
    await until(page, ([k, sel, n]) => document.documentElement.getAttribute('data-fond') === k && document.querySelectorAll(sel).length === n, [k, sel, n], label);
  };
  await pick('aurore', '.glow .fx .au', 3, 'Aurore : trois voiles de lumière');
  await pick('halo', '.glow .fx.halo .hr', 2, 'Halo : anneau de lumière et ses ondes');
  check(await count('.glow .fx.halo .ha0, .glow .fx.halo .ha1, .glow .fx.halo .ha2') === 3, 'Halo : trois couches de lumière');
  await pick('lumiere', '.glow .fx.lumiere .rays i', 5, 'Lumière : cinq rayons');
  await pick('crepuscule', '.glow .fx.crepuscule .sun', 1, 'Crépuscule : ciel et soleil');
  check(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg-top').trim()) === await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cr-1').trim()), 'Crépuscule : le haut du ciel colore aussi le haut de l\'écran');
  await pick('soie', '.glow .fx.soie canvas', 4, 'Soie : un canevas par pli');
  check(await page.evaluate(() => { const c = document.querySelector('.glow .fx.soie canvas'); return c.offsetLeft < -40 && c.offsetTop < -40 && c.offsetLeft + c.offsetWidth > innerWidth + 40 && c.offsetTop + c.offsetHeight > innerHeight + 40; }), 'Soie : dessin plus grand que l\'écran (il ondule sans montrer de bord)');
  check(await page.evaluate(() => getComputedStyle(document.querySelector('.glow .b1')).display) === 'none', 'les reflets de « Reflets » sont cachés avec un autre fond');
  await pick('uni', '.glow .fx > *', 0, 'Uni : aucun décor');
  check(!(await page.locator('#teintes').isHidden()) && await attr('data-teinte') === 'neutre', 'Uni : les couleurs apparaissent, « Neutre » par défaut');
  const dark = await attr('data-scheme') === 'dark';
  check(await bgc() === (dark ? 'rgb(0, 0, 0)' : 'rgb(245, 246, 248)'), 'Uni neutre : ' + (dark ? 'noir pur' : 'blanc cassé') + ' (' + await bgc() + ')');
  await page.click('#teintes [data-te="sauge"]');
  await until(page, () => document.documentElement.getAttribute('data-teinte') === 'sauge', null, 'couleur « Sauge » choisie');
  check(await bgc() === (dark ? 'rgb(11, 20, 15)' : 'rgb(234, 241, 236)'), 'fond sauge, version ' + (dark ? 'sombre' : 'claire') + ' (' + await bgc() + ')');
  check(await page.evaluate(() => [localStorage.getItem('pf-fond'), localStorage.getItem('pf-teinte')].join()) === 'uni,sauge', 'fond gardé sur cet appareil');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'fond : rien n\'est écrit dans le compte');
  await page.reload();
  await waitApp(page);
  check(await attr('data-fond') === 'uni' && await attr('data-teinte') === 'sauge', 'fond retrouvé après rechargement');
  // Seul « Reflets » suit la navigation (16 px par onglet) ; les autres fonds restent en place
  await page.locator('[data-act="view"][data-view="annee"]:visible').click();
  await page.waitForTimeout(900);
  check(await page.evaluate(() => document.querySelector('.glow .pan').style.transform) === '', 'Uni : le fond reste en place en changeant d\'onglet');
  await reglages(page, 'apparence');
  await page.click('#fonds [data-t="reflets"]');
  await until(page, () => !document.documentElement.hasAttribute('data-fond') && !document.documentElement.hasAttribute('data-teinte') && getComputedStyle(document.querySelector('.glow .b1')).display !== 'none', null, 'retour à « Reflets »');
  check((await page.evaluate(() => document.querySelector('.glow .pan').style.transform)).includes('-48px'), 'Reflets : décalé selon l\'onglet (Réglages : −48 px)');
  await page.locator('[data-act="view"][data-view="annee"]:visible').click();
  await until(page, () => (document.querySelector('.glow .pan').style.transform || '').includes('-32px'), null, 'Reflets suit les onglets (Année : −32 px)');
  check(await page.isHidden('#teintes'), 'couleurs du fond uni cachées hors « Uni »');
  // Retour du propriétaire (25/12/2026) : Reflets et Halo, d'une seule couleur, suivent entièrement l'accentuation (sans reste de bleu ni de
  // violet) ; les fonds qui ont leurs propres couleurs n'en dépendent pas.
  const teintes = await page.evaluate(() => {
    const d = document.documentElement, p = document.createElement('i'), av = ['data-accent', 'data-fond', 'data-scheme', 'data-noir'].map(a => [a, d.getAttribute(a)]), out = []; document.body.append(p);
    const c = v => { p.style.color = ''; p.style.color = 'var(' + v + ')'; const s = getComputedStyle(p).color, m = s.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number).slice(0, 3), k = s.startsWith('rgb') ? 255 : 1; return m.map(x => x / k); };
    const hue = ([r, g, b]) => { const M = Math.max(r, g, b), n = Math.min(r, g, b), k = M - n; if (k < 0.008) return null; return (60 * (M === r ? ((g - b) / k + 6) % 6 : M === g ? (b - r) / k + 2 : (r - g) / k + 4)) % 360; };
    const set = (a, v) => (v == null ? d.removeAttribute(a) : d.setAttribute(a, v));
    for (const [sc, noir] of [['light', null], ['light', ''], ['dark', null], ['dark', '']]) {
      set('data-scheme', sc); set('data-noir', noir);
      for (const f of [null, 'halo', 'aurore', 'lumiere', 'crepuscule', 'soie', 'uni']) {
        set('data-fond', f); set('data-accent', null); const V = ['--bg', '--bg-top', ...(f ? ['--au-a', '--lu-src', '--cr-1', '--so-1'] : [])], ref = V.map(v => c(v).join()).join('|');
        for (const a of ['violet', 'rose', 'rouge', 'orange', 'ambre', 'vert', 'turquoise', 'graphite']) {
          set('data-accent', a); const nom = [sc, noir == null ? '' : 'noir', f || 'reflets', a].join(' ');
          if (f && f !== 'halo') { if (V.map(v => c(v).join()).join('|') !== ref) out.push(nom + ' : change'); continue; }
          const h = hue(c('--accent'));
          for (const v of ['--bg', '--bg-top', '--glow', '--glow-2', ...(f ? ['--ha-core', '--ha-ring', '--ha-out', '--ha-wave'] : [])]) {
            const q = c(v), x = hue(q); if (x == null || (sc === 'dark' && noir === '' && v.startsWith('--bg'))) continue;
            const e = Math.abs((x - h + 540) % 360 - 180); if (e > 45) out.push(nom + ' ' + v + ' : ' + Math.round(e) + '°');
            if (a === 'graphite' && v.startsWith('--bg') && Math.max(...q) - Math.min(...q) > 0.03) out.push(nom + ' ' + v + ' : pas gris');
          }
        }
      }
    }
    av.forEach(([a, v]) => set(a, v)); p.remove(); return out;
  });
  check(!teintes.length, 'fonds et accentuation' + (teintes.length ? ' : ' + teintes.slice(0, 8).join(' ; ') : ''));
  noErr(errors, 'fonds');
  await ctx.close();
}

// Patch 12 : budgets, but d'épargne, note du mois, quatre graphiques, repères (jeu 0.2.1).
async function scenarioPatch12(cfg, fx, tag) {
  const U = 'users/uid-test/', E = fx.expect, vue = (p, v) => p.locator('[data-act="view"][data-view="' + v + '"]:visible').click();
  const docs = Object.assign({}, fx.docs, {
    // Données abîmées ou piégées : ignorées, jamais exécutées.
    [U + 'budgets/transport']: { montant: 'beaucoup', createdAt: 1 },
    [U + 'budgets/inconnue']: { montant: 50, createdAt: 1 },
    [U + 'buts/abime']: { montant: 50, createdAt: 9e12 },
    [U + 'buts/piege']: { compte: 'LDDS', montant: -5, createdAt: 9e12 },
    [U + 'notes/2026-02']: { texte: 42, createdAt: 1 },
    // Mars 2025, hors de la fenêtre chargée : lu à part pour « Face à 2025 ».
    [U + 'entries/an1']: { type: 'depense', label: 'Courses', amount: 200, urssaf: false, date: '2025-03-04', month: '2025-03', createdAt: 1 },
    [U + 'entries/an2']: { type: 'revenu', label: 'Prime 2025', amount: 1000, urssaf: false, date: '2025-03-05', month: '2025-03', createdAt: 1 },
  });
  const { ctx, page, errors } = await open(cfg, docs, { date: E._date });
  await waitApp(page);
  const db = () => dump(page), txt12 = sel => page.locator(sel).innerText().then(clean), writes = () => page.evaluate(() => window.__PFLOW_DB__.writes());
  const opened = t => until(page, x => !document.getElementById('panel-bg').hidden && document.getElementById('panel-title').textContent.replace(/\s/g, ' ').trim() === x, t, 'fenêtre « ' + t + ' »');
  const closed = () => until(page, () => document.getElementById('panel-bg').hidden, null, 'fenêtre refermée');
  const same = (a, b) => JSON.stringify(a, Object.keys(a || {}).sort()) === JSON.stringify(b, Object.keys(b || {}).sort());
  const undo = async (k, v0, label) => { await until(page, k => !(k in window.__PFLOW_DB__.dump()), k, label + ' : retiré'); await page.click('#toast .toast-undo'); await until(page, k => k in window.__PFLOW_DB__.dump(), k, label + ' : remis'); check(JSON.stringify((await db())[k]) === JSON.stringify(v0), label + ' : remis à l\'identique'); };
  const menu = async t => { await page.evaluate(() => scrollTo(0, 0)); await page.click('#ctx [data-act="er-menu"]'); await page.locator('.pop [role="option"]', { hasText: t }).click(); };

  // 1. Cartes
  let c = await txt12('#bg-card');
  check(c.includes('Logement80€deplus680€sur600€') && c.includes('Courses25,40€deplus105,40€sur80€·seulementenmars') && c.includes('Assurancesreste400€0€sur400€'), 'budgets : reste, dépassement, fixes comptés, mars à part (' + c + ')');
  check(!c.includes('Transport') && await page.locator('#bg-card .bg-row').count() === 3, 'budgets : donnée abîmée ou catégorie inconnue ignorée');
  c = await txt12('#ep-card');
  check(c.includes('sur2000€') && c.includes('But:87€/moisjusqu\'endécembre2026') && c.includes('sur5000€') && c.includes('Butatteint') && !/LDDS.*sur/.test(c), 'épargne : buts, par mois, atteint, but abîmé ignoré (' + c + ')');
  check(await page.locator('#ep-card .but-item .bar i').first().evaluate(e => e.style.width).then(w => w === '100%' || w === '61%'), 'épargne : barre du but');
  check((await txt12('#note-card')).includes('Devis<b>210€</b>') && await page.locator('#note-card b').count() === 0, 'note : texte affiché tel quel, jamais exécuté');
  await page.click('#ctx [data-act="prev-month"]');
  await until(page, () => document.getElementById('note-card').hidden && /60 € sur 100|reste 100/.test(document.getElementById('bg-card').innerText.replace(/[\u00a0\u202f]/g, ' ')), null, 'février : pas de note, budget Courses de tous les mois (100 €)');
  await page.click('#back-today');

  // 2. Budget : ajout par « ⋯ », modification, retrait
  await menu('Ajouter un budget'); await opened('Budget');
  await page.click('[data-act="bg-save"]');
  check((await page.locator('#bg-error').innerText()).includes('catégorie'), 'budget : catégorie demandée');
  await page.click('[data-act="bg-cat"]'); await page.locator('.pop [role="option"]', { hasText: 'Loisirs' }).click();
  await page.click('[data-act="bg-save"]');
  check((await page.locator('#bg-error').innerText()).includes('montant'), 'budget : montant demandé');
  await page.fill('#bg-amount', '120,50'); await page.click('[data-act="bg-save"]'); await closed();
  let b = (await db())[U + 'budgets/loisirs'];
  check(b && b.montant === 120.5 && b.createdAt > 0 && Object.keys(b).length === 2, 'budget : document exact (' + JSON.stringify(b) + ')');
  await page.click('#bg-card [data-k="logement"]'); await opened('Budget');
  check(await page.inputValue('#bg-amount') === '600' && (await txt12('#panel-body')).includes('D\'habitude:500€parmois'), 'budget : montant et moyenne des 3 mois d\'avant');
  await page.click('[data-act="bg-scope"][data-v="mois"]'); await page.fill('#bg-amount', '700'); await page.click('[data-act="bg-save"]'); await closed();
  b = (await db())[U + 'budgets/logement'];
  check(b.montant === 600 && b.mois['2026-03'] === 700 && b.champFutur === 'budget à conserver', 'budget : un seul mois changé, champ inconnu gardé (' + JSON.stringify(b) + ')');
  await page.click('#bg-card [data-k="courses"]'); await opened('Budget');
  check(await page.locator('[data-act="bg-scope"][data-v="mois"]').getAttribute('aria-pressed') === 'true', 'budget : « Seulement mars » déjà choisi');
  await page.click('[data-act="bg-scope"][data-v="tous"]'); await page.fill('#bg-amount', '90'); await page.click('[data-act="bg-save"]'); await closed();
  b = (await db())[U + 'budgets/courses'];
  check(b.montant === 90 && b.mois['2026-03'] === null, 'budget : tous les mois, mars reprend ce montant');
  const a0 = (await db())[U + 'budgets/assurances'];
  await page.click('#bg-card [data-k="assurances"]'); await opened('Budget');
  await page.click('[data-act="bg-del"]'); check(U + 'budgets/assurances' in (await db()), 'budget : confirmation demandée'); await page.click('[data-act="bg-del"]');
  await undo(U + 'budgets/assurances', a0, 'budget');
  await page.click('#bg-card [data-k="logement"]'); await opened('Budget');
  await page.click('[data-act="bg-del"]'); await page.click('[data-act="bg-del"]');
  await until(page, k => window.__PFLOW_DB__.dump()[k].mois['2026-03'] === null, U + 'budgets/logement', 'budget de mars retiré : celui de tous les mois reste');
  check((await db())[U + 'budgets/logement'].montant === 600, 'budget : 600 € tous les mois gardés');

  // 3. But d'épargne
  await page.locator('#ep-card .row', { hasText: 'LDDS' }).click(); await opened('LDDS');
  await page.click('[data-act="bt-open"]'); await opened('But · LDDS');
  await page.click('[data-act="bt-save"]');
  check((await page.locator('#bt-error').innerText()).includes('montant'), 'but : montant demandé');
  await page.fill('#bt-amount', '1000');
  check((await txt12('#bt-info')) === 'Ilmanque660€.', 'but : ce qu\'il manque, sans date (' + await txt12('#bt-info') + ')');
  await page.click('[data-act="bt-date"]'); await page.locator('.pop .cal-m', { hasText: /^Sept/ }).click();
  check((await txt12('#bt-info')) === 'Ilmanque660€:110€parmoisjusqu\'enseptembre2026.', 'but : 110 € par mois pendant 6 mois (' + await txt12('#bt-info') + ')');
  await page.click('[data-act="bt-save"]'); await closed();
  const bk = Object.entries(await db()).filter(([k, v]) => k.startsWith(U + 'buts/') && v.compte === 'LDDS' && v.montant > 0);
  check(bk.length === 1 && bk[0][1].montant === 1000 && bk[0][1].date === '2026-09', 'but : document exact (' + JSON.stringify(bk) + ')');
  await page.locator('#ep-card .row', { hasText: 'Livret A' }).click(); await opened('Livret A');
  await page.click('[data-act="bt-open"]'); await opened('But · Livret A');
  await page.click('[data-act="bt-nodate"]'); await page.fill('#bt-amount', '1500'); await page.click('[data-act="bt-save"]'); await closed();
  const b1 = (await db())[U + 'buts/b1'];
  check(b1.montant === 1500 && b1.date === null && b1.champFutur === 'but à conserver' && Object.keys(await db()).filter(k => k.startsWith(U + 'buts/')).length === 5, 'but : celui du compte est modifié, jamais un deuxième (' + JSON.stringify(b1) + ')');
  await page.locator('#ep-card .row', { hasText: 'Livret A' }).click(); await opened('Livret A');
  await page.click('[data-act="bt-open"]'); await opened('But · Livret A');
  await page.click('[data-act="bt-del"]'); await page.click('[data-act="bt-del"]');
  await undo(U + 'buts/b1', b1, 'but');

  // 4. Note du mois
  await page.click('#note-card'); await opened('Note de mars');
  check((await page.inputValue('#nt-text')).startsWith('Révision') && /^\d+\/500$/.test(await txt12('#nt-count')), 'note : texte et compteur');
  await page.fill('#nt-text', 'x'.repeat(700));
  check((await page.inputValue('#nt-text')).length === 500 || (await page.evaluate(() => document.getElementById('nt-text').maxLength)) === 500, 'note : 500 caractères au plus');
  await page.fill('#nt-text', 'Pneus à changer'); await page.click('[data-act="nt-save"]'); await closed();
  const n0 = (await db())[U + 'notes/2026-03'];
  check(n0.texte === 'Pneus à changer' && n0.champFutur === 'note à conserver' && n0.createdAt === fx.docs[U + 'notes/2026-03'].createdAt, 'note : modifiée, champ inconnu gardé');
  await menu('Modifier la note'); await opened('Note de mars');
  await page.click('[data-act="nt-del"]'); await page.click('[data-act="nt-del"]');
  await undo(U + 'notes/2026-03', n0, 'note');

  // 5. Rien d'autre n'a bougé, et les graphiques n'écrivent rien
  const D1 = await db(), autres = o => Object.fromEntries(Object.entries(o).filter(([k]) => !/\/(budgets|buts|notes)\//.test(k) && k.startsWith('users/')));
  check(same(autres(D1), autres(docs)) && Object.keys(autres(docs)).every(k => JSON.stringify(D1[k]) === JSON.stringify(docs[k])), 'opérations, fixes, épargne et réglages : identiques');
  const W0 = await writes();

  // 6. Face à l'an dernier : mars 2025 lu à part
  await until(page, () => !document.getElementById('casc-mode').hidden, null, 'interrupteur « Face à 2025 » affiché');
  await page.evaluate(() => { window.__seg = document.getElementById('casc-mode'); window.__ind = window.__seg.querySelector('.seg-ind'); });
  await page.click('#casc-mode [data-v="an"]');
  await until(page, () => document.getElementById('legend').classList.contains('an'), null, 'comparaison affichée');
  c = await txt12('#legend');
  check(c.includes('Revenusnets' + '238€deplus' + eur(1238) + eur(1000)) && c.includes('Dépenses495€deplus' + eur(875.4) + eur(380)), 'mars 2026 face à mars 2025 (' + c + ')');
  check((await txt12('#an-leg')).includes('mars2026,encours') && (await txt12('#an-leg')).includes('mars2025'), 'comparaison : les deux mois nommés, le mois en cours signalé');
  check(await page.evaluate(() => window.__seg.isConnected && window.__seg.querySelector('.seg-ind') === window.__ind), 'interrupteur : même élément, même fond (animation)');
  await page.click('#ctx [data-act="next-month"]');
  await until(page, () => document.getElementById('casc-mode').hidden && !document.getElementById('legend').classList.contains('an'), null, 'mois à venir : pas de comparaison');
  await page.click('#back-today');
  await until(page, () => document.getElementById('legend').classList.contains('an'), null, 'retour : comparaison gardée');
  await page.click('#casc-mode [data-v="mois"]');
  await until(page, () => /URSSAF/.test(document.getElementById('legend').innerText), null, 'retour au calcul du mois');

  // 7. Calendrier des dépenses
  await page.click('[data-act="month-cal"]');
  await until(page, () => !!document.querySelector('.pop-mcal .dots'), null, 'calendrier : opérations par défaut');
  await page.evaluate(() => { window.__mc = document.getElementById('mc-mode'); });
  await page.click('#mc-mode [data-v="dep"]');
  await until(page, () => !!document.querySelector('.mcal.heat .hq4') && window.__mc === document.getElementById('mc-mode'), null, 'calendrier : dépenses, même interrupteur'); await calme(page);
  check((await txt12('.heat-leg')).includes(eur(E.mars.dep) + 'enmars'), 'calendrier : total = dépenses du mois (' + await txt12('.heat-leg') + ')');
  check(clean(await page.locator('.mcal [data-d="5"]').innerText()) === '5530', 'calendrier : le 5, loyer et crédit = 530 € (' + clean(await page.locator('.mcal [data-d="5"]').innerText()) + ')');
  await page.locator('.pop-mcal [data-mc="prev"]').click();
  await until(page, () => /février/i.test(document.querySelector('.pop-mcal .cal-title').textContent) && !!document.querySelector('.mcal.heat') && window.__mc === document.getElementById('mc-mode'), null, 'calendrier : février, toujours en dépenses');
  await page.click('#mc-mode [data-v="ops"]'); await until(page, () => !document.querySelector('.mcal.heat'), null, 'calendrier : retour aux opérations');
  await page.keyboard.press('Escape'); await until(page, () => !document.querySelector('.pop-mcal'), null, 'calendrier refermé');
  await page.click('#back-today');

  // 8. Année : anneau et courbe
  await vue(page, 'annee');
  await until(page, () => !!document.querySelector('#y-top .top-row'), null, 'Année : barres par défaut');
  await page.click('#y-top-type [data-v="anneau"]');
  await until(page, () => document.querySelectorAll('#y-top .ring circle').length > 1 && document.querySelector('#y-top-mode [data-v="cat"]').getAttribute('aria-pressed') === 'true', null, 'anneau : passe « Par catégorie »');
  const ring = await page.evaluate(() => { const R = document.querySelectorAll('#y-top .ring-row'), C = document.querySelectorAll('#y-top .ring circle'); return { n: R.length, c: C.length, coul: new Set(Array.from(C, x => getComputedStyle(x).stroke)).size, tour: Array.from(C).reduce((a, x) => a + parseFloat(x.getAttribute('stroke-dasharray')) + 3, 0) / (2 * Math.PI * 84), tot: document.querySelector('.ring-c b').textContent }; });
  check(ring.n === ring.c && ring.n <= 7 && ring.coul === ring.c && Math.abs(ring.tour - 1) < 0.02, 'anneau : 7 parts au plus, une couleur chacune, tour complet (' + JSON.stringify(ring) + ')');
  check(clean(ring.tot) === clean(new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(E.annee2026.dep + E.annee2026.urssaf)), 'anneau : total des dépenses et de l\'URSSAF (' + ring.tot + ')');
  await page.locator('#y-top .ring-row').first().click(); await opened('Logement'); await page.keyboard.press('Escape'); await closed();
  if (await page.locator('#y-top .ring-row[data-k="reste"]').count()) { await page.click('#y-top .ring-row[data-k="reste"]'); await opened('Autres'); check(await page.locator('#panel-body .top-row').count() > 1, 'anneau : détail d\'« Autres »'); await page.keyboard.press('Escape'); await closed(); }
  await page.click('#y-top-mode [data-v="lib"]');
  await until(page, () => !!document.querySelector('#y-top .top-row') && document.querySelector('#y-top-type [data-v="barres"]').getAttribute('aria-pressed') === 'true', null, '« Par libellé » : barres');
  await page.click('#y-top-mode [data-v="cat"]');
  await until(page, () => !!document.querySelector('#y-top .ring'), null, '« Par catégorie » : l\'anneau choisi revient');
  await page.evaluate(() => { window.__gt = document.getElementById('y-chart-type'); });
  await page.click('#y-chart-type [data-v="courbe"]');
  await until(page, () => !!document.querySelector('#chart .ln') && !document.querySelector('#chart .b-pos') && window.__gt === document.getElementById('y-chart-type'), null, 'courbe du compte à la place des barres');
  const v3 = await page.evaluate(() => document.querySelector('#chart .ln-v').textContent), pts = await page.evaluate(() => document.querySelector('#chart .ln.fut').getAttribute('d').split(/[ML]/).length - 1);
  check(clean(v3) === '973€' && pts === 10, 'courbe : mars à 973 €, prévisions en pointillés jusqu\'en décembre (' + v3 + ', ' + pts + ')');
  check((await txt12('#y-period')).includes('pointillés') && (await txt12('#chart-legend')).includes('Prévu'), 'courbe : légende');
  check(await page.evaluate(() => /-\d/.test(document.querySelector('#chart').textContent.replace(/−/g, '-')) === !!document.querySelector('#chart .courbe .neg')), 'courbe : rouge seulement sous 0');
  await page.locator('#chart .bar-g[data-i="2"] .b-hit').scrollIntoViewIfNeeded(); await page.waitForTimeout(500); // un défilement encore en cours refermerait la bulle
  await page.locator('#chart .bar-g[data-i="2"] .b-hit').click();
  await until(page, () => !document.getElementById('bubble').hidden && /Mars 2026/.test(document.getElementById('bubble').textContent), null, 'courbe : la bulle du mois marche');
  await page.evaluate(() => { const r = document.querySelector('#y-mode [data-v="reste"]'); r.scrollIntoView({ block: 'center' }); }); await page.click('#y-mode [data-v="reste"]');
  // Retour du 22/12/2026 : le choix du graphique existe aussi pour « Reste de chaque mois » (même élément, même choix).
  await until(page, () => /^Reste/.test(document.getElementById('chart-title').textContent) && !document.getElementById('y-chart-type').hidden && window.__gt === document.getElementById('y-chart-type') && !!document.querySelector('#chart .ln') && !!document.querySelector('#chart .avg-line'), null, '« Reste de chaque mois » : courbe et reste moyen');
  check((await txt12('#y-period')).includes('pointillés') && (await txt12('#chart-legend')).includes('Restemoyen'), 'courbe du reste : légende');
  await page.click('#y-chart-type [data-v="barres"]');
  await until(page, () => !!document.querySelector('#chart .b-pos, #chart .b-neg') && !document.querySelector('#chart .ln'), null, '« Reste de chaque mois » : barres');
  await page.click('#y-chart-type [data-v="courbe"]'); await until(page, () => !!document.querySelector('#chart .ln'), null, '« Reste de chaque mois » : courbe de nouveau');
  await page.click('[data-act="prev-year"]');
  await until(page, () => /2025/.test(document.querySelector('#ctx h1').textContent) && !document.getElementById('y-mode') && !document.getElementById('y-chart-type').hidden && !!document.querySelector('#chart .ln'), null, '2025, sans aucun solde noté : le choix du graphique est là, en courbe');
  await page.click('[data-act="next-year"]'); await until(page, () => /2026/.test(document.querySelector('#ctx h1').textContent) && !!document.getElementById('y-mode'), null, 'retour en 2026');
  await page.click('#y-mode [data-v="compte"]'); await until(page, () => !!document.querySelector('#chart .ln'), null, '« Sur mon compte » : la courbe revient');

  // 9. Repères
  check((await txt12('#y-rep')).includes('Tonlogement') && !(await page.isHidden('#y-rep')), 'Année : bilan des repères');
  await vue(page, 'mois'); await until(page, () => window.__REPOS__(), null, 'écran Mois posé'); // patch 14 : ce qui est sous l'écran se dessine une fois le mouvement fini
  check(!(await page.isHidden('#rp-card')) && await page.locator('#rp-card .rp-line').count() === 1, 'Mois : un seul repère');
  await page.click('#rp-card [data-act="info"]');
  await until(page, () => /pas un conseil personnalisé/.test(document.getElementById('rp-card').innerText), null, 'repère : source et « pas un conseil personnalisé »');
  await page.click('#rp-card [data-act="rep-hide"]');
  await until(page, () => document.getElementById('rp-card').hidden && localStorage.getItem('pf-reperes') === '2026-03', null, 'repère masqué ce mois-ci');
  await page.reload(); await waitApp(page);
  check(await page.isHidden('#rp-card'), 'repère : toujours masqué après rechargement');
  check(await page.evaluate(() => localStorage.getItem('pf-graphes')) === '{"mois":"mois","cal":"ops","top":"anneau","annee":"courbe"}', 'graphiques : choix gardés sur l\'appareil (' + await page.evaluate(() => localStorage.getItem('pf-graphes')) + ')');
  await vue(page, 'annee'); await until(page, () => !!document.querySelector('#y-top .ring') && !!document.querySelector('#chart .ln') && !document.getElementById('y-rep').hidden, null, 'Année : anneau, courbe et bilan retrouvés');
  await reglages(page, 'compte');
  await page.locator('#rep-toggle').click(); await vue(page, 'annee'); await until(page, () => document.getElementById('y-rep').hidden, null, 'repères coupés dans Réglages');
  await reglages(page, 'compte'); await page.locator('#rep-toggle').click(); await vue(page, 'mois');
  await until(page, () => !document.getElementById('rp-card').hidden, null, 'repères remis : la carte revient');
  // Effacer mars : la note part avec le mois, les budgets et les buts restent.
  check(await writes() === 0 && W0 > 0, 'graphiques et repères : rien d\'écrit dans le compte');
  await menu('Effacer'); await until(page, () => /Seront effacés/.test(document.getElementById('panel-body').innerText), null, 'effacer mars : récapitulatif');
  check((await txt12('#er-body')).includes('1note') && !/budget|but/.test(await txt12('#er-body')), 'effacer mars : la note est annoncée, pas les budgets ni les buts (' + await txt12('#er-body') + ')');
  await page.keyboard.press('Escape'); await closed();
  noErr(errors, 'patch 12');
  await ctx.close();

  // 10. Lecture seule : rien à toucher
  const o2 = await open(cfg, Object.assign({}, fx.docs, { [U + 'meta/settings']: Object.assign({}, fx.docs[U + 'meta/settings'], { dataVersion: 99 }) }), { date: E._date });
  await waitApp(o2.page);
  check(await o2.page.locator('#bg-card [data-act="bg-open"]:not([disabled])').count() === 0 && await o2.page.isDisabled('#note-card'), 'lecture seule : budgets et note visibles, pas modifiables');
  noErr(o2.errors, 'patch 12, lecture seule');
  await o2.ctx.close();

  // 11. Copie puis restauration : budgets, buts et note remis à l'identique ; éléments piégés d'un fichier refusés
  const K = ['budgets/courses', 'buts/b1', 'notes/2026-03'].map(k => U + k), part = Object.assign({}, fx.docs); K.forEach(k => delete part[k]);
  let o3 = await open(cfg, fx.docs, { date: E._date });
  await waitApp(o3.page); await reglages(o3.page, 'donnees');
  const [dl] = await Promise.all([o3.page.waitForEvent('download'), o3.page.click('[data-act="backup-export"]')]);
  const file = join(OUT, tag.normalize('NFD').replace(/[\u0300-\u036f]/g, '') + '-patch12.json'); await dl.saveAs(file); await o3.ctx.close();
  const bk12 = JSON.parse(readFileSync(file, 'utf8'));
  check(['budgets', 'buts', 'notes'].every(k => bk12[k].length === E.nb[k]), 'copie : budgets, buts et notes dedans');
  bk12.budgets.push({ id: 'loisirs', montant: -3 }, { id: '__proto__', montant: 5 }, { id: 'sante', montant: 5, mois: { hier: 3 } }); bk12.buts.push({ id: 'z', compte: '', montant: 5 }, { id: '../x', compte: 'A', montant: 5 });
  bk12.categories.push({ id: 'courses', cat: 'constructor' }); bk12.notes.push({ id: '2026-01', texte: 'y'.repeat(5000) }, { id: 'partout', texte: 'a' });
  o3 = await open(cfg, part, { date: E._date }); await waitApp(o3.page); await reglages(o3.page, 'donnees');
  await o3.page.setInputFiles('#import-file', { name: 'copie.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bk12)) });
  await until(o3.page, () => !document.getElementById('restore-panel').hidden, null, 'restauration : résumé');
  const rt = clean(await o3.page.locator('#restore-panel').innerText());
  check(rt.includes('1budget,1butd\'épargneet1note'), 'restauration : annonce ce qui manque (' + rt.slice(-420) + ')');
  await o3.page.click('[data-act="restore-go"]');
  await until(o3.page, ks => { const d = window.__PFLOW_DB__.dump(); return ks.every(k => k in d); }, K, 'restauration : remis');
  const d3 = await dump(o3.page), users = o => Object.keys(o).filter(k => k.startsWith('users/')).sort();
  check(K.every(k => JSON.stringify(d3[k]) === JSON.stringify(fx.docs[k])) && JSON.stringify(users(d3)) === JSON.stringify(users(fx.docs)), 'restauration : à l\'identique, rien de piégé ajouté (' + users(d3).filter(k => !(k in fx.docs)).join() + ' | ' + K.filter(k => JSON.stringify(d3[k]) !== JSON.stringify(fx.docs[k])).map(k => k + JSON.stringify(d3[k])).join() + ')');
  noErr(o3.errors, 'patch 12, restauration');
  await o3.ctx.close();
}

// Patch 13 : foyer à plusieurs sur un seul compte, « Qui ? », part de chacun, didacticiel et mini-visite (jeu 0.2.2).
async function scenarioPatch13(cfg, fx, tag) {
  const U = 'users/uid-test/', SET = U + 'meta/settings', E = fx.expect, D = { date: E._date };
  const vue = (p, v) => p.locator('[data-act="view"][data-view="' + v + '"]:visible').click(), T = (p, sel) => p.locator(sel).first().innerText().then(clean);
  const qui = async p => Object.fromEntries(Object.entries(await dump(p)).filter(([k]) => k.startsWith(U + 'qui/')).map(([k, v]) => [k.slice((U + 'qui/').length), v]));
  const byLabel = async (p, col, label) => Object.entries(await dump(p)).filter(([k, v]) => k.startsWith(U + col + '/') && v.label === label).map(([k, v]) => [k.split('/').pop(), v]);
  const parts = p => p.$$eval('#pc-card .pc-row', rs => Object.fromEntries(rs.map(r => { const a = r.querySelector('.row-amt'), v = Number(a.firstChild.textContent.replace(/[^\d,]/g, '').replace(',', '.')); return [r.querySelector('.row-label').textContent, a.classList.contains('neg') ? -v : v]; })));
  const same = (a, b) => Object.keys(b).every(k => Math.abs(a[k] - b[k]) < 0.005) && Object.keys(a).length === Object.keys(b).length;
  const sheetShut = p => until(p, () => document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout refermée');
  const panelShut = p => until(p, () => document.getElementById('panel-bg').hidden, null, 'fenêtre refermée');
  const ajoute = async (p, type, montant, libelle, o = {}) => { // o.q : personne touchée ; o.f : fréquence
    await p.locator('[data-act="add"]:visible').first().click(); await until(p, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout');
    await p.click('#type-seg [data-type="' + type + '"]'); if (o.f) await p.click('#freq-seg [data-f="' + o.f + '"]');
    await p.fill('#f-amount', montant); await p.fill('#f-label', libelle);
    if (o.q != null) await p.click('#qui-seg [data-q="' + o.q + '"]');
    if (o.vu) o.vu.r = await p.evaluate(() => ({ q: document.querySelector('#qui-seg [aria-pressed="true"]').dataset.q, urs: !document.getElementById('f-urssaf-row').hidden }));
    if (type === 'dette') await p.fill('#f-mens', '50');
    await p.evaluate(() => document.getElementById('f-save').click()); await sheetShut(p); await answerPassed(p);
  };

  // 1. Part de chacun : chiffres exacts, somme = reste du mois, détail, partage
  let { ctx, page, errors } = await open(cfg, fx.docs, D);
  await waitApp(page);
  let P = await parts(page);
  check(same(P, E.foyer.egal), 'part de chacun, parts égales (' + JSON.stringify(P) + ')');
  check(Math.abs(P.Ana + P.Bob - E.mars.reste) < 0.005, 'la somme des parts est le reste du mois');
  await page.evaluate(() => { window.__pc = document.getElementById('pc-card'); });
  await page.locator('#pc-card .pc-row', { hasText: 'Bob' }).click();
  await until(page, () => !!document.querySelector('#pc-card .cascade'), null, 'détail ouvert');
  let c = await T(page, '#pc-card .cascade');
  check(c.includes('Revenusnets100,00€') && c.includes('Sapartducommun50%350,00€') && c.includes('Dépensesperso155,40€') && c.includes('Épargne30,00€') && c.includes('Ilmanque435,40€'), 'détail de Bob (' + c + ')');
  await page.locator('#pc-card .pc-row', { hasText: 'Bob' }).click();
  await until(page, () => !document.querySelector('#pc-card .cascade'), null, 'détail refermé');
  const badge = async t => page.locator('#lists .row', { hasText: t }).first().locator('.av.b').allInnerTexts();
  check((await badge('Courses')).join() === 'B' && (await badge('Facture client A')).join() === 'A' && (await badge('Remboursement')).join() === 'B', 'pastilles : à qui est chaque opération');
  await page.locator('#lists [data-act="toggle-fixed"]').click(); await until(page, () => /Loyer/.test(document.getElementById('lists').innerText), null, 'charges fixes dépliées');
  check((await badge('Loyer')).length === 0 && (await badge('Boulangerie')).join() === 'A' && (await badge('Crédit voiture')).join() === 'B', 'pastilles : rien pour une charge commune, dette comprise');
  await reglages(page, 'foyer');
  check(!(await T(page, '#fy-vide')) || await page.isHidden('#fy-vide'), 'foyer : pas d\'écran vide');
  check((await T(page, '#fy-list')).includes('AnaAuto-entrepreneur·URSSAF21,2%') && (await T(page, '#fy-list')).includes('BobParticulier'), 'foyer : personnes et profils (' + await T(page, '#fy-list') + ')');
  await page.click('#partage-seg [data-v="revenus"]');
  await until(page, k => window.__PFLOW_DB__.dump()[k].foyer.partage === 'revenus', SET, 'partage selon les revenus enregistré');
  await until(page, () => /96/.test(document.getElementById('fy-part').textContent), null, 'aperçu du mois à jour'); // le rendu suit l'écriture à l'image d'après
  c = await T(page, '#fy-part');
  check(c.includes('Ana96%669,24€') && c.includes('Bob4%30,76€'), 'partage selon les revenus (' + c + ')');
  let s = (await dump(page))[SET];
  check(s.foyer.champFutur === 'foyer à conserver' && s.foyer.membres.mA.champFutur === 'personne à conserver' && s.foyer.membres.mB.nom === 'Bob' && s.pro === true && s.objectif === 300, 'réglages : seul le partage change, champs inconnus gardés');
  await vue(page, 'mois');
  P = await parts(page);
  check(same(P, E.foyer.revenus) && Math.abs(P.Ana + P.Bob - E.mars.reste) < 0.005, 'part de chacun selon les revenus (' + JSON.stringify(P) + ')');
  check(await page.evaluate(() => window.__pc.isConnected), 'carte : même élément d\'un rendu à l\'autre');
  await page.click('#ctx [data-act="next-month"]'); await page.waitForTimeout(500);
  const L = Object.fromEntries((await legend(page)).map(([k, v]) => [k.replace(/\s*\(.*\)/, ''), num(v)])); P = await parts(page);
  check(Math.abs(P.Ana + P.Bob - ('Reste' in L ? L.Reste : -L['Il manque'])) < 0.005, 'mois à venir : la somme suit (' + JSON.stringify(P) + ')');
  await vue(page, 'annee');
  await until(page, () => !document.getElementById('y-pc').hidden, null, 'Année : part de chacun');
  const yr = await page.$$eval('#y-pc .pc-row .row-amt', as => as.reduce((x, a) => x + (a.classList.contains('neg') ? -1 : 1) * Number(a.firstChild.textContent.replace(/[^\d,]/g, '').replace(',', '.')), 0));
  check(Math.abs(yr - E.annee2026.reste) < 0.005, 'Année : la somme des parts est le reste de l\'année (' + yr + ')');
  await page.screenshot({ path: join(OUT, tag + '-p13-annee.png') });
  noErr(errors, 'patch 13, affichage'); await ctx.close();

  // 2. « Qui ? » à l'ajout et à la modification : documents exacts, rien d'autre ne bouge
  ({ ctx, page, errors } = await open(cfg, fx.docs, D)); await waitApp(page);
  const q0 = await qui(page), vu = {};
  await ajoute(page, 'depense', '12,50', 'Boîte');
  check(Object.keys(await qui(page)).length === 6, 'dépense commune : rien de plus à écrire');
  await ajoute(page, 'depense', '30', 'Coiffeur', { q: 'mB' });
  let e = (await byLabel(page, 'entries', 'Coiffeur'))[0], q = await qui(page);
  check(q[e[0]] && q[e[0]].membre === 'mB' && q[e[0]].createdAt > 0 && Object.keys(q[e[0]]).length === 2 && !('membre' in e[1]) && Object.keys(e[1]).sort().join() === 'amount,createdAt,date,label,month,type,urssaf', 'dépense de Bob : attribution à part, opération au format d\'avant (' + JSON.stringify([e, q[e[0]]]) + ')');
  await ajoute(page, 'depense', '31', 'coiffeur', { vu });
  check(vu.r.q === 'mB', 'même libellé : Bob est proposé');
  await ajoute(page, 'revenu', '700', 'Mission', { vu });
  check(vu.r.q === 'mA' && vu.r.urs && (await byLabel(page, 'entries', 'Mission'))[0][1].urssaf === true, 'revenu : l\'auto-entrepreneur est proposé, avec l\'URSSAF');
  await ajoute(page, 'revenu', '900', 'Paie', { q: 'mB', vu });
  e = (await byLabel(page, 'entries', 'Paie'))[0]; q = await qui(page);
  check(!vu.r.urs && e[1].urssaf === false && q[e[0]].membre === 'mB', 'revenu d\'un particulier : pas d\'URSSAF');
  await ajoute(page, 'depense', '15', 'Musique', { q: 'mA', f: 'mois' });
  const fixe = (await byLabel(page, 'recurring', 'Musique'))[0];
  check((await qui(page))[fixe[0]].membre === 'mA', 'fixe mensuel d\'Ana');
  await ajoute(page, 'depense', '4', 'Journal', { q: 'mB', f: 'semaine' });
  check((await qui(page))[(await byLabel(page, 'hebdo', 'Journal'))[0][0]].membre === 'mB', 'fixe hebdo de Bob');
  await ajoute(page, 'dette', '500', 'Vélo', { q: 'mB' });
  check((await qui(page))[(await byLabel(page, 'dettes', 'Vélo'))[0][0]].membre === 'mB', 'dette de Bob');
  await ajoute(page, 'epargne', '25', 'Livret A', { q: 'mB' });
  e = (await byLabel(page, 'epargne', 'Livret A')).find(x => x[1].amount === 25);
  check(e && (await qui(page))[e[0]].membre === 'mB', 'épargne de Bob');
  P = await parts(page); const L2 = Object.fromEntries((await legend(page)).map(([k, v]) => [k.replace(/\s*\(.*\)/, ''), num(v)]));
  check(Math.abs(P.Ana + P.Bob - ('Reste' in L2 ? L2.Reste : -L2['Il manque'])) < 0.005, 'après ajouts : la somme des parts est toujours le reste (' + JSON.stringify(P) + ')');
  // Modifier : passer « Courses » en commun, sans toucher à l'opération ni à son champ inconnu
  await page.locator('#lists .row', { hasText: 'Courses' }).first().click(); await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'opération ouverte');
  check(await page.locator('#qui-seg [aria-pressed="true"]').getAttribute('data-q') === 'mB', 'modification : Bob est coché');
  await page.click('#qui-seg [data-q=""]'); await page.evaluate(() => document.getElementById('f-save').click()); await sheetShut(page);
  q = await qui(page); const e2 = (await dump(page))[U + 'entries/e2'];
  check(q.e2.membre === 'commun' && q.e2.createdAt === q0.e2.createdAt && JSON.stringify(e2, Object.keys(e2).sort()) === JSON.stringify(fx.docs[U + 'entries/e2'], Object.keys(e2).sort()), 'Courses en commun : l\'opération est identique (' + JSON.stringify(q.e2) + ')');
  // Un fixe d'avant dont le montant change : le nouveau fixe garde sa personne
  await vue(page, 'fixes'); await page.locator('#fix-list .row', { hasText: 'Boulangerie' }).click(); await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fixe ouvert');
  await page.click('#sheet-close'); await sheetShut(page);
  await page.locator('#fix-list .row', { hasText: 'Aide' }).click(); await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fixe ouvert');
  await page.fill('#f-amount', '120'); await page.evaluate(() => document.getElementById('f-save').click()); await sheetShut(page);
  const aides = await byLabel(page, 'recurring', 'Aide'); q = await qui(page);
  check(aides.length === 2 && aides.every(([id]) => q[id] && q[id].membre === 'commun'), 'fixe coupé en deux : les deux gardent « commun »');
  // Supprimer puis annuler : l'attribution revient avec l'opération
  await vue(page, 'mois'); await page.locator('#lists .row', { hasText: 'Remboursement' }).click(); await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'opération ouverte');
  await page.click('#f-delete'); await page.click('#f-delete'); await page.click('#toast .toast-undo');
  await until(page, k => k in window.__PFLOW_DB__.dump(), U + 'entries/e3', 'suppression annulée');
  await until(page, () => /Remboursement/.test(document.getElementById('lists').innerText), null, 'opération de nouveau dans la liste');
  check((await qui(page)).e3.membre === 'mB' && (await badge('Remboursement')).join() === 'B', 'annuler : toujours à Bob');
  noErr(errors, 'patch 13, saisie'); await ctx.close();

  // 3. Réglages → Foyer depuis zéro (compte d'avant), limites, textes piégés, retrait
  const avant = Object.fromEntries(Object.entries(fx.docs).filter(([k]) => !k.startsWith(U + 'qui/'))); avant[SET] = Object.assign({}, avant[SET]); delete avant[SET].foyer;
  ({ ctx, page, errors } = await open(cfg, avant, D)); await waitApp(page);
  check(await page.isHidden('#pc-card') && await page.locator('.av').filter({ visible: true }).count() === 0, 'sans foyer : rien ne change dans Mois');
  await page.locator('[data-act="add"]:visible').first().click(); await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout');
  check(await page.isHidden('#f-qui-field'), 'sans foyer : pas de « Qui ? »'); await page.click('#sheet-close'); await sheetShut(page);
  await reglages(page, 'foyer');
  const membre = async (nom, o = {}) => {
    await calme(page); await page.locator('[data-act="mb-add"]:visible').click(); await until(page, () => !document.getElementById('panel-bg').hidden, null, 'nouvelle personne');
    await page.fill('#mb-nom', nom); if (o.pro != null) await page.click('#mb-pro [data-v="' + o.pro + '"]'); if (o.taux != null) await page.fill('#mb-taux', o.taux);
    await page.click('[data-act="mb-save"]');
  };
  await membre(' '); check((await T(page, '#mb-error')).includes('prénom'), 'prénom demandé'); check(clean(await page.locator('#panel-title').innerText()) === 'Commencepartoi', 'première personne : « Commence par toi »');
  check(await page.locator('#mb-pro [aria-pressed="true"]').getAttribute('data-v') === '1' && await page.inputValue('#mb-taux') === '21,2', 'première personne : profil et taux du compte');
  await page.click('#mb-pro [data-v="0"]'); await page.fill('#mb-nom', 'Zoé'); await page.click('[data-act="mb-save"]');
  check((await T(page, '#mb-error')).includes('auto-entrepreneur') && (await dump(page))[SET].pro === true, 'compte auto-entrepreneur : « Particulier » seul ne coupe pas l\'URSSAF');
  await page.click('#mb-pro [data-v="1"]'); await page.click('[data-act="mb-save"]'); await panelShut(page);
  s = (await dump(page))[SET]; const z = Object.entries(s.foyer.membres)[0];
  check(z[1].nom === 'Zoé' && z[1].pro === true && !('taux' in z[1]) && s.taux['2026'] === 21.2 && s.pro === true && s.champFutur === avant[SET].champFutur, 'première personne enregistrée, taux du compte inchangé (' + JSON.stringify(s.foyer) + ')');
  check(await page.isHidden('#fy-partage') && (await T(page, '#fy-note')).includes('autrepersonne'), 'une seule personne : pas de partage');
  await membre('zoe'); check((await T(page, '#mb-error')).includes('déjàpris'), 'même prénom refusé'); await page.click('#panel-close'); await panelShut(page);
  await membre('<img src=x onerror=window.__pwn=1>'); await panelShut(page);
  check(await page.evaluate(() => !window.__pwn && !document.querySelector('#fy-list img')) && (await T(page, '#fy-list')).includes('<imgsrc=xonerror=w'), 'prénom piégé : affiché tel quel, jamais exécuté');
  check(await page.isVisible('#fy-partage'), 'deux personnes : partage affiché');
  const m0 = Object.keys((await dump(page))[SET].foyer.membres).find(k => k !== z[0]);
  await page.click('[data-act="mb-open"][data-id="' + m0 + '"]'); await page.fill('#mb-nom', 'Ivo');
  check(await page.isHidden('#mb-taux-field') && await page.locator('#mb-coul .dot.taken').count() === 1, 'particulier : pas de taux ; la couleur de Zoé est prise');
  // Deux auto-entrepreneurs, chacun son taux : le taux du compte et les montants d'avant ne changent pas
  await page.click('#mb-pro [data-v="1"]'); await page.click('[data-act="mb-save"]'); check((await T(page, '#mb-error')).includes('taux'), 'deuxième auto-entrepreneur : son taux est demandé');
  await page.fill('#mb-taux', '12,3'); await page.click('[data-act="mb-save"]'); await panelShut(page);
  s = (await dump(page))[SET];
  check(s.foyer.membres[m0].taux['2026'] === 12.3 && s.taux['2026'] === 21.2 && s.foyer.membres[z[0]].nom === 'Zoé', 'deuxième auto-entrepreneur : taux à lui');
  await vue(page, 'mois');
  const avantL = Object.fromEntries((await legend(page)).map(([k, v]) => [k.replace(/\s*\(.*\)/, ''), num(v)]));
  check(avantL.URSSAF === E.mars.urssaf && Math.abs(avantL.Reste - E.mars.reste) < 0.005, 'montants d\'avant inchangés');
  await ajoute(page, 'revenu', '1000', 'Atelier', { q: m0 });
  check(Math.abs(num((await legend(page)).find(([k]) => k.startsWith('URSSAF'))[1]) - (E.mars.urssaf + 123)) < 0.005 && (await T(page, '#lists .row:has-text("Atelier")')).includes('URSSAF−123,00€'.replace('−', (await T(page, '#lists .row:has-text("Atelier")')).includes('−123') ? '−' : '-')), 'URSSAF : chacun à son taux (' + JSON.stringify(await legend(page)) + ')');
  // Relecture d'avant la 0.2.2 : cumul de l'année identique après un retrait (les mois à une seule personne manquaient).
  const sommeAn = async () => { await vue(page, 'annee'); await page.waitForTimeout(1300); // le bas de l'Année se dessine après l'arrivée de l'écran
    return page.$$eval('#y-pc .pc-row .row-amt', as => Math.round(as.reduce((t, a) => { const x = a.firstChild.textContent; return t + (a.classList.contains('neg') ? -1 : 1) * Number(x.replace(/[^\d,]/g, '').replace(',', '.')); }, 0) * 100) / 100); };
  const an0 = await sommeAn();
  // Retirer : confirmation, le passé garde son nom, « Annuler », et la personne qui revient retrouve ses opérations
  await reglages(page, 'foyer'); await page.click('[data-act="mb-open"][data-id="' + m0 + '"]'); await page.click('[data-act="mb-del"]');
  check(!(await dump(page))[SET].foyer.membres[m0].off, 'retrait : confirmation demandée'); await page.click('[data-act="mb-del"]');
  await until(page, ([k, m]) => window.__PFLOW_DB__.dump()[k].foyer.membres[m].off === true, [SET, m0], 'retirée, jamais effacée');
  await vue(page, 'mois');
  check(Object.keys(await parts(page)).join() === 'Zoé,Ivo' && Math.abs(num((await legend(page)).find(([k]) => k.startsWith('URSSAF'))[1]) - (E.mars.urssaf + 123)) < 0.005, 'retrait : ce mois-ci ne change pas, son opération reste à son nom');
  await page.click('#ctx [data-act="prev-month"]'); await until(page, () => document.getElementById('pc-card').hidden, null, 'mois sans opération à son nom : une seule personne, plus de carte');
  const an1 = await sommeAn(); check(an0 !== 0 && an1 === an0, 'Année : « Part de chacun » complète après un retrait (' + an0 + ' → ' + an1 + ')');
  await reglages(page, 'foyer'); await membre('Ivo', { pro: 1, taux: '12,3' }); await panelShut(page);
  s = (await dump(page))[SET]; check(Object.keys(s.foyer.membres).length === 2 && s.foyer.membres[m0].off === false && s.foyer.membres[m0].retour >= s.foyer.membres[m0].retire, 'la même personne revient, pas de doublon');
  // Retirer la première : ses revenus d'avant, jamais notés à son nom, ne passent pas à l'autre
  await vue(page, 'mois'); if (await page.locator('#ctx [data-act="this-month"]').count()) await page.click('#ctx [data-act="this-month"]'); else await page.click('#ctx [data-act="next-month"]');
  await until(page, () => !document.getElementById('pc-card').hidden, null, 'mars de nouveau'); const P0 = await parts(page);
  await reglages(page, 'foyer'); await page.click('[data-act="mb-open"][data-id="' + z[0] + '"]'); await page.click('[data-act="mb-del"]'); await page.click('[data-act="mb-del"]');
  await until(page, ([k, m]) => window.__PFLOW_DB__.dump()[k].foyer.membres[m].off === true, [SET, z[0]], 'première personne retirée');
  await vue(page, 'mois'); await page.waitForTimeout(300); P = await parts(page);
  check(same(P, P0), 'première personne retirée : la part de chacun de mars ne change pas (' + JSON.stringify([P0, P]) + ')');
  await page.click('#toast .toast-undo').catch(() => {});
  noErr(errors, 'patch 13, réglages'); await ctx.close();

  // 4. Copie et restauration sur un compte vide : attributions et personnes ; éléments piégés refusés
  ({ ctx, page, errors } = await open(cfg, fx.docs, D)); await waitApp(page); await reglages(page, 'donnees');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="backup-export"]')]);
  const file = join(OUT, tag.normalize('NFD').replace(/[\u0300-\u036f]/g, '') + '-patch13.json'); await dl.saveAs(file);
  const bk = JSON.parse(readFileSync(file, 'utf8')); check(bk.format === 9 && bk.qui.length === E.nb.qui && bk.settings.foyer.membres.mB.nom === 'Bob', 'copie : personnes et attributions dedans');
  // Effacer mars : les attributions des opérations effacées partent avec elles, celles des fixes et les personnes restent
  await vue(page, 'mois'); await page.click('#ctx [data-act="er-menu"]'); await page.locator('.pop [role="option"]', { hasText: 'Effacer' }).click();
  await until(page, () => !!document.querySelector('[data-act="er-do"]'), null, 'effacer mars : récapitulatif');
  await Promise.all([page.waitForEvent('download'), page.click('[data-act="er-do"]')]); await panelShut(page);
  q = await qui(page); check(Object.keys(q).sort().join() === 'd1,h1,r3' && (await dump(page))[SET].foyer.membres.mA.nom === 'Ana', 'effacer mars : ' + Object.keys(q).join());
  noErr(errors, 'patch 13, effacer'); await ctx.close();
  bk.qui.push({ id: 'zz', membre: 5 }, { id: '../x', membre: 'mA' }, { id: 'yy', membre: 'a/b' }); bk.settings.foyer.membres.mC = { nom: '   ' }; bk.settings.foyer.membres['a/b'] = { nom: 'Piège' }; bk.settings.pro = false;
  const vide = { [SET]: { pro: true, taux: { 2026: 21.2 }, periodicite: 'mensuelle', createdAt: 1, epargne: true, dataVersion: 2 } };
  ({ ctx, page, errors } = await open(cfg, vide, D)); await waitApp(page); await reglages(page, 'donnees');
  await page.setInputFiles('#import-file', { name: 'copie.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bk)) });
  await until(page, () => !document.getElementById('restore-panel').hidden, null, 'restauration : résumé');
  check((await T(page, '#restore-panel')).includes('lespersonnesdufoyer'), 'restauration : annonce les personnes'); await page.click('[data-act="restore-go"]');
  await until(page, k => k in window.__PFLOW_DB__.dump(), U + 'qui/e2', 'restauration : remis');
  const r = await dump(page); q = await qui(page);
  check(Object.keys(q).length === E.nb.qui && Object.keys(r[SET].foyer.membres).sort().join() === 'mA,mB' && r[SET].pro === true, 'restauration : rien de piégé, réglages gardés (' + JSON.stringify(r[SET].foyer) + ')');
  await vue(page, 'mois'); await until(page, () => !document.getElementById('pc-card').hidden, null, 'restauration : part de chacun');
  check(same(await parts(page), E.foyer.egal), 'restauration : mêmes parts'); noErr(errors, 'patch 13, restauration'); await ctx.close();

  // 5. Didacticiel complet et mini-visite : chaque nouveauté a son étape, rien n'est écrit
  const visite = async p => { const out = []; await until(p, () => !document.getElementById('tuto').hidden, null, 'visite ouverte'); for (let k = 1; k < 40; k++) { // une étape à la fois : le texte change une fois le trou arrivé
    await until(p, k => document.getElementById('tuto').hidden || document.getElementById('tuto-n').textContent.startsWith(k + ' sur '), k, 'visite : étape ' + k); await p.waitForTimeout(250);
    const t = await p.evaluate(() => (document.getElementById('tuto').hidden ? null : document.getElementById('tuto-t').textContent)); if (!t) break; out.push(t); await p.click('[data-tuto="next"]'); } return out.join('\n'); };
  ({ ctx, page, errors } = await open(cfg, avant, D)); await waitApp(page); await reglages(page, 'compte'); await page.click('#sub-compte [data-act="tuto-start"]');
  let v = await visite(page);
  check(['dette', 'budget', 'note', 'calendrier', 'but', 'courbe', 'Foyer', 'Un problème', 'se supprime dans Mon compte'].every(w => v.includes(w)) && !v.includes('Qui'), 'didacticiel : toutes les fonctions (' + v.split('\n').length + ' étapes)');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'didacticiel : rien d\'écrit'); noErr(errors, 'didacticiel'); await ctx.close();
  ({ ctx, page, errors } = await open(cfg, fx.docs, Object.assign({ news: true, ls: { 'pf-nouveautes': '0.2.0-beta' } }, D))); await waitApp(page);
  await until(page, () => !!document.querySelector('#panel-body [data-act="tuto-news"]'), null, 'nouveautés : mini-visite proposée'); await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, tag + '-p13-nouveautes.png') }); await page.click('[data-act="tuto-news"]');
  v = await visite(page);
  check(v.includes('Qui') && v.includes('prénom') && v.includes('budget') && !v.includes('dette') && !v.includes('Ton URSSAF') && !v.includes('chaque semaine'), 'mini-visite : seulement ce qui est arrivé depuis la version vue ici (' + v + ')');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'mini-visite : rien d\'écrit'); noErr(errors, 'mini-visite'); await ctx.close();
}

// Patch 13, suite : foyer partagé, idées et votes, espace administrateur, suivi de l'appli.
async function scenarioPartage(cfg, fx, tag) {
  const U = 'users/uid-test/', V = 'users/uid-ana/', SET = U + 'meta/settings', D = { date: fx.expect._date }, F = 'partages/uid-ana_test@example.invalid';
  const T = (p, sel) => p.locator(sel).first().innerText().then(clean), vue = (p, v) => p.locator('[data-act="view"][data-view="' + v + '"]:visible').click();
  const ana = Object.fromEntries(Object.entries(fx.docs).map(([k, v]) => [k.replace(U, V), v])); // le foyer d'Ana = le jeu d'essai
  const moi = { [SET]: { pro: false, taux: {}, periodicite: 'mensuelle', createdAt: 1, dataVersion: 1 }, [U + 'entries/x1']: { type: 'depense', label: 'Mon café', amount: 3, urssaf: false, date: D.date, month: D.date.slice(0, 7), createdAt: 1 } };
  const fiche = o => ({ [F]: Object.assign({ de: 'uid-ana', email: 'test@example.invalid', nom: 'Ana', membre: 'mB', at: 1767225600000 }, o) });
  const deMoi = d => JSON.stringify(Object.entries(d).filter(([k]) => k.startsWith(U)).sort()), panelShut = p => until(p, () => document.getElementById('panel-bg').hidden, null, 'fenêtre refermée');
  const ajoute = async (p, type, montant, libelle) => {
    await p.locator('[data-act="add"]:visible').first().click(); await until(p, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout');
    await p.click('#type-seg [data-type="' + type + '"]'); await p.fill('#f-amount', montant); await p.fill('#f-label', libelle);
    const q = await p.evaluate(() => { const b = document.querySelector('#qui-seg [aria-pressed="true"]'); return b ? b.dataset.q : null; });
    await p.evaluate(() => document.getElementById('f-save').click()); await until(p, () => document.getElementById('sheet-bg').hidden, null, 'fenêtre d\'ajout refermée'); return q;
  };

  // 1. Invité : invitation, rejoindre, modifier le foyer, revenir chez soi, accès retiré à distance
  let { ctx, page, errors } = await open(cfg, Object.assign({}, ana, moi, fiche({})), D);
  await waitApp(page);
  await until(page, () => /Foyer partagé/.test(document.getElementById('panel-title').textContent), null, 'invitation proposée à l\'ouverture');
  check((await T(page, '#panel-body')).includes('Anat\'invitedanssonfoyer') && (await dump(page))[F].invite === undefined, 'invitation : rien n\'est accepté sans un geste');
  const chezMoi0 = deMoi(await dump(page));
  await page.click('[data-act="inv-oui"]');
  await until(page, () => /152,60/.test(document.getElementById('legend').textContent.replace(/[\s\u202f\u00a0]/g, '')) || /Ana/.test(document.getElementById('pc-card').textContent), null, 'foyer d\'Ana ouvert');
  let db = await dump(page);
  check(db[F].invite === 'uid-test' && db[F].de === 'uid-ana' && db[F].membre === 'mB', 'invitation acceptée : seul « invite » est ajouté');
  check((await T(page, '#lists')).includes('Courses') && !(await T(page, '#lists')).includes('Moncafé'), 'le foyer d\'Ana s\'affiche, pas mon compte');
  await panelShut(page);
  check(await ajoute(page, 'depense', '8', 'Pain') === '', 'dépense : en commun, comme chez Ana');
  check(await ajoute(page, 'revenu', '100', 'Vide-grenier') === 'mB', 'revenu : la personne invitée est proposée d\'abord');
  db = await dump(page);
  const pain = Object.entries(db).find(([, v]) => v.label === 'Pain'), vg = Object.entries(db).find(([, v]) => v.label === 'Vide-grenier');
  check(pain[0].startsWith(V + 'entries/') && vg[0].startsWith(V + 'entries/') && db[V + 'qui/' + vg[0].split('/').pop()].membre === 'mB', 'ajouts écrits dans le foyer partagé');
  check(deMoi(db) === chezMoi0, 'mon propre compte n\'a pas bougé');
  await reglages(page, 'donnees');
  check(await page.isHidden('#drive-box') && await page.isHidden('[data-act="er-reset"]') && await page.isVisible('[data-act="backup-export"]'), 'chez Ana : ni Drive ni « Tout effacer », la copie en fichier reste');
  await page.evaluate(() => { const b = document.querySelector('[data-act="er-reset"]'); b.click(); });
  check(await page.evaluate(() => document.getElementById('panel-bg').hidden), '« Tout effacer » forcé chez Ana : rien ne s\'ouvre');
  await reglages(page, 'foyer');
  check(await page.isHidden('#fy-tel') && await page.locator('#fy-compte-seg [aria-pressed="true"]').innerText() === 'Foyer de Ana', 'réglages : le foyer ouvert est montré, pas d\'invitation à faire à sa place');
  check(await page.evaluate(() => localStorage.getItem('pf-compte-uid-test')) === 'uid-ana', 'compte ouvert retenu sur l\'appareil');
  noErr(errors, 'rejoindre un foyer'); await ctx.close();
  ({ ctx, page, errors } = await open(cfg, Object.assign({}, ana, moi, fiche({ invite: 'uid-test' })), Object.assign({ ls: { 'pf-compte-uid-test': 'uid-ana' } }, D))); await waitApp(page);
  check((await T(page, '#lists')).includes('Courses') && await page.evaluate(() => document.getElementById('panel-bg').hidden), 'réouverture de l\'appli : toujours dans le foyer, plus d\'invitation');
  await reglages(page, 'foyer'); await page.click('#fy-compte-seg [data-v=""]'); await vue(page, 'mois');
  await until(page, () => /Mon café/.test(document.getElementById('lists').textContent), null, 'retour sur mon compte');
  check(!(await T(page, '#lists')).includes('Courses') && await page.isHidden('#pc-card'), 'mon compte : rien du foyer d\'Ana');
  await reglages(page, 'foyer'); await page.click('#fy-compte-seg [data-v="uid-ana"]'); await vue(page, 'mois');
  await until(page, () => /Courses/.test(document.getElementById('lists').textContent), null, 'de nouveau chez Ana');
  // Le propriétaire retire l'accès : le serveur refuse, l'appli revient seule sur le compte de la personne
  await page.evaluate(f => { window.__PFLOW_DB__.del(f); window.__PFLOW_DB__.refuse('users/uid-ana'); }, F);
  await until(page, () => /Mon café/.test(document.getElementById('lists').textContent), null, 'accès retiré : retour sur mon compte');
  check(!(await T(page, '#lists')).includes('Courses') && (await T(page, '#toast')).includes('n\'estpluspartagé'), 'accès retiré : dit clairement, plus rien d\'Ana à l\'écran');
  check(await page.evaluate(() => localStorage.getItem('pf-compte-uid-test')) === null, 'accès retiré : oublié sur l\'appareil');
  noErr(errors, 'foyer partagé, invité'); await ctx.close();

  // 2. Refuser, quitter ; compte jamais configuré (invitation avant le premier démarrage)
  ({ ctx, page, errors } = await open(cfg, Object.assign({}, ana, moi, fiche({ nom: '<img src=x onerror=window.__pwn=1>' })), D)); await waitApp(page);
  await until(page, () => !!document.querySelector('[data-act="inv-non"]'), null, 'invitation');
  check(await page.evaluate(() => !window.__pwn && !document.querySelector('#panel-body img')), 'nom piégé dans une invitation : jamais exécuté');
  await page.click('[data-act="inv-non"]'); await until(page, k => !(k in window.__PFLOW_DB__.dump()), F, 'refuser : invitation effacée');
  noErr(errors, 'refuser'); await ctx.close();
  ({ ctx, page, errors } = await open(cfg, Object.assign({}, ana, fiche({})), D));
  await until(page, () => !!document.querySelector('[data-act="inv-oui"]'), null, 'nouveau compte : invitation proposée dès le premier démarrage');
  await page.screenshot({ path: join(OUT, tag + '-p13-invit-neuf.png') });
  await page.click('[data-act="inv-oui"]');
  await until(page, () => !document.getElementById('app').hidden && document.getElementById('s-onboard').hidden && /Courses/.test(document.getElementById('lists').textContent), null, 'nouveau compte : directement dans le foyer');
  check(!Object.keys(await dump(page)).some(k => k.startsWith(U)), 'nouveau compte : rien écrit chez soi');
  await reglages(page, 'foyer'); await page.click('[data-act="fy-quitter"]'); check(F in (await dump(page)), 'quitter : confirmation demandée'); await page.click('[data-act="fy-quitter"]');
  await until(page, k => !(k in window.__PFLOW_DB__.dump()), F, 'quitter : fiche effacée');
  await until(page, () => !document.getElementById('s-onboard').hidden, null, 'quitter : le premier démarrage de mon compte');
  noErr(errors, 'quitter'); await ctx.close();

  // 3. Propriétaire : inviter, erreurs, retirer, personne retirée du foyer
  ({ ctx, page, errors } = await open(cfg, fx.docs, D)); await waitApp(page); await reglages(page, 'foyer');
  await page.click('[data-act="iv-open"]'); await page.fill('#iv-mail', 'bob'); await page.click('[data-act="iv-go"]');
  check((await T(page, '#iv-error')).includes('adresseemail'), 'inviter : adresse vérifiée');
  await page.fill('#iv-mail', 'TEST@example.invalid'); await page.click('[data-act="iv-go"]'); check((await T(page, '#iv-error')).includes('propreadresse'), 'inviter : pas soi-même');
  await page.fill('#iv-mail', ' Bob@Exemple.FR '); await page.click('[data-act="iv-go"]'); await panelShut(page);
  const P = 'partages/uid-test_bob@exemple.fr'; db = await dump(page);
  check(db[P] && Object.keys(db[P]).sort().join() === 'at,de,email,membre,nom' && db[P].de === 'uid-test' && db[P].membre === 'mB' && db[P].nom === 'Ana' && !('allowlist/bob@exemple.fr' in db), 'invitation écrite comme le serveur l\'attend (' + JSON.stringify(db[P]) + ')');
  await until(page, () => /pas encore acceptée/.test(document.getElementById('fy-tel-list').textContent), null, 'invitation en attente affichée');
  check(await page.isHidden('#fy-tel-add'), 'tout le monde est invité : plus de bouton');
  await page.evaluate(([k, v]) => window.__PFLOW_DB__.set(k, v), [P, Object.assign({}, db[P], { invite: 'uid-bob' })]);
  await until(page, () => /Connecté au foyer/.test(document.getElementById('fy-tel-list').textContent), null, 'acceptée : « Connecté au foyer »');
  await page.click('[data-act="mb-open"][data-id="mB"]'); await page.click('[data-act="mb-del"]'); check((await T(page, '[data-act="mb-del"]')).includes('sonaccèss\'arrête'), 'retirer Bob du foyer : prévient que son accès s\'arrête');
  await page.click('[data-act="mb-del"]'); await until(page, k => !(k in window.__PFLOW_DB__.dump()), P, 'personne retirée : accès retiré aussi');
  noErr(errors, 'propriétaire'); await ctx.close();

  // 4. Relecture d'avant la 0.2.2 : le propriétaire remet son compte à zéro pendant que l'invité a le foyer ouvert.
  // Chez l'invité : retour sur son compte, jamais de premier démarrage (il écrirait dans le compte du propriétaire).
  ({ ctx, page, errors } = await open(cfg, Object.assign({}, ana, moi, fiche({ invite: 'uid-test' })), Object.assign({ ls: { 'pf-compte-uid-test': 'uid-ana' } }, D))); await waitApp(page);
  await until(page, () => /Courses/.test(document.getElementById('lists').textContent), null, 'invité : le foyer d\'Ana est ouvert');
  await page.evaluate(v => { const B = window.__PFLOW_DB__; Object.keys(B.dump()).filter(k => k.startsWith(v) && k !== v + 'meta/settings').forEach(k => B.del(k)); B.del(v + 'meta/settings'); }, V);
  await until(page, () => /Mon café/.test(document.getElementById('lists').textContent) && document.getElementById('s-onboard').hidden, null, 'foyer remis à zéro : l\'invité revient sur son compte, sans premier démarrage');
  db = await dump(page);
  check(!Object.keys(db).some(k => k.startsWith(V)) && deMoi(db) === chezMoi0, 'foyer remis à zéro : rien écrit chez Ana, mon compte intact');
  noErr(errors, 'foyer remis à zéro, invité'); await ctx.close();
  // « Refaire la configuration » ouverte quand l'invitation est acceptée : elle se ferme, elle n'écrira pas chez Ana.
  ({ ctx, page, errors } = await open(cfg, Object.assign({}, ana, moi), D)); await waitApp(page);
  await reglages(page, 'compte'); await page.locator('[data-act="redo-setup"]').first().click();
  await until(page, () => !document.getElementById('s-onboard').hidden, null, 'configuration rouverte');
  await page.evaluate(([k, v]) => window.__PFLOW_DB__.set(k, v), [F, fiche({})[F]]);
  await until(page, () => !!document.querySelector('[data-act="inv-oui"]'), null, 'invitation reçue pendant la configuration');
  await page.click('[data-act="inv-oui"]');
  await until(page, () => document.getElementById('s-onboard').hidden && !document.getElementById('app').hidden && document.body.classList.contains('invite'), null, 'foyer rejoint : la configuration de mon compte est refermée');
  await vue(page, 'mois'); await until(page, () => /Courses/.test(document.getElementById('lists').textContent), null, 'foyer rejoint : celui d\'Ana s\'affiche');
  noErr(errors, 'configuration et invitation'); await ctx.close();
  // Chez le propriétaire : « Tout effacer » coupe aussi l'accès des personnes invitées.
  const Q = 'partages/uid-test_bob@example.invalid';
  ({ ctx, page, errors } = await open(cfg, Object.assign({}, fx.docs, { [Q]: { de: 'uid-test', email: 'bob@example.invalid', nom: 'Ana', membre: 'mB', at: 1767225600000, invite: 'uid-bob' } }), D)); await waitApp(page);
  await reglages(page, 'donnees'); await page.click('[data-act="er-reset"]'); await page.fill('#er-confirm', 'SUPPRIMER'); await page.click('[data-act="er-do"]');
  await until(page, k => !(k in window.__PFLOW_DB__.dump()) && !Object.keys(window.__PFLOW_DB__.dump()).some(x => x.startsWith('users/uid-test/')), Q, 'tout remettre à zéro : l\'accès des personnes invitées est coupé aussi');
  noErr(errors, 'propriétaire, remise à zéro'); await ctx.close();
}

async function scenarioIdees(cfg, fx, tag) {
  const D = { date: fx.expect._date }, T = (p, sel) => p.locator(sel).first().innerText().then(clean), J = Date.parse(D.date + 'T12:00:00+01:00'), jour = Math.floor(J / 864e5);
  const idees = { 'idees/i1': { titre: 'Widget', texte: 'Sur l\'écran d\'accueil', statut: 'vote', at: 1 }, 'idees/i2': { titre: '<img src=x onerror=window.__pwn=1>', texte: '', statut: 'vote', at: 2 }, 'idees/i3': { titre: 'Foyer', texte: '', statut: 'fait', at: 3 }, 'idees/i1/votes/a': { at: 1 }, 'idees/i1/votes/b': { at: 1 }, 'idees/i2/votes/a': { at: 1 } };
  const S = 'suggestions/uid-test_' + jour + '_';
  // 1. Une personne : voter, retirer, proposer, trois par jour, supprimer
  let { ctx, page, errors } = await open(cfg, Object.assign({}, fx.docs, idees), Object.assign({ ls: { 'pf-suivi': '1' } }, D)); await waitApp(page); await reglages(page, 'idees');
  await until(page, () => /Widget/.test(document.getElementById('id-list').textContent) && !/–/.test(document.getElementById('id-list').textContent), null, 'nouveautés et totaux');
  const V = () => page.$$eval('#id-list .id-row', rs => rs.map(r => r.querySelector('b').textContent.slice(0, 6) + ' ' + r.querySelector('.vote').textContent.trim() + ' ' + r.querySelector('.vote').getAttribute('aria-pressed') + (r.querySelector('.vote').disabled ? ' fini' : '')));
  check(JSON.stringify(await V()) === JSON.stringify(['Widget 2 false', '<img s 1 false', 'Foyer 0 false fini']), 'les plus demandées d\'abord, terminées en bas (' + JSON.stringify(await V()) + ')');
  check(await page.evaluate(() => !window.__pwn && !document.querySelector('#id-list img')), 'titre piégé : jamais exécuté');
  await page.click('[data-act="id-vote"][data-id="i1"]'); await until(page, () => 'idees/i1/votes/uid-test' in window.__PFLOW_DB__.dump(), null, 'vote enregistré');
  check((await V())[0] === 'Widget 3 true' && Object.keys((await dump(page))['idees/i1/votes/uid-test']).join() === 'at', 'vote : une voix, sans autre information');
  await page.click('[data-act="id-vote"][data-id="i1"]'); await until(page, () => !('idees/i1/votes/uid-test' in window.__PFLOW_DB__.dump()), null, 'voix retirée'); check((await V())[0] === 'Widget 2 false', 'voix retirée');
  await page.click('[data-act="id-envoyer"]'); check((await T(page, '#id-error')).includes('Écristonidée'), 'idée vide refusée');
  for (let k = 1; k <= 3; k++) { await page.fill('#id-texte', 'Mon idée  numéro\n' + k); await page.click('[data-act="id-envoyer"]'); await until(page, s => s in window.__PFLOW_DB__.dump(), S + k, 'idée ' + k + ' envoyée'); await until(page, n => document.querySelectorAll('#id-miennes-list .req-row').length === n, k, 'mes idées : ' + k); }
  let db = await dump(page); check(db[S + 1].texte === 'Mon idée numéro 1' && Object.keys(db[S + 1]).sort().join() === 'at,texte,uid' && db[S + 1].uid === 'uid-test', 'idée écrite comme le serveur l\'attend (' + JSON.stringify(db[S + 1]) + ')');
  await page.fill('#id-texte', 'Une quatrième idée'); await page.click('[data-act="id-envoyer"]'); await page.waitForTimeout(150);
  check((await T(page, '#id-error')).includes('Troisidéesparjour') && !(S + 4 in (await dump(page))), 'quatrième idée du jour : refusée, texte gardé (' + await page.inputValue('#id-texte') + ')');
  await page.locator('[data-act="id-suppr"]').first().click(); await page.locator('[data-act="id-suppr"].armed').click(); await until(page, () => document.querySelectorAll('#id-miennes-list .req-row').length === 2, null, 'idée supprimée');
  check(await page.isHidden('[data-sub="admin"]'), 'pas administrateur : pas d\'Administration'); await page.screenshot({ path: join(OUT, tag + '-p13-idees.png') });
  // Suivi : une ligne, rien de personnel ; coupé = effacé
  db = await dump(page); const st = Object.entries(db).filter(([k]) => k.startsWith('stats/'));
  check(st.length === 1 && /^stats\/uid-test_(pc|mobile)$/.test(st[0][0]) && Object.keys(st[0][1]).sort().join() === 'cree,jour,plateforme,version' && st[0][1].jour === D.date, 'suivi : une ligne, quatre champs (' + JSON.stringify(st) + ')');
  await reglages(page, 'apropos'); await page.waitForTimeout(700); await page.click('#suivi-toggle', { force: true }); await until(page, () => !Object.keys(window.__PFLOW_DB__.dump()).some(k => k.startsWith('stats/')), null, 'suivi coupé : ligne effacée');
  await page.reload(); await waitApp(page); await page.waitForTimeout(300); check(!Object.keys(await dump(page)).some(k => k.startsWith('stats/')), 'suivi coupé : reste coupé à la réouverture');
  noErr(errors, 'idées'); await ctx.close();

  // 2. Propriétaire : regrouper, mettre au vote, joindre, modifier, supprimer ; suivi ; administrateurs
  const recues = { 'suggestions/a_1_1': { uid: 'a', texte: 'Exporter en PDF', at: 1 }, 'suggestions/b_1_1': { uid: 'b', texte: 'Export PDF du mois', at: 2 }, 'suggestions/c_1_1': { uid: 'c', texte: '<b>Mode</b> paysage', at: 3 }, 'suggestions/d_1_1': { uid: 'd', texte: 'Un widget', at: 4, idee: 'i1' } };
  const stats = { 'stats/a_android': { jour: D.date, version: '0.2.1-beta', plateforme: 'android', cree: '2026-02' }, 'stats/a_pc': { jour: D.date, version: '0.2.1-beta', plateforme: 'pc', cree: '2026-02' }, 'stats/b_iphone': { jour: '2026-02-20', version: '0.1.9-beta', plateforme: 'iphone', cree: '2026-01' } };
  const rel = [{ tag_name: 'v0.2.1-beta', assets: [{ name: 'P-Flow-0.2.1-beta.apk', download_count: 7 }] }, { tag_name: 'apk-test', assets: [{ name: 'x.apk', download_count: 99 }] }];
  ({ ctx, page, errors } = await open(cfg, Object.assign({}, fx.docs, idees, recues, stats), Object.assign({ admin: true, releases: rel }, D))); await waitApp(page);
  await page.locator('[data-act="view"][data-view="reglages"]:visible').click(); check((await T(page, '#sh-admin-badge')) === '3', 'pastille : trois idées à trier'); await reglages(page, 'admin');
  await until(page, () => /idées proches/.test(document.getElementById('ad-idees').textContent) && /voix/.test(document.getElementById('ad-votes').textContent) && !/–/.test(document.getElementById('ad-votes').textContent) && /Actives/.test(document.getElementById('ad-suivi').textContent) && /0\.2\.1/.test(document.getElementById('ad-dl').textContent), null, 'administration chargée');
  check((await page.$$eval('#ad-idees .req-row', r => r.length)) === 2 && !(await page.$('#ad-idees .who b b')), 'idées : les deux PDF ensemble, texte piégé affiché tel quel');
  check((await T(page, '#ad-suivi')).includes('Activessur7jours1') && (await T(page, '#ad-suivi')).includes('Activessur30jours2') && (await T(page, '#ad-suivi')).includes('Appareils3'), 'suivi : totaux (' + await T(page, '#ad-suivi') + ')');
  check((await T(page, '#ad-versions')).includes('0.2.1bêta2') && (await T(page, '#ad-dl')).includes('0.2.1bêta7') && !(await T(page, '#ad-dl')).includes('99'), 'versions et téléchargements, sans l\'APK de test');
  await page.screenshot({ path: join(OUT, tag + '-p13-admin.png'), fullPage: true });
  await page.locator('[data-act="ad-publier"]').first().click(); check(await page.inputValue('#ad-titre') === 'Exporter en PDF', 'titre proposé'); await page.fill('#ad-titre', 'Export en PDF'); await page.click('#ad-statut [data-v="encours"]'); await page.click('[data-act="ad-save"]');
  await until(page, () => Object.values(window.__PFLOW_DB__.dump()).some(v => v.titre === 'Export en PDF'), null, 'mise au vote'); db = await dump(page);
  const [ik, iv] = Object.entries(db).find(([, v]) => v.titre === 'Export en PDF'), id = ik.split('/')[1];
  check(iv.statut === 'encours' && Object.keys(iv).sort().join() === 'at,statut,texte,titre' && db['suggestions/a_1_1'].idee === id && db['suggestions/b_1_1'].idee === id && db['suggestions/a_1_1'].texte === 'Exporter en PDF' && !db['suggestions/c_1_1'].idee, 'groupe rangé avec la nouveauté, textes intacts');
  await until(page, () => document.querySelectorAll('#ad-idees .req-row').length === 1, null, 'groupe parti de la liste');
  await page.click('[data-act="ad-joindre"]'); await page.click('.pop [role="option"][data-v="i1"]'); await until(page, () => window.__PFLOW_DB__.dump()['suggestions/c_1_1'].idee === 'i1', null, 'jointe à « Widget »');
  await page.click('[data-act="ad-edit"][data-id="i1"]'); await page.click('[data-act="ad-del"]'); check('idees/i1' in (await dump(page)), 'supprimer : confirmation'); await page.click('[data-act="ad-del"]');
  await until(page, () => !Object.keys(window.__PFLOW_DB__.dump()).some(k => k.startsWith('idees/i1')), null, 'nouveauté et ses voix supprimées'); check(!(await dump(page))['suggestions/c_1_1'].idee, 'ses idées reviennent dans la liste');
  await page.fill('#adm-email', 'Sam@Exemple.fr'); await page.click('#adm-form button'); await until(page, () => 'administrateurs/sam@exemple.fr' in window.__PFLOW_DB__.dump(), null, 'administrateur ajouté'); db = await dump(page);
  check(Object.keys(db['administrateurs/sam@exemple.fr']).join() === 'at' && 'allowlist/sam@exemple.fr' in db, 'administrateur : écrit comme le serveur l\'attend, accès ouvert');
  await until(page, () => /sam@exemple/.test(document.getElementById('ad-admins').textContent), null, 'administrateur affiché'); await page.click('[data-act="ad-admin-del"]'); await page.click('[data-act="ad-admin-del"]'); await until(page, () => !('administrateurs/sam@exemple.fr' in window.__PFLOW_DB__.dump()), null, 'administrateur retiré');
  noErr(errors, 'administration'); await ctx.close();

  // 3. Administrateur ajouté (pas propriétaire) : même écran, sans la gestion des administrateurs ; règles pas encore recopiées : l'appli marche comme avant
  ({ ctx, page, errors } = await open(cfg, Object.assign({}, fx.docs, idees, { 'administrateurs/test@example.invalid': { at: 1 }, 'allowlist/patron@example.invalid': { addedAt: 1 } }), D)); await waitApp(page); await reglages(page, 'admin');
  await until(page, () => /Widget/.test(document.getElementById('ad-votes').textContent), null, 'administrateur ajouté : écran ouvert'); check(await page.isHidden('#ad-admins-card'), 'administrateur ajouté : ne gère pas les administrateurs');
  check((await T(page, '#allow-list')).includes('patron@example.invalid') && await page.locator('#allow-list [data-act="allow-del"]').count() === 0, 'administrateur ajouté : ne retire personne (il pourrait bloquer le propriétaire)');
  noErr(errors, 'administrateur ajouté'); await ctx.close();
  ({ ctx, page, errors } = await open(cfg, Object.assign({}, fx.docs, idees), Object.assign({ refuse: ['idees', 'suggestions', 'stats', 'partages', 'administrateurs'] }, D))); await waitApp(page);
  check((await T(page, '#lists')).includes('Courses'), 'anciennes règles : l\'appli s\'ouvre comme avant'); await reglages(page, 'idees'); await until(page, () => /Pas encore disponible/.test(document.getElementById('id-list').textContent), null, 'anciennes règles : idées annoncées pour plus tard');
  await reglages(page, 'foyer'); await page.click('[data-act="iv-open"]'); await page.fill('#iv-mail', 'bob@exemple.fr'); await page.click('[data-act="iv-go"]'); await until(page, () => /Refusé/.test(document.getElementById('iv-error').textContent), null, 'anciennes règles : invitation refusée, dit clairement');
  noErr(errors, 'anciennes règles'); await ctx.close();
}

// Patch 14 : styles au choix (Relief, Bulle, Calculette) et couleurs de Bulle, propres à l'appareil.
async function scenarioPatch14(cfg, fx, tag) {
  const U = 'users/uid-test/', dark = cfg.colorScheme === 'dark';
  // Un très gros montant : il doit tenir sur l'écran dans tous les styles.
  const docs = Object.assign({}, fx.docs, { [U + 'soldes/gros']: { montant: -1234567.89, date: fx.expect._date, createdAt: 9e12 } });
  let { ctx, page, errors } = await open(cfg, docs, { date: fx.expect._date, ls: { 'pf-noir': '1', 'pf-fond': 'aurore', 'pf-style': 'inconnu' } });
  await waitApp(page);
  const attr = n => page.evaluate(n => document.documentElement.getAttribute(n), n), lg = () => page.evaluate(() => document.documentElement.classList.contains('lg'));
  const vue = v => page.locator('[data-act="view"][data-view="' + v + '"]:visible').click();
  const css = (sel, p) => page.evaluate(([s, p]) => getComputedStyle(document.querySelector(s))[p], [sel, p]);
  const pick = async (k, label) => { await page.click('#styles [data-t="' + k + '"]'); await until(page, k => (document.documentElement.getAttribute('data-style') || 'verre') === k && document.querySelector('#styles [data-t="' + k + '"]').getAttribute('aria-pressed') === 'true', k, label); await page.waitForTimeout(500); };
  check(await attr('data-style') === null && await attr('data-fond') === 'aurore' && await attr('data-noir') === '', 'style inconnu : verre, avec le fond et le noir choisis');
  const verre0 = await lg();
  check(await attr('data-look') === '2', 'verre refait : appliqué au style Verre');
  await reglages(page, 'apparence');
  check(await page.locator('#styles .fond-t').count() === 4 && await page.getAttribute('#styles [data-t="verre"]', 'aria-pressed') === 'true', 'styles : 4 tuiles, « Verre » par défaut');
  check(await page.isVisible('#fond-card') && await page.isVisible('#noir-row') && await page.isHidden('#bulles'), 'verre : fond et noir absolu réglables, pas de couleurs de Bulle');
  const FOND = { relief: ['rgb(230, 235, 243)', 'rgb(34, 40, 49)'], bulle: ['rgb(211, 228, 250)', 'rgb(22, 35, 58)'], calculette: ['rgb(211, 208, 198)', 'rgb(21, 23, 26)'] };
  for (const [k, nom] of [['relief', 'Relief'], ['bulle', 'Bulle'], ['calculette', 'Calculette']]) {
    await pick(k, nom + ' choisi');
    check(await css('body', 'backgroundColor') === FOND[k][dark ? 1 : 0], nom + ' : son fond (' + await css('body', 'backgroundColor') + ')');
    check(await attr('data-look') === null && !(await page.evaluate(() => document.documentElement.matches('.mv-barre,.mv-doigt'))), nom + ' : rien du verre (ni son look, ni sa goutte)');
    check(await attr('data-fond') === null && await attr('data-noir') === null && await attr('data-teinte') === null && await page.locator('.glow .fx > *').count() === 0, nom + ' : ni fond animé ni noir absolu');
    check(!(await lg()) && await css('.pill', 'backdropFilter') === 'none' && await css('.tab-bg', 'backdropFilter') === 'none', nom + ' : ni flou ni réfraction');
    check(await page.isHidden('#fond-card') && await page.isHidden('#noir-row') && await page.isHidden('#bulles') === (k !== 'bulle'), nom + ' : réglages du verre cachés' + (k === 'bulle' ? ', couleurs de Bulle affichées' : ''));
    check((await page.evaluate(() => document.querySelector('#sh-apparence').textContent)).includes('· ' + nom), nom + ' : écrit dans la liste des réglages');
    for (const v of ['mois', 'annee', 'fixes']) {
      await vue(v); await page.waitForTimeout(700);
      const d = await page.evaluate(() => { const b = [...document.querySelectorAll('.big')].find(e => e.getClientRects().length); const r = b && document.createRange(); if (r) r.selectNodeContents(b); const t = r && r.getBoundingClientRect(), c = b && b.getBoundingClientRect(); return { x: document.documentElement.scrollWidth - innerWidth, big: !b || (t.left >= c.left - 1 && t.right <= c.right + 1), f: b ? getComputedStyle(b).fontFamily : '' }; });
      check(d.x <= 0 && d.big, nom + ', ' + v + ' : rien ne dépasse, même un très gros montant');
      if (v === 'mois') check(d.f.startsWith('LCD') === (k === 'calculette'), nom + ' : ' + (k === 'calculette' ? 'montant sur écran LCD' : 'montant en Figtree'));
    }
    if (k === 'calculette') check(await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].some(f => f.family === 'LCD' && f.status === 'loaded'); }), 'Calculette : police de l\'écran chargée');
    await reglages(page, 'apparence');
  }
  // Lisibilité : textes et montants à 4,5:1 au moins sur les cartes, textes discrets aussi dans les creux.
  const bas = await page.evaluate(() => {
    const d = document.documentElement, L = c => { const m = c.match(/[\d.]+/g).map(Number).slice(0, 3).map(x => (x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
    const perso = d.style.cssText; d.style.cssText = ''; // sans les couleurs choisies par la personne
    const p = document.createElement('i'); document.body.append(p); const C = v => { p.style.color = ''; p.style.color = 'var(' + v + ')'; return L(getComputedStyle(p).color); }, out = [], av = ['data-style', 'data-pal', 'data-scheme'].map(a => [a, d.getAttribute(a)]);
    for (const [s, pal] of [['relief'], ['bulle'], ['bulle', 'menthe'], ['bulle', 'lavande'], ['bulle', 'perle'], ['calculette']]) for (const sc of ['light', 'dark']) {
      d.setAttribute('data-style', s); if (pal) d.setAttribute('data-pal', pal); else d.removeAttribute('data-pal'); d.setAttribute('data-scheme', sc);
      for (const [f, vs] of [['--surface', ['--ink', '--muted', '--accent', '--c-brut', '--c-autres', '--c-fixes', '--c-urssaf', '--c-net', '--c-dep', '--c-ep', '--pos', '--neg']], ['--bg', ['--ink', '--muted']], ['--st-well', ['--ink', '--muted']]]) for (const v of vs) { const a = C(v), b = C(f), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (r < 4.5) out.push([s, pal || '', sc, v, f, r.toFixed(2)].join(' ')); }
    }
    av.forEach(([a, v]) => (v == null ? d.removeAttribute(a) : d.setAttribute(a, v))); d.style.cssText = perso; p.remove(); return out;
  });
  check(!bas.length, 'lisibilité des styles' + (bas.length ? ' : ' + bas.join(' ; ') : ''));
  // Couleurs de Bulle
  await pick('bulle', 'retour à Bulle');
  check(await page.locator('#bulles .dot').count() === 4 && await page.getAttribute('#bulles [data-bu="ciel"]', 'aria-pressed') === 'true' && await attr('data-pal') === null, 'Bulle : 4 couleurs, bleu ciel par défaut');
  await page.click('#bulles [data-bu="menthe"]');
  await until(page, () => document.documentElement.getAttribute('data-pal') === 'menthe', null, 'Bulle menthe');
  check(await css('body', 'backgroundColor') === (dark ? 'rgb(19, 41, 31)' : 'rgb(205, 235, 221)'), 'Bulle menthe : son fond (' + await css('body', 'backgroundColor') + ')');
  check(await page.evaluate(() => ['pf-style', 'pf-bulle', 'pf-fond', 'pf-noir'].map(k => localStorage.getItem(k)).join()) === 'bulle,menthe,aurore,1', 'style gardé sur cet appareil, fond et noir du verre intacts');
  // Avant même le chargement de l'appli (script d'index.html) : pas d'éclair de verre à l'ouverture.
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const d = document.documentElement; window.__TOT__ = [d.dataset.style, d.dataset.pal, d.dataset.fond, d.hasAttribute('data-noir')].join(); }, { once: true, capture: true }));
  await page.reload(); await waitApp(page);
  check(await page.evaluate(() => window.__TOT__) === 'bulle,menthe,,false' && await attr('data-pal') === 'menthe' && !(await lg()), 'style retrouvé dès l\'ouverture');
  await reglages(page, 'apparence'); await pick('verre', 'retour au verre');
  check(await attr('data-look') === '2', 'verre : le look refait revient');
  check(await attr('data-fond') === 'aurore' && await attr('data-noir') === '' && await attr('data-pal') === null && await page.locator('.glow .fx .au').count() === 3 && await page.isVisible('#fond-card'), 'verre : le fond et le noir absolu choisis reviennent');
  check(await lg() === verre0 && (!verre0 || await page.evaluate(() => /url\(/.test(document.querySelector('.tab-bg').style.getPropertyValue('--lg') + document.querySelector('.pill').style.getPropertyValue('--lg')))), 'verre : la réfraction revient');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'styles : rien n\'est écrit dans le compte');
  noErr(errors, 'styles'); await ctx.close();
  // Grand texte et effets réduits avec Calculette ; didacticiel : l'étape des styles.
  ({ ctx, page, errors } = await open(cfg, docs, { date: fx.expect._date, news: true, ls: { 'pf-style': 'calculette', 'pf-texte': 'grand', 'pf-effets': 'reduits', 'pf-nouveautes': '0.2.3-beta' } })); await waitApp(page);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Calculette, grand texte : rien ne dépasse');
  await until(page, () => !!document.querySelector('#panel-body [data-act="tuto-news"]'), null, '0.2.4 : mini-visite proposée'); await page.waitForTimeout(500);
  await page.click('[data-act="tuto-news"]');
  for (let k = 0; k < 9 && !/Apparence/.test(await page.locator('#tuto .tuto-bub').innerText()); k++) { await page.click('[data-tuto="next"]'); await page.waitForTimeout(150); }
  await until(page, () => /Apparence/.test(document.querySelector('#tuto .tuto-bub').innerText), null, 'mini-visite : le choix du style');
  check(/Verre,Relief,BulleouCalculette/.test(await txt(page, '#tuto .tuto-bub')), 'mini-visite : les quatre styles sont nommés');
  check(await page.evaluate(() => !/mv-(?!h\b)/.test(document.documentElement.className)), 'effets réduits : aucun mouvement');
  noErr(errors, 'styles, grand texte'); await ctx.close();
  // Verre refait : posé avant même le chargement de l'appli, goutte de la barre, montant rangé en haut, fenêtre sans clavier au doigt.
  ({ ctx, page, errors } = await open(cfg, fx.docs, { date: fx.expect._date, news: true, ls: { 'pf-nouveautes': '0.2.3-beta' } }));
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { window.__TOT__ = document.documentElement.dataset.look; }, { once: true, capture: true }));
  await page.reload(); await waitApp(page); check(await page.evaluate(() => window.__TOT__) === '2', 'verre refait dès l\'ouverture');
  check(await page.evaluate(() => { const a = document.querySelector('#hero-amount'), s = a.querySelector('small'); return s && /^,\d\d/.test(s.textContent) && parseFloat(getComputedStyle(s).fontSize) < parseFloat(getComputedStyle(a).fontSize) * 0.7; }), 'gros montant : centimes en petit');
  const barre = await page.locator('.tabbar').isVisible();
  await until(page, () => !!document.querySelector('#panel-body [data-act="tuto-news"]'), null, 'nouveautés : mini-visite'); await page.waitForTimeout(500); await page.click('[data-act="tuto-news"]');
  const vues = []; for (let k = 1; k < 13; k++) { await until(page, k => document.getElementById('tuto').hidden || document.getElementById('tuto-n').textContent.startsWith(k + ' sur '), k, 'visite : étape ' + k); await page.waitForTimeout(300); if (await page.evaluate(() => document.getElementById('tuto').hidden)) break; vues.push(await txt(page, '#tuto-t')); if (/goutte/.test(vues[vues.length - 1])) await page.screenshot({ path: join(OUT, tag + '-p14-tuto-goutte.png') }); await page.click('[data-tuto="next"]'); await page.waitForTimeout(200); }
  check(vues.some(t => t.includes('lagouttetesuit')) === barre, 'didacticiel : la goutte, seulement avec la barre du bas (' + vues.length + ' étapes)');
  await until(page, () => document.getElementById('tuto').hidden, null, 'visite finie'); await page.waitForTimeout(400);
  if (barre) {
    const mil = v => page.evaluate(v => { const r = document.querySelector('.tabbar [data-view="' + v + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, v), [a, b] = [await mil('mois'), await mil('annee')];
    await page.mouse.move(a[0], a[1]); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(a[0] + (b[0] - a[0]) * i / 8, a[1]); await page.waitForTimeout(20); }
    check(await page.evaluate(() => document.querySelector('.tabbar .vise').dataset.view) === 'annee' && await page.isVisible('#v-mois'), 'goutte : elle suit le doigt, l\'écran ne change pas encore');
    await page.mouse.up(); await until(page, () => !document.getElementById('v-annee').hidden && document.querySelector('.tabbar [aria-current="page"]').dataset.view === 'annee', null, 'goutte lâchée : l\'écran s\'ouvre');
    await page.waitForTimeout(900); check(await page.evaluate(() => { const i = document.querySelector('.tab-ind').getBoundingClientRect(), b = document.querySelector('.tabbar [data-view="annee"]').getBoundingClientRect(); return Math.abs(i.left - b.left) < 2 && !document.querySelector('.tabbar .vise'); }), 'goutte : posée sur le bon onglet');
    await page.click('.tabbar [data-view="mois"]'); await until(page, () => !document.getElementById('v-mois').hidden, null, 'simple toucher : change toujours d\'écran'); await page.waitForTimeout(600);
  }
  const doigt = await page.evaluate(() => !matchMedia('(hover:hover) and (pointer:fine)').matches);
  await page.locator('[data-act="add"]:visible').first().click(); await until(page, () => !document.getElementById('sheet-bg').hidden, null, 'fenêtre ouverte'); await page.waitForTimeout(900);
  check(await page.evaluate(() => document.activeElement.id) === (doigt ? 'sheet' : 'f-amount'), 'fenêtre d\'ajout : ' + (doigt ? 'pas de clavier tout seul' : 'curseur sur le montant'));
  for (const t of ['revenu', 'dette', 'depense']) await page.click('#type-seg [data-type="' + t + '"]');
  await page.click('#sheet-close'); await until(page, () => document.getElementById('sheet-bg').hidden, null, 'fenêtre refermée'); await page.waitForTimeout(700);
  check(await page.evaluate(() => !document.querySelector('.mv-g,.mv-c,.mv-b,.mv-passe') && [...document.querySelectorAll('.view:not([hidden]) .mv-dos')].every(f => { const c = f.parentElement; return !c.offsetHeight || (Math.abs(f.getBoundingClientRect().height - c.getBoundingClientRect().height) < 1.5 && +getComputedStyle(f).opacity > 0.5 === c.classList.contains('mv-sansdos')); }) && [...document.querySelectorAll('[data-act]')].every(e => e.style.visibility !== 'hidden')), 'mouvements : aucun reste, aucun bouton caché');
  check(await page.evaluate(() => window.__PFLOW_DB__.writes()) === 0, 'verre refait : rien n\'est écrit dans le compte');
  noErr(errors, 'verre refait'); await ctx.close();
}

// Patch 15 : nouveau nom, « Un problème ? », « Supprimer mon compte », accueil animé.
async function scenarioPatch15(cfg, fx, tag) {
  const D = { date: fx.expect._date }, T = (p, sel) => p.locator(sel).first().innerText().then(clean), J = Date.parse(D.date + 'T12:00:00+01:00'), jour = Math.floor(J / 864e5);
  const Q = 'problemes/uid-test_' + jour + '_', MOI = 'test@example.invalid';
  // 1. Nom : partout à l'écran, sauf ce qui ne doit jamais changer (dossier Drive)
  let { ctx, page, errors } = await open(cfg, fx.docs, D); await waitApp(page);
  check(await page.title() === 'Pofly' && !/P-Flow|Pocket/.test((await page.evaluate(() => document.body.textContent)).replace(/https:\S+/g, '')), 'nouveau nom : plus d\'ancien nom à l\'écran');
  // Phrase sur l'URSSAF
  if (await page.locator('#urssaf-line').isVisible()) { await page.click('#urssaf-line'); check((await T(page, '#urssaf-card')).includes('Estimation,pasuncalculofficiel'), 'URSSAF : « Estimation, pas un calcul officiel »'); }
  // 2. « Un problème ? » : écrire, trois par jour, supprimer
  await reglages(page, 'aide'); check((await T(page, '#pb-mail')) === MOI && await page.isChecked('#pb-rep') && await page.isHidden('#pb-miens'), 'problème : réponse par email proposée');
  await page.click('[data-act="pb-envoyer"]'); check((await T(page, '#pb-error')).includes('Décrisleproblème'), 'message vide refusé');
  await page.fill('#pb-texte', 'Rien ne  se\npasse <img src=x onerror=window.__pwn=1>'); check((await T(page, '#pb-nb')).endsWith('/500'), 'compteur'); await page.click('[data-act="pb-envoyer"]'); await until(page, s => s in window.__PFLOW_DB__.dump(), Q + 1, 'message envoyé');
  let db = await dump(page);
  check(Object.keys(db[Q + 1]).sort().join() === 'at,email,plateforme,texte,uid,version' && db[Q + 1].email === MOI && db[Q + 1].texte.startsWith('Rien ne se passe'), 'message écrit comme le serveur l\'attend (' + JSON.stringify(db[Q + 1]) + ')');
  await page.locator('#pb-rep').click({ force: true }); await page.fill('#pb-texte', 'Deuxième message'); await page.click('[data-act="pb-envoyer"]'); await until(page, s => s in window.__PFLOW_DB__.dump(), Q + 2, 'deuxième message');
  check(!('email' in (await dump(page))[Q + 2]), 'sans réponse demandée : email pas envoyé');
  await until(page, () => document.querySelectorAll('#pb-list .req-row').length === 2, null, 'mes messages'); check(await page.evaluate(() => !window.__pwn && !document.querySelector('#pb-list img')), 'message piégé : jamais exécuté');
  await page.fill('#pb-texte', 'Troisième message'); await page.click('[data-act="pb-envoyer"]'); await until(page, s => s in window.__PFLOW_DB__.dump(), Q + 3, 'troisième message');
  await page.fill('#pb-texte', 'Quatrième message'); await page.click('[data-act="pb-envoyer"]'); await page.waitForTimeout(150); check((await T(page, '#pb-error')).includes('Troismessagesparjour') && !(Q + 4 in (await dump(page))), 'quatrième message du jour : refusé');
  await page.screenshot({ path: join(OUT, tag + '-p15-probleme.png') });
  await page.locator('[data-act="pb-suppr"]').first().click(); await page.locator('[data-act="pb-suppr"].armed').click(); await until(page, () => document.querySelectorAll('#pb-list .req-row').length === 2, null, 'message supprimé');
  noErr(errors, 'un problème'); await ctx.close();

  // 3. Administrateur : lire, répondre, « Réglé », ménage à 90 jours
  const recus = { 'problemes/a_1_1': { uid: 'a', texte: 'Le <b>graphique</b> reste vide', version: '0.2.3-beta', plateforme: 'android', email: 'a@exemple.fr', at: 2 }, 'problemes/b_1_1': { uid: 'b', texte: 'Texte trop petit', version: '0.2.3-beta', plateforme: 'pc', at: 1 },
    'problemes/c_1_1': { uid: 'c', texte: 'Vieux', version: '0.2.3-beta', plateforme: 'pc', at: 1, regle: J - 91 * 864e5 }, 'problemes/d_1_1': { uid: 'd', texte: 'Récent', version: '0.2.3-beta', plateforme: 'pc', at: 1, regle: J - 5 * 864e5 }, 'problemes/e_1_1': { uid: 'e', texte: 'Adresse piégée', version: '0.2.3-beta', plateforme: 'pc', at: 0, email: '"><script>' } };
  ({ ctx, page, errors } = await open(cfg, Object.assign({}, fx.docs, recus), Object.assign({ admin: true }, D))); await waitApp(page);
  await page.locator('[data-act="view"][data-view="reglages"]:visible').click(); check((await T(page, '#sh-admin-badge')) === '3' && (await T(page, '#sh-admin')).includes('3problèmes'), 'pastille : trois problèmes'); await reglages(page, 'admin');
  await until(page, () => document.querySelectorAll('#ad-pbs .req-row').length === 3, null, 'problèmes reçus');
  const href = await page.getAttribute('#ad-pbs a.btn', 'href'); check(/^mailto:a@exemple\.fr\?subject=/.test(href) && await page.locator('#ad-pbs a.btn').count() === 1 && !(await page.$('#ad-pbs .who b')), 'répondre : à la bonne adresse, rien de piégé (' + href.slice(0, 40) + ')');
  await until(page, () => !('problemes/c_1_1' in window.__PFLOW_DB__.dump()), null, 'réglé depuis plus de 90 jours : effacé'); check('problemes/d_1_1' in (await dump(page)), 'réglé récemment : gardé');
  await page.locator('[data-act="ad-regle"][data-id="a_1_1"]').click(); await until(page, () => window.__PFLOW_DB__.dump()['problemes/a_1_1'].regle, null, 'réglé'); check(!('email' in (await dump(page))['problemes/a_1_1']), 'réglé : email retiré'); await until(page, () => document.querySelectorAll('#ad-pbs .req-row').length === 2, null, 'réglé : sorti de la liste');
  await page.screenshot({ path: join(OUT, tag + '-p15-admin.png') });
  await reglages(page, 'compte'); await page.click('[data-act="sp-open"]'); await until(page, () => /ne se supprime pas ici/.test(document.getElementById('panel-body').textContent), null, 'propriétaire : pas de suppression'); check(!(await page.$('[data-act="sp-go"]')), 'propriétaire : pas de bouton');
  noErr(errors, 'administration des problèmes'); await ctx.close();

  // 4. Supprimer son compte (Google) : tout ce qui est à soi part, rien de ce qui est aux autres
  const U = 'users/uid-test/', autres = { 'users/bob/entries/e1': { type: 'depense', label: 'Pain', amount: 2, date: D.date, month: D.date.slice(0, 7), createdAt: 1 }, 'users/bob/meta/settings': fx.docs[U + 'meta/settings'], 'allowlist/bob@example.invalid': { addedAt: 1 }, 'stats/bob_pc': { jour: D.date }, 'suggestions/bob_1_1': { uid: 'bob', texte: 'x', at: 1 }, 'problemes/bob_1_1': { uid: 'bob', texte: 'x', at: 1 }, 'partages/bob_carl@example.invalid': { de: 'bob', email: 'carl@example.invalid', nom: 'Bob', membre: 'm1', at: 1 }, 'idees/i1': { titre: 'Widget', texte: '', statut: 'vote', at: 1 }, 'idees/i1/votes/bob': { at: 1 } };
  const miens = { [U + 'notes/2026-01']: { texte: 'x', createdAt: 1 }, 'demandes/test@example.invalid': { uid: 'uid-test', message: '', nom: '', at: 1 }, 'administrateurs/test@example.invalid': { at: 1 }, 'stats/uid-test_android': { jour: D.date }, 'suggestions/uid-test_1_1': { uid: 'uid-test', texte: 'x', at: 1 }, 'problemes/uid-test_1_1': { uid: 'uid-test', texte: 'x', at: 1 }, 'idees/i1/votes/uid-test': { at: 1 },
    ['partages/uid-test_alex@example.invalid']: { de: 'uid-test', email: 'alex@example.invalid', nom: 'Moi', membre: 'm2', at: 1 }, ['partages/bob_' + MOI]: { de: 'bob', email: MOI, nom: 'Bob', membre: 'm2', at: 1, invite: 'uid-test' } };
  const plein = Object.assign({}, fx.docs, autres, miens), A = (p, k, v) => p.evaluate(([k, v]) => { window[k] = v; }, [k, v]);
  const ouvre = async p => { await reglages(p, 'compte'); await p.click('[data-act="sp-open"]'); await until(p, () => document.getElementById('sp-confirm'), null, 'fenêtre de suppression'); };
  ({ ctx, page, errors } = await open(cfg, plein, D)); await waitApp(page); await ouvre(page);
  const pb = await T(page, '#panel-body'); check(pb.includes('toncompte,') && pb.includes('alex@example.invalidn\'auraplusaccès') && pb.includes('LefoyerdeBobresteintact') && pb.includes('Googletedemandera'), 'suppression : ce qui part et ce qui reste est dit (' + pb.slice(0, 160) + ')');
  check(await page.isDisabled('[data-act="sp-go"]'), 'bouton bloqué sans SUPPRIMER'); await page.waitForTimeout(400); await page.screenshot({ path: join(OUT, tag + '-p15-supprimer.png') });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="sp-copie"]')]); check(/\.json$/.test(dl.suggestedFilename()), 'copie avant de partir'); await until(page, () => /Copie lancée/.test(document.querySelector('[data-act="sp-copie"]').textContent), null, 'copie lancée');
  const bk = JSON.parse(readFileSync(await dl.path(), 'utf8')); check(bk.app === 'P-Flow' && bk.entries.length === Object.keys(fx.docs).filter(k => k.startsWith(U + 'entries/')).length, 'copie complète, lisible par les versions d\'avant');
  await page.fill('#sp-confirm', 'supprimer'); check(await page.isEnabled('[data-act="sp-go"]'), 'SUPPRIMER tapé : bouton actif');
  const avant = JSON.stringify(await dump(page));
  await A(page, '__PFLOW_PREUVE__', 'auth/popup-closed-by-user'); await page.click('[data-act="sp-go"]'); await until(page, () => /Rien n'a été effacé/.test(document.getElementById('sp-error').textContent), null, 'fenêtre Google fermée : dit'); check(JSON.stringify(await dump(page)) === avant, 'fenêtre Google fermée : rien ne bouge');
  await A(page, '__PFLOW_PREUVE__', 'auth/user-mismatch'); await page.click('[data-act="sp-go"]'); await until(page, () => /Choisis le compte/.test(document.getElementById('sp-error').textContent), null, 'autre compte Google : refusé'); check(JSON.stringify(await dump(page)) === avant, 'autre compte Google : rien ne bouge');
  await A(page, '__PFLOW_PREUVE__', null); await page.click('[data-act="sp-go"]');
  await until(page, () => !document.getElementById('s-login').hidden && /sont supprimés/.test(document.getElementById('l-fin').textContent), null, 'compte supprimé : retour à la connexion');
  const apres = await page.evaluate(() => JSON.parse(sessionStorage.getItem('faux-parti')));
  const reste = Object.keys(apres).filter(k => k.includes('uid-test') || k.includes(MOI)); check(!reste.length, 'plus rien à son nom sur le serveur' + (reste.length ? ' : ' + reste.join(', ') : ''));
  check(Object.keys(autres).every(k => JSON.stringify(apres[k]) === JSON.stringify(autres[k])), 'données des autres intactes');
  const ls = await page.evaluate(() => JSON.stringify(localStorage)); check(!ls.includes('uid-test') && !ls.includes(MOI) && ls.includes('faux-cache-vide'), 'plus rien à son nom sur l\'appareil, copie hors ligne vidée (' + ls + ')');
  await page.screenshot({ path: join(OUT, tag + '-p15-connexion.png') }); await page.reload(); await until(page, () => !document.getElementById('s-login').hidden, null, 'rechargé'); check(await page.isHidden('#l-fin'), 'message affiché une seule fois');
  noErr(errors, 'suppression Google'); await ctx.close();

  // 5. Foyer partagé ouvert : c'est bien SON compte qui part, pas celui du foyer ; mot de passe
  ({ ctx, page, errors } = await open(cfg, plein, Object.assign({ ls: { 'pf-compte-uid-test': 'bob' } }, D))); await page.addInitScript(() => { window.__PFLOW_PASS__ = 'bon'; }); await page.reload(); await until(page, () => !document.getElementById('app').hidden, null, 'foyer de Bob ouvert'); await ouvre(page);
  await page.fill('#sp-confirm', 'SUPPRIMER'); await page.click('[data-act="sp-go"]'); check((await T(page, '#sp-error')).includes('Tapetonmotdepasse'), 'mot de passe demandé');
  await page.fill('#sp-pass', 'faux'); await page.click('[data-act="sp-go"]'); await until(page, () => /Mot de passe incorrect/.test(document.getElementById('sp-error').textContent), null, 'mauvais mot de passe'); check(U + 'meta/settings' in (await dump(page)), 'mauvais mot de passe : rien d\'effacé');
  await page.fill('#sp-pass', 'bon'); await page.click('[data-act="sp-go"]'); await until(page, () => /sont supprimés/.test(document.getElementById('l-fin').textContent), null, 'supprimé avec le mot de passe');
  const ap = await page.evaluate(() => JSON.parse(sessionStorage.getItem('faux-parti'))); check(!Object.keys(ap).some(k => k.startsWith(U)) && Object.keys(autres).every(k => JSON.stringify(ap[k]) === JSON.stringify(autres[k])), 'invité dans un foyer : le foyer reste intact');
  noErr(errors, 'suppression mot de passe'); await ctx.close();

  // 6. Règles pas encore recopiées : tout s'arrête avant d'effacer (même pour un administrateur ajouté, qui avait déjà le droit sur `demandes`)
  for (const refuse of [['demandes'], ['problemes']]) {
  ({ ctx, page, errors } = await open(cfg, plein, Object.assign({ refuse }, D))); await waitApp(page); await ouvre(page); const av = JSON.stringify(await dump(page));
  await page.fill('#sp-confirm', 'SUPPRIMER'); await page.click('[data-act="sp-go"]'); await until(page, () => /Pas encore possible/.test(document.getElementById('sp-error').textContent), null, 'anciennes règles : dit'); check(JSON.stringify(await dump(page)) === av, 'anciennes règles : rien d\'effacé');
  noErr(errors, 'anciennes règles'); await ctx.close();
  }

  // 7. Coupée en route : reprise seule à l'ouverture ; connexion trop ancienne : demande de se reconnecter, sans boucle
  const coupe = Object.assign({}, plein); Object.keys(coupe).filter(k => k.startsWith(U) && !k.endsWith('meta/settings')).forEach(k => delete coupe[k]);
  ({ ctx, page, errors } = await open(cfg, coupe, Object.assign({ ls: { 'pf-suppr-uid-test': '1' } }, D))); await until(page, () => /sont supprimés/.test(document.getElementById('l-fin').textContent), null, 'reprise : suppression finie toute seule');
  check(!Object.keys(await page.evaluate(() => JSON.parse(sessionStorage.getItem('faux-parti')))).some(k => k.includes('uid-test')), 'reprise : plus rien'); noErr(errors, 'reprise'); await ctx.close();
  ({ ctx, page, errors } = await open(cfg, coupe, Object.assign({ ls: { 'pf-suppr-uid-test': '1' } }, D))); await page.addInitScript(() => { window.__PFLOW_ANCIEN__ = true; localStorage.setItem('pf-suppr-uid-test', '1'); sessionStorage.removeItem('faux-parti'); }); await page.reload().catch(() => {});
  await until(page, () => /Reconnecte-toi pour finir/.test(document.getElementById('l-fin').textContent), null, 'connexion ancienne : se reconnecter pour finir'); check(await page.isHidden('#app'), 'connexion ancienne : l\'appli ne s\'ouvre pas à moitié vide'); await ctx.close();
  // Relecture d'avant la 0.2.3 : réseau coupé au milieu des opérations (plusieurs lots) : dit, jamais une moitié de compte sans suite ; la reprise relit ce qui reste.
  const gros = Object.assign({}, plein); for (let i = 0; i < 900; i++) gros[U + 'entries/gros' + i] = { type: 'depense', label: 'Pain', amount: 1, date: D.date, month: D.date.slice(0, 7), createdAt: 1 };
  const lance = async p => { await p.fill('#sp-confirm', 'SUPPRIMER'); await p.click('[data-act="sp-go"]'); }, nbMien = db => Object.keys(db).filter(k => k.startsWith(U)).length;
  ({ ctx, page, errors } = await open(cfg, gros, D)); await waitApp(page); await ouvre(page); await A(page, '__PFLOW_COUPE__', 3); await lance(page);
  await until(page, () => !document.getElementById('s-login').hidden && /Reconnecte-toi pour finir/.test(document.getElementById('l-fin').textContent), null, 'coupée au milieu : dit de se reconnecter'); await until(page, () => document.getElementById('panel-bg').hidden, null, 'coupée au milieu : fenêtre refermée');
  const moitie = await dump(page); check(nbMien(moitie) > 0 && nbMien(moitie) < nbMien(gros) && await page.isHidden('#app') && await page.evaluate(() => localStorage.getItem('pf-suppr-uid-test')) === '1', 'coupée au milieu : reprise notée (' + nbMien(moitie) + ' sur ' + nbMien(gros) + ' restent)'); await ctx.close();
  ({ ctx, page, errors } = await open(cfg, moitie, Object.assign({ ls: { 'pf-suppr-uid-test': '1' } }, D))); await until(page, () => /sont supprimés/.test(document.getElementById('l-fin').textContent), null, 'reprise après coupure : finie');
  const fini = await page.evaluate(() => JSON.parse(sessionStorage.getItem('faux-parti'))); check(!Object.keys(fini).some(k => k.includes('uid-test') || k.includes(MOI)) && Object.keys(autres).every(k => JSON.stringify(fini[k]) === JSON.stringify(autres[k])), 'reprise après coupure : plus rien à soi, rien des autres'); noErr(errors, 'reprise après coupure'); await ctx.close();
  // Compte supprimé mais réponse perdue : la suppression se termine quand même, l'appli ne reste pas figée
  ({ ctx, page, errors } = await open(cfg, plein, D)); await waitApp(page); await ouvre(page); await A(page, '__PFLOW_PERDUE__', 1); await lance(page); await until(page, () => /sont supprimés/.test(document.getElementById('l-fin').textContent), null, 'réponse perdue : compte bien supprimé'); await ctx.close();
  // Fenêtre refermée avant le début : rien ; pendant : elle reste
  const attente = (p, k) => p.evaluate(k => { window[k] = new Promise(r => { window.__suite = r; }); }, k);
  ({ ctx, page, errors } = await open(cfg, plein, D)); await waitApp(page); await ouvre(page); const intact = JSON.stringify(await dump(page)); await attente(page, '__PFLOW_ATTENTE_PREUVE__'); await lance(page); await page.click('#panel-close'); await until(page, () => document.getElementById('panel-bg').hidden, null, 'refermée avant le début'); await page.evaluate(() => window.__suite()); await page.waitForTimeout(300);
  check(await page.isVisible('#app') && nbMien(await dump(page)) === nbMien(JSON.parse(intact)), 'refermée avant le début : rien d\'effacé, l\'appli marche');
  await A(page, '__PFLOW_ATTENTE_PREUVE__', null); await page.click('[data-act="sp-open"]'); await until(page, () => document.getElementById('sp-confirm'), null, 'rouverte'); await attente(page, '__PFLOW_ATTENTE__'); await lance(page); await until(page, () => localStorage.getItem('pf-suppr-uid-test') === '1', null, 'suppression commencée');
  await page.click('#panel-close'); await page.keyboard.press('Escape'); await page.waitForTimeout(400); check(await page.isVisible('#sp-body'), 'pendant la suppression : la fenêtre reste'); await page.evaluate(() => { window.__suite(); window.__PFLOW_ATTENTE__ = null; }); await until(page, () => /sont supprimés/.test(document.getElementById('l-fin').textContent), null, 'puis le compte est supprimé'); noErr(errors, 'fenêtre refermée'); await ctx.close();

  // 8. Accueil animé : à chaque arrivée sur la connexion, montants différents et justes, passe d'un toucher ; effets réduits : jamais
  const scene = () => page.evaluate(() => { const n = e => +e.textContent.replace('−', '-').replace(/[^\d-]/g, ''), P = [...document.querySelectorAll('.ac-pill b')].map(n); return { P, mots: [...document.querySelectorAll('.ac-pill span')].map(e => e.textContent).join(), somme: P.reduce((t, x) => t + x, 0), i: localStorage.getItem('pf-accueil') }; });
  const montant = () => page.evaluate(() => +document.querySelector('.ac-left b').textContent.replace(/[^\d-]/g, ''));
  // Où sont le logo et le montant pendant l'animation : logo au centre, au-dessus ; montant avalé au centre du logo ; puis logo à sa place.
  const places = async quand => {
    const P = await page.evaluate(() => { const A = document.getAnimations().filter(a => a.effect.target.closest('#s-login')), avant = A.map(a => a.currentTime), c = e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, m = document.querySelector('.lockup svg'), n = document.querySelector('.ac-left b');
      const M = m.getAnimations().find(a => a.effect.getKeyframes().length > 4).effect.getComputedTiming(), a = t => A.forEach(x => { x.pause(); x.currentTime = t; }), V = n.getAnimations()[0].effect.getComputedTiming();
      a(M.delay + 560); const pose = c(m), haut = n.getBoundingClientRect().top - m.getBoundingClientRect().bottom; a(V.delay + V.duration - 1); const mm = c(m), nn = c(n); a(M.endTime); const fin = m.getBoundingClientRect(), W = innerWidth, H = innerHeight, defile = scrollY; A.forEach((x, i) => { x.currentTime = avant[i]; x.play(); }); return { pose, haut, ecart: Math.hypot(mm[0] - nn[0], mm[1] - nn[1]), fin: [fin.left, fin.top, fin.right, fin.bottom], W, H, defile }; });
    check(Math.abs(P.pose[0] - P.W / 2) < 2 && Math.abs(P.pose[1] - (P.H / 2 - 122)) < 2 && P.haut > 10, quand + ' : logo au centre, au-dessus du montant (' + P.pose.map(Math.round) + ' sur ' + P.W + 'x' + P.H + ')');
    check(P.ecart < 4, quand + ' : le montant finit dans le logo (écart ' + P.ecart.toFixed(1) + ' px)'); check(P.defile === 0 && P.fin[0] >= 0 && P.fin[1] >= 0 && P.fin[2] <= P.W && P.fin[3] <= P.H, quand + ' : le logo rejoint une place visible (' + P.fin.map(Math.round) + ')');
  };
  ({ ctx, page, errors } = await open(cfg, {}, Object.assign({ noUser: true, accueil: true }, D))); await until(page, () => document.querySelector('.accueil'), null, 'accueil animé (déjà vu avant : rejoué)'); await places('ouverture'); const s1 = await scene(); check(/^[0-4]$/.test(s1.i) && s1.P.length === 4 && s1.P[0] > 0 && s1.P.slice(1).every(x => x < 0), 'accueil : un revenu, trois sorties (' + s1.P + ', scène ' + s1.i + ')');
  check(await page.evaluate(() => [...document.querySelectorAll('.ac-pill')].every(p => { const m = new DOMMatrix(p.getAnimations()[0].effect.getKeyframes()[1].transform), l = innerWidth / 2 + m.e; return l >= 8 && l + p.offsetWidth <= innerWidth - 8; })), 'accueil : aucune opération coupée au bord');
  await until(page, v => { const b = document.querySelector('.ac-left b'); return b && +b.textContent.replace(/[^\d-]/g, '') === v; }, s1.somme, 'accueil : le montant défile jusqu\'au total'); check(await montant() === s1.somme && s1.somme > 150, 'accueil : « Il te reste » est le vrai total (' + await montant() + ' / ' + s1.somme + ')');
  await until(page, () => !document.querySelector('.accueil'), null, 'accueil : finit seul'); check(await page.evaluate(() => { const m = document.querySelector('.lockup svg'), c = getComputedStyle(m); return !document.querySelector('#s-login').getAnimations({ subtree: true }).length && c.opacity === '1' && c.color === getComputedStyle(document.querySelector('.lockup')).color && c.transform === 'none'; }), 'après : connexion prête, logo à sa place et à sa couleur, rien en cours');
  await page.reload(); await until(page, () => document.querySelector('.accueil'), null, 'ouverture suivante : rejoué'); const s2 = await scene(); check(s2.mots !== s1.mots && s2.i !== s1.i, 'accueil : jamais deux fois la même scène (' + s1.mots + ' / ' + s2.mots + ')');
  await until(page, () => document.getElementById('s-boot').hidden, null, 'chargement parti'); await page.mouse.click(180, 300); await until(page, () => !document.querySelector('.accueil'), null, 'un toucher la passe');
  check(await page.evaluate(() => document.querySelector('#s-login').getAnimations({ subtree: true }).length === 0 && getComputedStyle(document.querySelector('.lockup svg')).opacity === '1'), 'passée : connexion prête, rien en cours'); await page.fill('#l-email', 'a@b.fr'); noErr(errors, 'accueil'); await ctx.close();
  ({ ctx, page, errors } = await open(cfg, fx.docs, Object.assign({ accueil: true }, D))); await waitApp(page); await page.evaluate(() => { window.__PFLOW_ANCIEN__ = true; }); await reglages(page, 'compte'); await page.evaluate(() => { document.body.style.paddingBottom = '900px'; scrollTo(0, 9999); }); await page.evaluate(() => { [...document.querySelectorAll('[data-act="logout"]')].find(e => e.offsetWidth).click(); }); await until(page, () => document.querySelector('.accueil') && document.getElementById('app').hidden, null, 'déconnexion : accueil animé'); await places('déconnexion');
  await page.evaluate(() => window.__PFLOW_ENTRER__()); await waitApp(page); check(await page.isHidden('#s-login'), 'connexion pendant l\'animation : l\'appli s\'ouvre'); noErr(errors, 'accueil, déconnexion'); await ctx.close();
  // Un toucher passe l'animation sans activer le bouton caché dessous
  ({ ctx, page, errors } = await open(cfg, {}, Object.assign({ noUser: true, accueil: true }, D))); await until(page, () => document.querySelector('.accueil') && document.getElementById('s-boot').hidden, null, 'accueil prêt à être passé');
  const sous = await page.evaluate(() => { const r = document.getElementById('l-switch').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); if (cfg.hasTouch) await page.touchscreen.tap(...sous); else await page.mouse.click(...sous);
  await until(page, () => !document.querySelector('.accueil'), null, 'passé d\'un toucher'); await page.waitForTimeout(400); check((await T(page, '#login-title')) === 'Connexion' && await page.isHidden('#panel-bg'), 'passer l\'animation n\'active rien dessous'); noErr(errors, 'accueil, toucher'); await ctx.close();
  // Fichier de l'accueil très lent (version web) : montants cachés tout de suite, puis la connexion sans animation
  ({ ctx, page, errors } = await open(cfg, fx.docs, Object.assign({ accueil: true }, D))); await waitApp(page); let lacher; const lent = new Promise(r => { lacher = r; }); await page.route('**/accueil-*.js', async r => { await lent; await r.continue(); }); await reglages(page, 'compte'); await page.locator('[data-act="logout"]:visible').first().click();
  await until(page, () => document.getElementById('app').hidden, null, 'déconnexion : montants cachés tout de suite'); await until(page, () => !document.getElementById('s-login').hidden, null, 'fichier lent : connexion directe'); lacher(); await page.waitForTimeout(400); check(!(await page.$('.accueil')), 'fichier arrivé trop tard : pas d\'animation sur la connexion'); await ctx.close();
  ({ ctx, page, errors } = await open(cfg, {}, Object.assign({ noUser: true, accueil: true, ls: { 'pf-effets': 'reduits' } }, D))); await until(page, () => !document.getElementById('s-login').hidden, null, 'effets réduits : connexion directe'); await page.waitForTimeout(200); check(!(await page.$('.accueil')), 'effets réduits : pas d\'animation'); await ctx.close();

  // 9. Verrou (Android) : seulement avec un compte ouvert (retour sur l'APK 174)
  const natif = f => page.evaluate(f => window.__NATIF__.filter(x => x.f === f).map(x => x.o && x.o.hide), f), verrou = () => page.evaluate(() => document.documentElement.classList.contains('locked') + '|' + localStorage.getItem('pf-verrou') + '|' + localStorage.getItem('pf-deconnecte'));
  const login = l => until(page, () => !document.getElementById('s-login').hidden && !document.documentElement.classList.contains('locked'), null, l);
  ({ ctx, page, errors } = await open(cfg, fx.docs, Object.assign({ android: true, ls: { 'pf-verrou': '1' } }, D))); await until(page, () => window.__NATIF__.some(x => x.f === 'authenticate'), null, 'verrou : demandé à l\'ouverture');
  check(await verrou() === 'true|1|null' && await page.isVisible('#s-lock'), 'verrou : l\'écran reste caché tant que ce n\'est pas déverrouillé (' + await verrou() + ')');
  await until(page, () => /Réessaie/.test(document.getElementById('lk-error').textContent), null, 'verrou : refus'); await page.waitForTimeout(700); await page.evaluate(() => { window.__VERROU__ = { ok: true }; }); await page.click('#lk-btn'); await waitApp(page); await until(page, () => !document.documentElement.classList.contains('locked'), null, 'verrou : ouvert');
  await page.evaluate(() => { window.__PFLOW_ANCIEN__ = true; window.__NATIF__.length = 0; }); await reglages(page, 'compte'); await page.locator('[data-act="logout"]:visible').first().click(); await login('déconnexion : écran de connexion, sans verrou');
  check(await verrou() === 'false|1|1' && String(await natif('setPrivacy')) === 'false', 'déconnexion : réglage du verrou gardé, aperçu plus caché (' + await verrou() + ', ' + await natif('setPrivacy') + ')');
  await page.evaluate(() => window.dispatchEvent(new Event('pf-locked'))); check(!(await natif('authenticate')).length, 'déconnecté : retour dans l\'appli, rien n\'est demandé');
  await page.evaluate(() => { window.__NATIF__.length = 0; window.__PFLOW_ENTRER__(); }); await waitApp(page); check(await verrou() === 'false|1|null' && String(await natif('setPrivacy')) === 'true' && !(await natif('authenticate')).length, 'reconnexion : verrou de nouveau actif, pas demandé tout de suite');
  noErr(errors.filter(e => !/not implemented/.test(e)), 'verrou'); await page.reload(); await until(page, () => window.__NATIF__.some(x => x.f === 'authenticate') && document.documentElement.classList.contains('locked'), null, 'ouverture suivante : verrou demandé'); await ctx.close();
  ({ ctx, page, errors } = await open(cfg, {}, Object.assign({ android: true, noUser: true, ls: { 'pf-verrou': '1' } }, D))); await login('déjà déconnecté avant la mise à jour : le verrou s\'efface'); await page.reload(); await login('ouverture sans compte : connexion directe');
  check(!(await natif('authenticate')).length && !(await natif('setPrivacy')).length, 'ouverture sans compte : aucun déverrouillage'); await ctx.close();
  ({ ctx, page, errors } = await open(cfg, fx.docs, Object.assign({ android: true, ls: { 'pf-verrou': '1', 'pf-deconnecte': '1' } }, D))); await until(page, () => window.__NATIF__.some(x => x.f === 'authenticate'), null, 'compte retrouvé alors que l\'appareil le croyait fermé : verrou demandé'); check(await verrou() === 'true|1|null', 'compte retrouvé : écran verrouillé (' + await verrou() + ')'); await ctx.close();
}

// Patch 15 : textes légaux (À propos, écran de connexion) et contact.
async function scenarioTextes(cfg, fx, tag) {
  const D = { date: fx.expect._date }, T = (p, sel) => p.locator(sel).first().innerText().then(clean);
  let { ctx, page, errors } = await open(cfg, fx.docs, D); await waitApp(page); await reglages(page, 'apropos'); const large = await page.isVisible('#set-home'); // liste gardée à gauche
  for (const [k, mot] of [['confidentialite', 'Enbref'], ['conditions', 'niunebanque'], ['mentions', 'OVHSAS'], ['outils', 'Firebase']]) {
    await page.click('#sub-apropos [data-sub="' + k + '"]'); await until(page, s => document.querySelector(s).textContent.length > 80, '#sub-' + k, 'texte ' + k);
    check((await T(page, '#sub-' + k)).toLowerCase().includes(mot.toLowerCase()) && await page.evaluate(() => document.querySelectorAll('.set-sub:not([hidden])').length === 1), 'textes : ' + k + ' affiché seul');
    check(large ? await page.getAttribute('#set-home [data-sub="apropos"]', 'aria-current') === 'page' && await page.locator('#sub-' + k + ' .lg-tete h2').count() === 1 : /Confidentialit|Condition|Mention|Outil/.test(await page.innerText('#ctx h1')), 'textes : ' + k + ' a son titre');
    if (k === 'confidentialite') {
      const h = i => page.locator('[data-k="s-confidentialite-' + i + '"]'), garde = await h(0).elementHandle(); await h(0).click(); await until(page, () => document.querySelectorAll('#sub-confidentialite .lg-txt').length === 1, null, 'pli ouvert');
      await page.waitForTimeout(350); await h(5).click(); await until(page, () => { const x = document.querySelectorAll('#sub-confidentialite .lg-txt'); return x.length === 1 && /CNIL/.test(x[0].textContent); }, null, 'un seul pli ouvert à la fois');
      check(await garde.evaluate(e => e.isConnected && e.getAttribute('aria-expanded') === 'false'), 'plis : en-têtes gardés, jamais recréés'); await page.waitForTimeout(350); await h(5).click(); await until(page, () => !document.querySelector('#sub-confidentialite .lg-txt'), null, 'pli refermé');
      check(await page.evaluate(() => [...document.querySelectorAll('#sub-confidentialite a[target]')].every(a => a.rel.includes('noopener') && a.href.startsWith('https://'))), 'liens dehors : sûrs');
    }
    if (k === 'outils') { await page.click('[data-act="texte-licences"]'); await until(page, () => /Apache License/.test((document.querySelector('#panel .lg-lic') || {}).textContent || ''), null, 'licences complètes'); await page.keyboard.press('Escape'); await until(page, () => document.getElementById('panel-bg').hidden, null, 'licences fermées'); }
    await page.locator('[data-act="sub-back"]:visible').first().click(); await until(page, () => !document.getElementById('sub-apropos').hidden, null, 'retour à À propos');
  }
  // Un paragraphe laissé ouvert, un tour dans une autre page : un seul toucher le referme
  const va = async k => { await page.click('#sub-apropos [data-sub="' + k + '"]'); await until(page, s => document.querySelectorAll(s).length > 1, '#sub-' + k + ' .lg-head', 'page ' + k); await page.waitForTimeout(350); }, revient = async () => { await page.locator('[data-act="sub-back"]:visible').first().click(); await until(page, () => !document.getElementById('sub-apropos').hidden, null, 'retour'); };
  await va('confidentialite'); await page.click('[data-k="s-confidentialite-0"]'); await until(page, () => document.querySelector('#sub-confidentialite .lg-txt'), null, 'paragraphe ouvert'); await revient(); await va('conditions'); await page.click('[data-k="s-conditions-1"]'); await page.waitForTimeout(350); await revient(); await va('confidentialite');
  check(await page.locator('#sub-confidentialite .lg-txt').count() === 1, 'paragraphe resté ouvert'); await page.click('[data-k="s-confidentialite-0"]'); await until(page, () => !document.querySelector('#sub-confidentialite .lg-txt'), null, 'refermé d\'un seul toucher'); await revient();
  noErr(errors, 'textes'); await ctx.close();
  // Écran de connexion : lisibles avant d'avoir un compte, et une adresse pour qui ne peut plus entrer
  ({ ctx, page, errors } = await open(cfg, {}, Object.assign({ noUser: true, ls: { 'pf-accueil': 'vu' } }, D))); await until(page, () => !document.getElementById('s-login').hidden && document.getElementById('s-boot').hidden, null, 'connexion');
  for (const k of ['conditions', 'confidentialite']) { await page.click('#login-form [data-k="' + k + '"]'); await until(page, () => document.querySelector('#panel .lg-fold'), null, k + ' avant la connexion'); await page.click('#panel [data-k="p-' + k + '-0"]'); await until(page, () => document.querySelector('#panel .lg-txt'), null, k + ' : pli dans la fenêtre'); await page.waitForTimeout(350); await page.click('#panel-close'); await until(page, () => document.getElementById('panel-bg').hidden, null, 'fenêtre fermée'); }
  await page.click('[data-act="contact-aide"]'); await until(page, () => /contact@pofly\.fr/.test(document.getElementById('panel-body').textContent), null, 'aide à la connexion'); check(/^mailto:contact@pofly\.fr\?subject=/.test(await page.getAttribute('#panel a.btn', 'href')), 'aide : écrit à la bonne adresse');
  await page.screenshot({ path: join(OUT, tag + '-p15-aide.png') }); noErr(errors, 'textes, connexion'); await ctx.close();
}

// Check-up d'avant la 0.2.1 : chaque défaut trouvé a son contrôle.
async function scenarioCheckup(cfg, fx) {
  const U = 'users/uid-test/', E = fx.expect, m = E._date.slice(0, 7), d = Object.assign({}, fx.docs), op = (id, amount, day) => ({ op: id, label: 'Livret test', amount, date: m + '-' + day, month: m, createdAt: 1 });
  // Solde d'épargne noté le 5, versement automatique le 7 : il compte (avant : avalé par le solde).
  Object.assign(d, { [U + 'epargne/ck']: op('solde', 500, '05'), [U + 'periodiques/ck']: { type: 'epargne', label: 'Livret test', amount: 40, urssaf: false, freq: 'mois', start: '2026-01', end: null, createdAt: 1 }, [U + 'jours/ck']: { jour: 7, createdAt: 1 },
    [U + 'budgets/logement']: { montant: 600, createdAt: 1 }, [U + 'budgets/courses']: { montant: 80, createdAt: 1 }, [U + 'budgets/autres']: { montant: 50, createdAt: 1 },
    [U + 'budgets/banque']: { montant: 1, createdAt: 1 }, [U + 'entries/ckb']: { type: 'depense', label: 'Frais bancaires', amount: 9, urssaf: false, date: m + '-03', month: m, createdAt: 1 },
    [U + 'hebdo/ck']: { type: 'depense', label: 'Marché', amount: 10, wday: 1, start: '2026-01-05', end: null, urssaf: false, createdAt: 1 } });
  let { ctx, page, errors } = await open(cfg, d, { date: E._date });
  await waitApp(page);
  const lit = sel => page.locator(sel).first().innerText().then(clean), num = t => Number(t.replace(/[^0-9,]/g, '').replace(',', '.'));
  const liv = clean(await page.locator('#ep-card .row', { hasText: 'Livret test' }).innerText());
  check(liv.includes('540,00€'), 'épargne : versement automatique après le solde noté (' + liv + ')');
  // « dont X € de fixes » = total des charges fixes de la liste, fixes hebdo compris
  const dont = ((await lit('#legend')).match(/dont([\d,]+)€defixes/) || [])[1], tot = num((await page.locator('#lists [data-act="toggle-fixed"] .sum').innerText()));
  check(dont && num(dont) === tot, 'calcul : la part des fixes est celle de la liste (' + dont + ' / ' + tot + ')');
  check(!/Courses·/.test(clean(await page.locator('#lists .row', { hasText: 'Courses' }).first().innerText())), 'liste : la catégorie ne répète pas le libellé');
  await page.evaluate(() => document.querySelector('#dt-card [data-act="dette-open"]').click());
  await until(page, () => !document.getElementById('panel-bg').hidden, null, 'fenêtre d\'une dette');
  check(await page.evaluate(() => { const t = document.createElement('i'); t.style.color = 'var(--c-fixes)'; document.body.append(t); const c = getComputedStyle(t).color; t.remove(); return getComputedStyle(document.querySelector('.dt-bar i')).backgroundColor === c; }), 'dette : même couleur de barre dans la carte et la fenêtre');
  await page.keyboard.press('Escape'); await until(page, () => document.getElementById('panel-bg').hidden, null, 'fenêtre fermée');
  // Idée A : en clair, champs blancs dans les fenêtres ; le sombre ne change pas. Idée B : budgets aux couleurs de l'anneau.
  await page.evaluate(() => [...document.querySelectorAll('[data-act="add"]')].find(e => e.checkVisibility()).click());
  await until(page, () => document.querySelector('.sheet .input') && [...document.querySelectorAll('.sheet .input')].some(e => e.checkVisibility()), null, 'fenêtre d\'ajout');
  const champ = await page.evaluate(() => getComputedStyle([...document.querySelectorAll('.sheet .input')].find(e => e.checkVisibility())).backgroundColor);
  check((champ === 'rgb(255, 255, 255)') === (cfg.colorScheme !== 'dark'), 'fenêtre : champs blancs en clair seulement (' + champ + ')');
  await page.keyboard.press('Escape');
  const teintes = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#bg-card .bg-row')].map(e => [e.dataset.k, [(e.className.match(/\bk(\d)\b/) || [])[1], getComputedStyle(e.querySelector('.sw')).backgroundColor === getComputedStyle(e.querySelector('.bar i')).backgroundColor]])));
  check(teintes.logement[0] === '1' && teintes.courses[0] === '3' && teintes.banque[0] === '8' && teintes.autres[0] === '0' && Object.values(teintes).every(t => t[1]), 'budgets : couleurs de l\'anneau, pastille et barre pareilles (' + JSON.stringify(teintes) + ')');
  check(await page.evaluate(() => /gradient/.test(getComputedStyle(document.querySelector('.bg-row.k8.over .bar i+i')).backgroundImage)), 'budgets : dépassement hachuré pour la catégorie déjà rouge');
  noErr(errors, 'check-up'); await ctx.close();

  // Tailles d'écran, montants ordinaires puis très grands : rien ne sort de sa colonne, lignes alignées sur le titre.
  const gros = Object.assign({}, d, { [U + 'soldes/ck']: { montant: 1234567.89, date: E._date, createdAt: 9e12 }, [U + 'entries/ck']: { type: 'revenu', label: 'Vente', amount: 987654.32, urssaf: true, date: m + '-02', month: m, createdAt: 1 } });
  for (const [w, h] of cfg.isMobile ? [[320, 640], [360, 740], [800, 1200], [1024, 768]] : [[700, 800], [1024, 700], [1180, 820], [1920, 1080]]) for (const [nom, docs] of [['', d], [', gros montants', gros]]) {
    ({ ctx, page, errors } = await open(Object.assign({}, cfg, { viewport: { width: w, height: h } }), docs, { date: E._date }));
    await waitApp(page); if (w === 360) { await page.click('[data-act="next-month"]'); await page.click('[data-act="prev-month"]'); } await page.waitForTimeout(1100); // cartes arrivées à leur place
    const de = await page.evaluate(() => {
      const out = [], R = e => e.getBoundingClientRect(), vus = [...document.querySelectorAll('#v-mois .card, #v-mois .hero')].filter(e => e.checkVisibility() && !e.parentElement.closest('.card'));
      for (let i = 0; i < vus.length; i++) for (let j = i + 1; j < vus.length; j++) { const a = R(vus[i]), b = R(vus[j]); if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push((vus[i].id || vus[i].className) + ' × ' + (vus[j].id || vus[j].className)); }
      const g = document.createRange(); g.selectNodeContents(document.getElementById('hero-amount')); if (R(g).width > R(document.querySelector('.hero')).width + 1) out.push('gros chiffre trop large');
      const mt = document.querySelector('#ctx h1'); if (mt.scrollWidth > mt.clientWidth + 5) out.push('titre du mois coupé');
      if (document.documentElement.scrollWidth > innerWidth + 1) out.push('page plus large que l\'écran');
      for (const c of document.querySelectorAll('#ep-card, #dt-card, #bg-card, #fin-card')) { const t = c.querySelector('h3'), l = c.querySelector('.row-ico, .bg-row .l'); if (t && l && l.checkVisibility() && Math.abs(R(t).left - R(l).left) > 1.5) out.push(c.id + ' : lignes décalées du titre'); }
      return out;
    });
    check(!de.length, w + ' px' + nom + ' : rien ne se chevauche, tout est aligné' + (de.length ? ' (' + de.join(', ') + ')' : ''));
    await page.locator('[data-act="view"][data-view="annee"]:visible').click(); await page.waitForTimeout(700);
    const mi = await page.evaluate(() => { const b = document.querySelector('.minis').getBoundingClientRect(), x = [...document.querySelectorAll('.mini')].map(e => e.getBoundingClientRect()), last = x[x.length - 1], hauts = {}; [...document.querySelectorAll('.mini b')].forEach((e, i) => { const k = Math.round(x[i].top); (hauts[k] = hauts[k] || new Set()).add(Math.round(e.getBoundingClientRect().top)); }); return Math.abs(b.right - last.right) < 2 && Object.values(hauts).every(s => Math.max(...s) - Math.min(...s) <= 1); });
    check(mi, w + ' px' + nom + ' : cases de l\'année en rangées pleines, montants à la même hauteur');
    noErr(errors, 'check-up ' + w + ' px'); await ctx.close();
  }

  // Compte déjà à découvert, et rien facturé : textes justes.
  ({ ctx, page, errors } = await open(cfg, { [U + 'meta/settings']: { pro: true, taux: { 2026: 21.2 }, periodicite: 'mensuelle', epargne: true, objectif: 100, createdAt: 1 }, [U + 'soldes/a']: { montant: -50, date: E._date, createdAt: 1 } }, { date: E._date }));
  await waitApp(page);
  check((await lit('#fin-card')).includes('toncompteestàdécouvert.'), 'fin du mois : « ton compte est à découvert » quand il l\'est déjà');
  check(/Àdéclarerd'icile\d/.test(await lit('#urssaf-line')), 'URSSAF à 0 € : « À déclarer », pas « À payer »');
  noErr(errors, 'check-up, découvert'); await ctx.close();
}

// Relecture d'avant la 0.2.1 : un contrôle par défaut trouvé (dates du jeu : on est le 15 mars 2026).
async function scenarioRelecture(cfg) {
  const U = 'users/uid-test/', E = '2026-03-15', S0 = { pro: false, epargne: true, createdAt: 1 }, dep = (m, amount, label) => ({ type: 'depense', label, amount, urssaf: false, date: m + '-04', month: m, createdAt: 1 });
  const docs = { [U + 'meta/settings']: S0,
    [U + 'entries/s']: { type: 'revenu', label: 'Vente', amount: 3000, urssaf: false, date: '2025-12-03', month: '2025-12', createdAt: 1 },
    [U + 'entries/l1']: dep('2025-12', 600, 'Loyer'), [U + 'entries/l2']: dep('2026-01', 600, 'Loyer'), [U + 'entries/l3']: dep('2026-02', 600, 'Loyer'),
    [U + 'epargne/a']: { op: 'solde', label: 'Livert A', amount: 6000, date: '2025-12-20', month: '2025-12', createdAt: 1, champFutur: 'gardé' }, [U + 'buts/a']: { compte: 'Livert A', montant: 9000, date: null, createdAt: 1, champFutur: 'gardé' },
    [U + 'periodiques/v']: { type: 'epargne', label: 'Vacances', amount: 100, urssaf: false, freq: 'mois', start: '2026-01', end: null, createdAt: 1, champFutur: 'gardé' }, [U + 'jours/v']: { jour: 5, createdAt: 1 },
    [U + 'epargne/v']: { op: 'solde', label: 'Vacances', amount: 1000, date: '2026-03-10', month: '2026-03', createdAt: 1 },
    [U + 'budgets/courses']: { montant: 300, mois: { '2026-04': 500 }, createdAt: 1, champFutur: 'gardé' } };
  const { ctx, page, errors } = await open(cfg, docs, { date: E }); await waitApp(page);
  const db = () => dump(page), txt = async sel => clean(await page.locator(sel).first().innerText());
  const ferme = async () => { await page.keyboard.press('Escape'); await until(page, () => document.getElementById('panel-bg').hidden, null, 'fenêtre fermée'); };
  // 1. Équilibre : les mois sans revenu comptent (1 800 € de loyer sur 3 000 €), et non les seuls mois avec un revenu (20 %).
  check(/60%/.test(await txt('#rp-card')), 'équilibre : mois sans revenu comptés (' + await txt('#rp-card') + ')');
  // 2. Jour d'un versement d'épargne changé : le passé garde son jour, un solde déjà noté ne bouge pas.
  const vac = async () => clean(await page.locator('#ep-card .row', { hasText: 'Vacances' }).innerText());
  check((await vac()).includes('1000,00€'), 'épargne : 1 000 € avant (' + await vac() + ')');
  await page.locator('#ep-card .row', { hasText: 'Vacances' }).click(); await until(page, () => !document.getElementById('panel-bg').hidden, null, 'compte ouvert');
  await page.click('#panel-body [data-act="edit-per"]'); await until(page, () => document.getElementById('f-when') && document.getElementById('f-when').checkVisibility(), null, 'versement ouvert');
  await page.click('#f-when'); await until(page, () => !!document.querySelector('.pop .cal-d[data-d="20"]'), null, 'calendrier du versement');
  await page.click('.pop .cal-d[data-d="20"]'); await page.click('#f-save');
  await until(page, k => window.__PFLOW_DB__.dump()[k].end === '2026-03', U + 'periodiques/v', 'versement : l\'ancien s\'arrête en mars');
  let d = await db(); const nv = Object.keys(d).find(k => k.startsWith(U + 'periodiques/') && k !== U + 'periodiques/v');
  check(nv && d[nv].start === '2026-04' && d[nv].end === null && d[nv].amount === 100 && d[nv].champFutur === 'gardé' && d[U + 'jours/v'].jour === 5 && d[U + 'jours/' + nv.split('/').pop()].jour === 20, 'versement : le 20 à partir d\'avril, le 5 avant');
  await page.waitForTimeout(300); check((await vac()).includes('1000,00€') && !(await vac()).includes('·'), 'épargne : toujours 1 000 €, un seul versement affiché (' + await vac() + ')');
  // 3. Compte d'épargne renommé : son but le suit.
  if (!(await page.isHidden('#panel-bg'))) await ferme();
  await page.waitForTimeout(400);
  await page.locator('#ep-card .row', { hasText: 'Livert A' }).click(); await until(page, () => !document.getElementById('panel-bg').hidden, null, 'Livert A ouvert');
  await page.click('#panel-body [data-act="edit-ep"]'); await until(page, () => document.getElementById('f-label').checkVisibility(), null, 'solde ouvert');
  await page.fill('#f-label', 'Livret A'); await page.click('#f-save');
  await until(page, k => window.__PFLOW_DB__.dump()[k].compte === 'Livret A', U + 'buts/a', 'but : suit le compte renommé');
  d = await db(); check(d[U + 'buts/a'].montant === 9000 && d[U + 'buts/a'].champFutur === 'gardé' && d[U + 'epargne/a'].label === 'Livret A', 'but : rien d\'autre ne change');
  await page.waitForTimeout(400); check(clean(await page.locator('#ep-card .row', { hasText: 'Livret A' }).innerText()).includes('sur9000€'), 'but : affiché sous le nouveau nom');
  // 4. Budget de tous les mois retiré : le mois réglé à part (avril) reste.
  await page.evaluate(() => document.querySelector('#bg-card [data-k="courses"]').click()); await until(page, () => !document.getElementById('panel-bg').hidden, null, 'budget ouvert');
  await page.click('[data-act="bg-del"]'); await page.click('[data-act="bg-del"]');
  await until(page, k => { const b = window.__PFLOW_DB__.dump()[k]; return b && b.montant === null; }, U + 'budgets/courses', 'budget retiré');
  d = await db(); check(d[U + 'budgets/courses'].mois['2026-04'] === 500 && d[U + 'budgets/courses'].champFutur === 'gardé', 'budget : avril réglé à part, gardé');
  await page.click('[data-act="next-month"]'); await until(page, () => /500/.test((document.getElementById('bg-card') || {}).innerText || ''), null, 'budget d\'avril toujours affiché');
  noErr(errors, 'relecture'); await ctx.close();
  // 5. Hors ligne, mois de l'an dernier jamais lu sur cet appareil : pas de comparaison à 0 €, elle arrive avec le réseau.
  const an = { [U + 'meta/settings']: S0, [U + 'recurring/f']: { type: 'depense', label: 'Loyer', amount: 500, urssaf: false, start: '2025-01', end: null, createdAt: 1 }, [U + 'entries/x']: dep('2025-03', 70, 'Courses') };
  const o = await open(cfg, an, { date: E, vide: true }); await waitApp(o.page); await o.page.waitForTimeout(400);
  check(await o.page.evaluate(() => document.getElementById('casc-mode').hidden), 'hors ligne : pas de comparaison sans les données');
  await o.page.evaluate(([k, v]) => { window.__PFLOW_VIDE__ = null; window.__PFLOW_DB__.set(k, v); }, [U + 'entries/x', an[U + 'entries/x']]);
  await until(o.page, () => !document.getElementById('casc-mode').hidden, null, 'réseau revenu : la comparaison est là');
  await o.page.click('#casc-mode [data-v="an"]'); await until(o.page, () => /570/.test(document.getElementById('legend').innerText), null, 'comparaison : 570 € en mars 2025');
  noErr(o.errors, 'relecture, hors ligne'); await o.ctx.close();
}

// --rapide (APK de test) : seulement le jeu de données le plus récent, sur téléphone clair et PC sombre, et un nouveau
// compte sur téléphone ; le test complet (tous les jeux, tous les écrans) reste obligatoire avant chaque publication.
const RAPIDE = process.argv.includes('--rapide');
const RAPIDE_CFG = ['téléphone clair', 'PC sombre'];
const onlyFx = process.env.FX ? new RegExp(process.env.FX) : null; // ex. FX=0.1.2
const onlyCfg = process.env.CFG ? new RegExp(process.env.CFG) : null; // ex. CFG=PC
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null; // ex. ONLY=Epargne pour un seul scénario
// --cible=epargne,annee (demande du propriétaire, 22/12/2026) : seulement ce qui a un rapport avec les changements.
//  - toujours : les données (tous les jeux 0.1.0 → dernier, téléphone clair) ;
//  - les zones touchées : tous les écrans avec le dernier jeu ; téléphone clair et PC sombre avec les jeux d'avant.
// Patch 17 : outils prêtés à tests/patch17.mjs.
const OUTILS = { open, waitApp, check, until, dump, reglages, noErr, txt, clean, eur, num, legend, calme, OUT, DIST, URL_APP };
const ZONES = {
  mois: 'Patch3|Patch4|Patch5|Patch5Ecrans|Patch7|Patch12|Patch13|Checkup|Relecture|P17-base|P17-masque|P17-entreVous|P17-rappels', annee: 'Patch5Annee|Patch5Ecrans|Patch12|Checkup|P17-masque|P17-caf',
  saisie: 'Saisie|Patch3|Patch6|Patch12|Patch13|P17-saisie|P17-entreVous', fixes: 'Saisie|Patch3|Patch6|Patch10|Relecture|P17-fixes', rappels: 'P17-rappels|P17-fixes', urssaf: 'Patch4|Patch5|Patch8|Patch12',
  epargne: 'Epargne|OffreEpargne|Patch4|Patch12|Checkup|Relecture', dettes: 'Patch10', foyer: 'Patch13|Partage|P17-entreVous', idees: 'Idees|Patch15', compte: 'Patch15|Patch8|Acces', aide: 'Patch15|Idees', tuto: 'P17-visite|Patch6|Patch13|Patch14|Patch15|Nouveautes', budgets: 'Patch12|Checkup|Relecture',
  donnees: 'Sauvegardes|Patch6|Patch8|Patch9|Patch13|P17-base|P17-entreVous', demarrage: 'RefaireConfig|NouveauCompte', acces: 'Acces|Demandes|Patch9|Patch15|Textes', textes: 'Textes', maj: 'MisesAJour|MajAndroid|Nouveautes',
  look: 'Couleurs|Apparence|Navigation|Patch5Ecrans|Patch7|Patch11|Patch14|Goutte|Checkup',
};
const CIBLE = (process.argv.find(a => a.startsWith('--cible=')) || '').slice(8).split(',').filter(Boolean);
for (const z of CIBLE) if (!ZONES[z]) { console.error('Zone inconnue : ' + z + '. Zones : ' + Object.keys(ZONES).join(', ')); process.exit(1); }
const CIBLE_RE = CIBLE.length ? new RegExp('^(' + CIBLE.map(z => ZONES[z]).join('|') + ')$') : null;
let curLast = false;
const vise = name => !CIBLE_RE || (/^(Donnees|LectureSeule|Sauvegardes)$/.test(name) && curCfg && curCfg.name === 'téléphone clair') ||
  (CIBLE_RE.test(name) && (curLast || !curCfg || curCfg.name === 'téléphone clair' || (/^(Patch|P17)/.test(name) && RAPIDE_CFG.includes(curCfg.name))));
let current = '';
let curCfg = null; // une configuration peut se limiter à certains scénarios (`only`)
const go = async (name, fn) => { if ((!only || only.test(name)) && vise(name) && !(curCfg && curCfg.only && !curCfg.only.test(name))) { current = name; await run(fn, name); } };
for (const file of fixtures) {
  const fx = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures', file), 'utf8'));
  if (onlyFx && !onlyFx.test(file)) continue;
  const last = file === fixtures[fixtures.length - 1];
  if (RAPIDE && !last) continue;
  const oldFormat = !('epargne' in fx.docs['users/uid-test/meta/settings']);
  for (const cfg of CONFIGS.filter(c => (!onlyCfg || onlyCfg.test(c.name)) && (!RAPIDE || RAPIDE_CFG.includes(c.name)))) {
    const tag = file.replace('.json', '') + '-' + cfg.name.replace(/\s+/g, '-');
    const before = failures;
    curCfg = cfg; curLast = last;
    if (cfg.only && file !== fixtures[fixtures.length - 1]) continue;
    console.log('▶ ' + file + ' · ' + cfg.name);
    await go('Donnees', () => scenarioDonnees(cfg, fx, tag));
    await go('LectureSeule', () => scenarioLectureSeule(cfg, fx, tag));
    await go('Saisie', () => scenarioSaisie(cfg, fx, tag));
    await go('Couleurs', () => scenarioCouleurs(cfg, fx, tag));
    await go('Acces', () => scenarioAcces(cfg, fx, tag));
    await go('Sauvegardes', () => scenarioSauvegardes(cfg, fx, tag));
    await go('MisesAJour', () => scenarioMisesAJour(cfg, fx, tag));
    if (last && cfg.isMobile) await go('MajAndroid', () => scenarioMajAndroid(cfg, fx, tag));
    if (fx.expect.epargne) await go('Epargne', () => scenarioEpargne(cfg, fx, tag));
    if (oldFormat) await go('OffreEpargne', () => scenarioOffreEpargne(cfg, fx, tag));
    if (cfg.name === 'téléphone clair') await go('RefaireConfig', () => scenarioRefaireConfig(cfg, fx, tag));
    // Patch 3 : scénario écrit pour le jeu 0.1.3 (montants précis) ; patch 4 : jeu 0.1.4.
    if (file === 'v0.1.3-beta.json' && cfg.name !== 'tablette clair') await go('Patch3', () => scenarioPatch3(cfg, fx, tag));
    if (file === 'v0.1.4-beta.json' && cfg.name !== 'tablette clair') await go('Patch4', () => scenarioPatch4(cfg, fx, tag));
    if (file === 'v0.1.4-beta.json') await go('Patch5', () => scenarioPatch5(cfg, fx, tag));
    if (file === 'v0.1.4-beta.json') await go('Patch5Annee', () => scenarioPatch5Annee(cfg, fx, tag));
    if (file === 'v0.1.4-beta.json') await go('Patch5Ecrans', () => scenarioPatch5Ecrans(cfg, fx, tag));
    if (file === 'v0.1.4-beta.json') await go('Patch6', () => scenarioPatch6(cfg, fx, tag));
    if (last) {
      await go('Demandes', () => scenarioDemandes(cfg, fx, tag));
      await go('Nouveautes', () => scenarioNouveautes(cfg, fx, tag));
      await go('Apparence', () => scenarioApparence(cfg, fx, tag));
      await go('Navigation', () => scenarioNavigation(cfg, fx, tag));
      await go('Patch7', () => scenarioPatch7(cfg, fx, tag));
      if (cfg.name !== 'tablette clair') await go('Patch8', () => scenarioPatch8(cfg, fx, tag));
      await go('Patch9', () => scenarioPatch9(cfg, fx, tag));
      await go('Patch10', () => scenarioPatch10(cfg, fx, tag));
      await go('Patch11', () => scenarioPatch11(cfg, fx, tag));
      await go('Goutte', () => scenarioGoutte(cfg, fx));
      await go('Patch12', () => scenarioPatch12(cfg, fx, tag));
      await go('Patch13', () => scenarioPatch13(cfg, fx, tag));
      await go('Partage', () => scenarioPartage(cfg, fx, tag));
      await go('Idees', () => scenarioIdees(cfg, fx, tag));
      await go('Patch14', () => scenarioPatch14(cfg, fx, tag));
      await go('Patch15', () => scenarioPatch15(cfg, fx, tag)); await go('Textes', () => scenarioTextes(cfg, fx, tag));
      for (const [nom, f] of Object.entries(P17)) await go('P17-' + nom, () => f(OUTILS, cfg, fx, tag));
      await go('Checkup', () => scenarioCheckup(cfg, fx));
      await go('Relecture', () => scenarioRelecture(cfg));
    }
    console.log(failures === before ? '   ✓ ok' : '   ✗ ' + (failures - before) + ' échec(s)');
  }
}
curCfg = null;
for (const cfg of CONFIGS.filter(c => c.name === 'téléphone clair' || (!RAPIDE && c.name === 'PC clair'))) {
  const before = failures;
  console.log('▶ nouveau compte · ' + cfg.name);
  await go('NouveauCompte', () => scenarioNouveauCompte(cfg, 'nouveau-' + cfg.name.replace(/\s+/g, '-')));
  console.log(failures === before ? '   ✓ ok' : '   ✗ échec');
}

await browser.close();
server.close();
console.log('\n' + (failures ? '✗ ' + failures + ' échec(s) sur ' + checks + ' vérifications' : '✓ ' + checks + ' vérifications réussies'));
process.exit(failures ? 1 : 0);
