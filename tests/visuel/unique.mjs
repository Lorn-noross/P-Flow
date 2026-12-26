// Vidéo du propriétaire (26/12/2026, APK de test 4) : « j'ai l'impression que ça fait un double clic ». Le « + » ouvrait la fenêtre pendant l'appui,
// puis le doigt, en se levant, touchait ce qui était arrivé dessous : liste des catégories, clavier, ou fenêtre refermée aussitôt.
// Un appui = un seul geste : la fenêtre s'ouvre, sans rien d'autre, quels que soient la durée de l'appui, l'endroit et la vitesse du téléphone.
import { chromium } from 'playwright';
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
let faux = 0, n = 0; const dit = (pb, t) => { n++; if (pb.length) { faux++; console.log('✗ ' + t + ' : ' + pb.join(' ; ')); } };
const ETAT = () => {
  const vu = s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length && !e.closest('[hidden]')), a = document.activeElement, pb = [];
  return { ouverte: !document.querySelector('#sheet-bg').hidden && !document.querySelector('#sheet-bg').dataset.closing, liste: vu('.pop'), clavier: !!(a && a.matches('input:not([type="checkbox"]),textarea')), erreur: document.querySelector('#f-error').textContent.trim(), fantomes: window.__F.splice(0), type: document.querySelector('#type-seg [aria-pressed="true"]')?.dataset.type, vue: document.querySelector('.tabbar').dataset.view, page: [...document.querySelectorAll('.view')].filter(x => !x.hidden).map(x => x.id.slice(2)).join() };
};
for (const [style, lent, vues, calme] of [['verre', 1, ['mois', 'fixes', 'annee', 'reglages']], ['verre', 5, ['mois', 'fixes']], ['calculette', 3, ['mois', 'fixes']], ['verre', 1, ['fixes'], true]]) {
  const x = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'dark', locale: 'fr-FR', timezoneId: 'Europe/Paris', reducedMotion: calme ? 'reduce' : 'no-preference' }), p = await x.newPage(), err = []; p.on('pageerror', e => err.push(e.message));
  await p.addInitScript(() => { window.__m = []; window.__F = []; addEventListener('message', e => window.__m.push(e.data)); for (const t of ['mousedown', 'click']) document.addEventListener(t, e => { if (e.isTrusted && !e.target.closest('.tabbar,#sheet-close')) window.__F.push(t + ' sur ' + (e.target.id || e.target.closest('[id]')?.id)); }, true); });
  await p.goto('file://' + (process.env.APPLI || '/tmp/demo/appli.html')); await p.waitForFunction(() => window.__m.some(x => x.pret)); await p.waitForTimeout(900);
  const c = await x.newCDPSession(p), T = (type, a) => c.send('Input.dispatchTouchEvent', { type, touchPoints: a ? [a] : [] }), pose = async () => { await p.waitForTimeout(420); await p.waitForFunction(() => __REPOS__(), null, { timeout: 8000 }).catch(() => {}); };
  const ou = s => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, s), appui = async (a, ms) => { await T('touchStart', a); await p.waitForTimeout(ms); await T('touchEnd'); };
  if (style !== 'verre') { for (const s of ['.tabbar [data-view="reglages"]', '[data-act="sub"][data-sub="apparence"]', '[data-act="style"][data-t="' + style + '"]']) { await p.evaluate(s => document.querySelector(s).click(), s); await pose(); } }
  await c.send('Emulation.setCPUThrottlingRate', { rate: lent });
  const ferme = async () => { await p.evaluate(() => { if (document.querySelector('.pop')) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }); await p.waitForTimeout(250); await p.evaluate(() => { const b = document.querySelector('#sheet-bg'); if (!b.hidden && !b.dataset.closing) document.querySelector('#sheet-close').click(); }); await pose(); await p.evaluate(() => { window.__F.length = 0; if (document.activeElement) document.activeElement.blur(); }); };
  const juste = (e, v) => [!e.ouverte && 'fenêtre refermée', e.liste && 'une liste s\'est ouverte', e.clavier && 'clavier ouvert', e.erreur && 'message « ' + e.erreur + ' »', e.fantomes.length && e.fantomes.join(', '), e.type !== 'depense' && 'type ' + e.type, (e.vue !== v || e.page !== v) && 'écran ' + e.page].filter(Boolean);
  const q = style + (lent > 1 ? ', téléphone ×' + lent + ' plus lent' : '') + (calme ? ', effets réduits' : '');
  for (const v of vues) {
    // un onglet, touché de même : il change d'écran, rien d'autre
    await p.evaluate(() => { window.__F.length = 0; }); if ((await p.evaluate(ETAT)).vue !== v) { await appui(await ou('.tabbar [data-view="' + v + '"]'), 90); await pose(); const e = await p.evaluate(ETAT); dit([e.ouverte && 'fenêtre ouverte', e.liste && 'liste ouverte', e.clavier && 'clavier', e.fantomes.length && e.fantomes.join(', '), (e.vue !== v || e.page !== v) && 'écran ' + e.page].filter(Boolean), q + ', onglet ' + v); }
    if (v === 'reglages') continue; // pas de « + » ici
    const f = await ou('.tabbar .fab');
    for (const [ms, dx, dy] of [[0, 0, 0], [40, 0, 0], [70, -14, -10], [100, 0, 0], [140, 14, 8], [220, 0, -14], [420, 0, 0]]) { await appui({ x: f.x + dx, y: f.y + dy }, ms); await pose(); dit(juste(await p.evaluate(ETAT), v), q + ', ' + v + ', appui de ' + ms + ' ms'); await ferme(); }
    // double toucher : le deuxième ne compte pas, la fenêtre reste ouverte et vierge
    for (const ecart of [60, 130, 220]) { await appui(f, 50); await p.waitForTimeout(ecart); await appui(f, 40); await pose(); const e = await p.evaluate(ETAT); e.fantomes = []; dit(juste(e, v), q + ', ' + v + ', double toucher à ' + ecart + ' ms'); await ferme(); }
  }
  // une fois ouverte, elle répond tout de suite
  await appui(await ou('.tabbar [data-view="mois"]'), 70); await pose();
  await appui(await ou('.tabbar .fab'), 70); await pose(); await appui(await ou('#f-cat'), 60); await p.waitForTimeout(500); dit((await p.evaluate(ETAT)).liste ? [] : ['ne s\'ouvre pas'], q + ', « Catégorie » touchée ensuite'); await ferme();
  await appui(await ou('.tabbar .fab'), 70); await pose(); await appui(await ou('#f-amount'), 60); await p.waitForTimeout(300); dit((await p.evaluate(ETAT)).clavier ? [] : ['pas de clavier'], q + ', montant touché ensuite'); await ferme();
  await appui(await ou('.tabbar [data-view="mois"]'), 70); await pose(); await appui(await ou('.tabbar .fab'), 70); await pose(); const croix = await ou('#sheet-close'); await ferme();
  await appui(await ou('.tabbar .fab'), 70); await p.waitForFunction(k => { const r = document.querySelector('#sheet-close').getBoundingClientRect(); return Math.hypot(r.x + r.width / 2 - k.x, r.y + r.height / 2 - k.y) < 12; }, croix); await appui(croix, 40); await pose(); dit((await p.evaluate(ETAT)).ouverte ? ['reste ouverte'] : [], q + ', fermée pendant qu\'elle s\'ouvre');
  dit(err, q + ', erreurs'); await x.close();
}
// à la souris : un double clic sur « Ajouter » ouvre la fenêtre, curseur sur le montant, et c'est tout
for (const vp of [{ width: 1280, height: 800 }, { width: 420, height: 844 }]) {
  const x = await nav.newContext({ viewport: vp, colorScheme: 'dark' }), p = await x.newPage(); await p.addInitScript(() => { window.__m = []; window.__F = []; addEventListener('message', e => window.__m.push(e.data)); }); await p.goto('file://' + (process.env.APPLI || '/tmp/demo/appli.html')); await p.waitForFunction(() => window.__m.some(x => x.pret)); await p.waitForTimeout(900);
  for (const coups of [1, 2]) { const b = await p.evaluate(() => { const r = [...document.querySelectorAll('.fab,.side-add')].find(e => e.getClientRects().length).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await p.mouse.click(...b, { clickCount: coups, delay: 40 }); await p.waitForTimeout(1300); const e = await p.evaluate(ETAT); dit([!e.ouverte && 'fenêtre refermée', e.liste && 'liste ouverte', e.erreur && 'message « ' + e.erreur + ' »', !e.clavier && 'curseur absent du montant'].filter(Boolean), 'souris, ' + vp.width + ' px, ' + coups + ' clic(s)'); await p.keyboard.press('Escape'); await p.waitForTimeout(900); dit((await p.evaluate(ETAT)).ouverte ? ['reste ouverte'] : [], 'souris, ' + vp.width + ' px, Échap'); }
  await x.close();
}
console.log(faux ? faux + ' défaut(s) sur ' + n : n + ' vérifications, 0 défaut'); await nav.close(); process.exitCode = faux || n < 90 ? 1 : 0;
