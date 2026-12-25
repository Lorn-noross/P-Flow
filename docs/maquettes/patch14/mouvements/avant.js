/* Démo des mouvements : l'appli tourne sur des données inventées, rien n'est enregistré ni envoyé. */
(function () {
  var mem = {}, boite = { getItem: function (k) { return k in mem ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; }, clear: function () { mem = {}; }, key: function (i) { return Object.keys(mem)[i] || null; }, get length() { return Object.keys(mem).length; } };
  ['localStorage', 'sessionStorage'].forEach(function (n) { try { Object.defineProperty(window, n, { configurable: true, value: n === 'localStorage' ? boite : Object.assign({}, boite, { getItem: function () { return null; }, setItem: function () {} }) }); } catch (e) { /* tant pis */ } });
  var LS = __LS__; for (var k in LS) mem[k] = LS[k];
  if (/clair|sombre/.test(window.name)) mem['pf-theme'] = window.name;
  var D = Date, t0 = D.now(), base = D.parse('2026-10-22T10:00:00Z');
  function F() { var a = arguments; if (!new.target) return new D(F.now()).toString(); return a.length ? Reflect.construct(D, a, new.target) : Reflect.construct(D, [F.now()], new.target); }
  F.prototype = D.prototype; F.now = function () { return base + D.now() - t0; }; F.parse = D.parse; F.UTC = D.UTC; Object.setPrototypeOf(F, D); window.Date = F;
  window.fetch = function () { return Promise.resolve(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })); };
  window.__PFLOW_SEED__ = __SEED__;
  new MutationObserver(function () { var a = document.querySelector('.accueil'); if (a) a.click(); }).observe(document, { childList: true, subtree: true });
})();
