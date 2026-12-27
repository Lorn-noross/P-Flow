// Cache de l'appli web (public/sw.js) : tous les fichiers d'une version sont gardés d'avance, ceux de la version d'avant restent (une
// fenêtre peut être encore ouverte dessus), les plus anciens partent. node tests/sw.mjs (aussi lancé par tests/run.mjs)
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const B = 'https://exemple.test/P-Flow/', abs = u => new URL(typeof u === 'string' ? u : u.url, B).href;
let ko = 0, n = 0; const ok = (c, t) => { n++; if (!c) { ko++; console.log('✗ ' + t); } };
const boites = new Map();
const boite = () => { const m = new Map(); return { m, async match(u) { const r = m.get(abs(u)); return r ? r.clone() : undefined; }, async add(u) { if (/absent/.test(u)) throw new Error('404'); m.set(abs(u), new Response(u)); }, async addAll(l) { for (const u of l) await this.add(u); }, async put(u, r) { m.set(abs(u), r); }, async keys() { return [...m.keys()].map(url => ({ url })); }, async delete(r) { return m.delete(abs(r)); } }; };
const caches = { async open(k) { if (!boites.has(k)) boites.set(k, boite()); return boites.get(k); }, async keys() { return [...boites.keys()]; }, async delete(k) { return boites.delete(k); }, async match(u) { for (const c of boites.values()) { const r = await c.match(u); if (r) return r; } } };
async function version(fichiers) {
  const E = {}, self = { location: new URL(B + 'sw.js'), addEventListener: (k, f) => { E[k] = f; }, skipWaiting() {}, clients: { async claim() {} } };
  vm.runInNewContext(src.replace('const FICHIERS = [];', 'const FICHIERS = ' + JSON.stringify(fichiers) + ';'), { self, caches, URL, Response, Set, Promise, fetch: async () => { throw new Error('hors ligne'); } });
  for (const k of ['install', 'activate']) { let p; E[k]({ waitUntil: x => { p = x; } }); await p; }
  return E;
}
const noms = () => [...boites.get('pflow-v6').m.keys()].filter(u => u.includes('/assets/')).map(u => u.split('/').pop()).sort().join();
ok(src.includes('const FICHIERS = [];'), 'emplacement de la liste');
// Un appareil d'avant le patch 17 : des fichiers de vieilles versions, aucune liste.
boites.set('vieux', boite()); boites.set('pflow-v6', boite()); for (const f of ['a1.js', 'a2.js']) await boites.get('pflow-v6').add('./assets/' + f);
let E = await version(['./assets/b.js', './assets/b-plus.js', './assets/absent.js']);
ok(!boites.has('vieux'), 'ancien cache retiré'); ok(noms() === 'a1.js,a2.js,b-plus.js,b.js', 'première version : tout gardé d\'avance, rien retiré (' + noms() + ')');
let r; E.fetch({ request: { method: 'GET', url: B + 'assets/b-plus.js', mode: 'no-cors' }, respondWith: p => { r = p; } }); ok(await (await r).text() === './assets/b-plus.js', 'écran chargé à la demande : lu hors ligne');
await version(['./assets/c.js']); ok(noms() === 'b-plus.js,b.js,c.js', 'version suivante : la précédente reste, les vieilles partent (' + noms() + ')');
await version(['./assets/d.js']); ok(noms() === 'c.js,d.js', 'encore une : deux versions gardées, pas plus (' + noms() + ')');
ok(!!(await caches.match('./index.html')), 'page de l\'appli gardée');
console.log(ko ? '✗ Cache web : ' + ko + ' échec(s)' : '✓ Cache web : ' + n + ' vérifications réussies'); process.exit(ko ? 1 : 0);
