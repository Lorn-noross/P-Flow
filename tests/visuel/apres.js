/* Démo : réglages reçus de la page, et gestes rejoués avec un doigt visible. */
(function () {
  var $ = function (s) { return Array.from(document.querySelectorAll(s)).find(function (e) { return e.getClientRects().length; }); };
  var dors = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); }, jeu = 0;
  var pt = document.createElement('i');
  pt.style.cssText = 'position:fixed;z-index:999;left:-22px;top:-22px;width:44px;height:44px;border-radius:50%;pointer-events:none;opacity:0;background:rgba(127,150,200,.35);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.75),0 0 0 1px rgba(0,0,0,.18);transition:opacity .16s';
  document.body.appendChild(pt);
  var X = 0, Y = 0, cible = null;
  function va(x, y) { X = x; Y = y; pt.style.transform = 'translate(' + x + 'px,' + y + 'px)'; }
  function env(t, el) { var e = new PointerEvent(t, { bubbles: true, cancelable: true, clientX: X, clientY: Y, pointerId: 77, pointerType: 'touch', isPrimary: true, button: t === 'pointermove' ? -1 : 0, buttons: t === 'pointerup' ? 0 : 1 }); (el || cible || document.body).dispatchEvent(e); }
  var mil = function (el) { var r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  async function pose(x, y) { va(x, y); pt.style.opacity = 1; await dors(130); cible = document.elementFromPoint(x, y); env('pointerdown'); }
  async function tire(x, y, ms) { var x0 = X, y0 = Y, t0 = performance.now(); for (;;) { await new Promise(requestAnimationFrame); var p = Math.min(1, (performance.now() - t0) / ms), k = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; va(x0 + (x - x0) * k, y0 + (y - y0) * k); env('pointermove'); if (p >= 1) return; } }
  function leve() { env('pointerup'); pt.style.opacity = 0; cible = null; }
  async function touche(el, tient) { el = typeof el === 'string' ? $(el) : el; if (!el) return; var c = mil(el); await pose(c[0], c[1]); await dors(tient || 110); leve(); el.click(); }
  var onglet = function (v) { return $('.tabbar [data-view="' + v + '"]'); };
  async function ferme() { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); var c = $('#sheet-close'); if (c) c.click(); await dors(420); }
  async function depart(v) { await ferme(); if ((location.hash || '#mois').slice(1) !== (v || 'mois') || !$('#v-' + (v || 'mois'))) onglet(v || 'mois').click(); var b = $('#back-today'); if (b) b.click(); scrollTo({ top: 0, behavior: 'instant' }); await dors(700); }
  async function defile(y, ms) { var y0 = scrollY, t0 = performance.now(); for (;;) { await new Promise(requestAnimationFrame); var p = Math.min(1, (performance.now() - t0) / ms), k = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; scrollTo({ top: y0 + (y - y0) * k, behavior: 'instant' }); if (p >= 1) return; } }
  var haut = function (el, t) { return scrollY + el.getBoundingClientRect().top - t; };
  var ligne = function (txt) { return Array.from(document.querySelectorAll('#lists .row')).find(function (r) { return r.textContent.includes(txt); }); };
  var SC = {
    barre: async function () { await depart(); var a = mil(onglet('mois')), b = mil(onglet('annee')), c = mil(onglet('fixes')); await pose(a[0], a[1]); await dors(260); await tire(b[0], b[1], 1300); await dors(320); await tire(c[0], c[1], 700); await dors(250); leve(); if (!document.documentElement.classList.contains('mv-barre')) onglet('fixes').click(); await dors(1200); await touche(onglet('annee')); await dors(1100); await touche(onglet('mois')); },
    ouvre: async function () { await depart(); await touche('.fab'); await dors(1500); await touche('#sheet-close'); await dors(900); await touche($('.quick [data-type="epargne"]')); await dors(1300); await touche('#sheet-close'); await dors(900); await touche('#ctx [data-act="er-menu"]'); await dors(1200); await ferme(); },
    glisse: async function () { await depart(); await pose(300, 420); await tire(150, 424, 750); await dors(250); await tire(90, 424, 160); leve(); await dors(1300); await pose(90, 420); await tire(300, 424, 220); leve(); await dors(1300); await touche(onglet('fixes')); await dors(1100); await touche(onglet('annee')); await dors(1200); await touche(onglet('mois')); },
    chiffres: async function () { await depart(); await touche('#hero-mode [data-v="reste"]'); await dors(1200); await touche('#hero-mode [data-v="compte"]'); await dors(1200); await touche('[data-act="prev-month"]'); await dors(1200); await touche('[data-act="next-month"]'); },
    doigt: async function () { await depart(); var q = document.querySelectorAll('.quick .qi'), a = mil(q[0]), b = mil(q[1]); await pose(a[0], a[1]); await dors(550); leve(); await dors(450); await pose(b[0], b[1]); await dors(250); await tire(b[0] + 70, b[1] + 46, 600); await dors(300); leve(); await dors(700); var u = $('#urssaf-line').getBoundingClientRect(); await pose(u.left + 90, u.top + u.height / 2); await dors(600); leve(); await dors(500); var f = mil($('.fab')); await pose(f[0], f[1]); await dors(300); await tire(f[0] - 46, f[1] - 40, 500); await dors(250); leve(); },
    listes: async function () {
      await depart(); await touche('#urssaf-line'); await dors(1200); await touche('#urssaf-line'); await dors(1000);
      await touche('.fab'); await dors(1100); for (var ty of ['epargne', 'dette', 'revenu', 'depense']) { await touche('#type-seg [data-type="' + ty + '"]'); await dors(950); } await touche('#sheet-close'); await dors(800);
      await defile(haut($('#lists'), 90), 800); await dors(200); await touche('.fab'); await dors(700);
      var m = $('#f-amount'), l = $('#f-label'); for (var t of ['1', '12', '12,', '12,5']) { m.value = t; m.dispatchEvent(new Event('input', { bubbles: true })); await dors(110); } l.value = 'Boulangerie'; l.dispatchEvent(new Event('input', { bubbles: true })); l.blur(); m.blur(); await dors(500);
      await touche('#sheet .sheet-actions .primary'); await dors(1900);
      var r = ligne('Boulangerie'); if (r) { await touche(r); await dors(1100); await touche('#f-delete'); await dors(500); await touche('#f-delete'); await dors(1500); }
    },
    haut: async function () { await depart(); await defile(620, 1500); await dors(1300); await defile(0, 1100); }
  };
  addEventListener('message', async function (e) {
    var d = e.data || {}; if (d.mv && window.__MV__) window.__MV__(d.mv);
    if (d.joue && SC[d.joue]) { var n = ++jeu; try { await dors(200); await SC[d.joue](); } catch (x) { pt.style.opacity = 0; } if (n === jeu) parent.postMessage({ fini: d.joue }, '*'); }
  });
  (function pret() { var h = document.getElementById('hero-amount'), b = document.getElementById('s-boot'); if (h && h.textContent !== '…' && b.hidden) parent.postMessage({ pret: 1 }, '*'); else setTimeout(pret, 120); })();
})();
