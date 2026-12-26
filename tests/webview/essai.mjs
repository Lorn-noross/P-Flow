// Vraie WebView : on touche l'écran, on lit combien d'images affichées avaient des morceaux manquants, et on filme.
import { _android } from 'playwright';
import { execSync, spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
const sh = (c, o) => { try { return execSync(c, { encoding: 'utf8', timeout: 60000, ...o }).trim(); } catch (e) { return 'ERREUR ' + (e.stderr || e.message).toString().slice(0, 300); } }, PKG = 'org.chromium.webview_shell', attends = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync('/tmp/sortie', { recursive: true });
http.createServer((q, r) => { try { const b = fs.readFileSync('/tmp/pages' + decodeURIComponent(q.url.split('?')[0])); r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(b); } catch (e) { r.statusCode = 404; r.end(); } }).listen(8000);
console.log(sh('adb reverse tcp:8000 tcp:8000'), sh('adb shell wm size'), sh('adb shell wm density'), sh('adb shell dumpsys webviewupdate | grep -i "current\\|version" | head -3'), sh('adb shell pm list packages | grep -i webview'));
const [tel] = await _android.devices(); console.log(tel.model());
for (const v of fs.readFileSync('tests/webview/versions.txt', 'utf8').trim().split(/\s+/)) {
  console.log('=== ' + v); sh('adb shell am force-stop ' + PKG); console.log(sh(`adb shell am start -a android.intent.action.VIEW -d http://localhost:8000/${v}/appli.html -n ${PKG}/.WebViewBrowserActivity`));
  await attends(9000); let page; try { const wv = await tel.webView({ pkg: PKG }, { timeout: 60000 }); page = await wv.page(); } catch (e) { console.log('pas de WebView', e.message.slice(0, 200)); sh('adb shell screencap -p /sdcard/x.png && adb pull /sdcard/x.png /tmp/sortie/echec-' + v + '.png'); continue; }
  console.log(page.url(), await page.evaluate(() => [navigator.userAgent, innerWidth, innerHeight, devicePixelRatio].join(' | ')));
  if (!page.url().includes('8000')) { await page.goto(`http://localhost:8000/${v}/appli.html`).catch(e => console.log(e.message)); }
  await attends(12000); await page.evaluate(() => { const d = document.documentElement; d.setAttribute('data-noir', ''); d.dataset.fond = 'halo'; d.dataset.accent = 'graphite'; }); await attends(3000);
  const cdp = await page.context().newCDPSession(page);
  const tape = async s => { const c = await page.evaluate(s => { const e = [...document.querySelectorAll(s)].find(e => e.getClientRects().length), r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, s); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c[0], y: c[1] }] }); await attends(70); await page.evaluate(() => performance.mark('mv-clic')); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const film = spawn('adb', ['shell', 'screenrecord', '--bit-rate', '16000000', '--time-limit', '170', '/sdcard/f.mp4']);
  for (const [t, s] of [['Année', '.tabbar [data-view="annee"]'], ['Courbe', '#v-annee .g-type button:last-of-type'], ['Barres', '#v-annee .g-type button:first-of-type'], ['Mois', '.tabbar [data-view="mois"]'], ['Réglages', '.tabbar [data-view="reglages"]'], ['Fixes', '.tabbar [data-view="fixes"]'], ['Plus', '.tabbar .fab'], ['Fermer', '#sheet-close'], ['Mois2', '.tabbar [data-view="mois"]'], ['Reste', '#hero-mode [data-v="reste"]']]) {
    try {
      const ev = [], on = e => ev.push(...e.value); cdp.on('Tracing.dataCollected', on);
      await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['cc', 'blink.user_timing', 'disabled-by-default-cc.debug'] } });
      await tape(s); await attends(6000); const fin = new Promise(r => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await fin; cdp.off('Tracing.dataCollected', on);
      const t0 = ev.find(e => e.name === 'mv-clic')?.ts || 0, ms = e => Math.round((e.ts - t0) / 1000), k = 'missing tiles';
      const D = ev.filter(e => e.name === 'LayerTreeHostImpl::CalculateRenderPasses' && e.args?.[k] != null), M = D.filter(e => e.args[k] > 0), O = ev.filter(e => e.name === 'DidPrepareTiles' && e.args.state?.did_oom_on_last_assign), lim = ev.find(e => e.name === 'DidPrepareTiles')?.args.state?.global_state;
      console.log(t.padEnd(9), 'images', D.length, '| incomplètes', M.length, M.slice(0, 14).map(e => ms(e) + 'ms:' + e.args[k] + '/r' + e.args.draw_result).join(' '), '| mémoire pleine', O.length, '| dessins', ev.filter(e => e.name === 'RasterTask').length, '| limite', lim && Math.round(lim.hard_memory_limit_in_bytes / 1e6));
    } catch (e) { console.log(t, 'ERREUR', e.message.slice(0, 200)); }
  }
  sh('adb shell pkill -2 screenrecord'); await attends(4000); film.kill(); console.log(sh('adb pull /sdcard/f.mp4 /tmp/sortie/' + v + '.mp4', { timeout: 120000 }));
}
await tel.close(); process.exit(0);
