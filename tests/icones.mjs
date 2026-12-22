// Icônes du web : quand une image change, son adresse doit changer aussi (`?v=N`), sinon les navigateurs et l'appli web
// installée gardent l'ancienne (icône noir et blanc du 15/12/2026 restée invisible sur le web : `?v=3` pas monté).
// Nouvelle icône : monter V partout (index.html, telecharger.html, manifest.webmanifest, sw.js), puis recopier ici V et EMPREINTE.
// node tests/icones.mjs (aussi lancé par tests/run.mjs)
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const V = 6, EMPREINTE = '1262e9a039c9aa97';
const lire = f => readFileSync(new URL('../' + f, import.meta.url));
const FICHIERS = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'icon.svg', 'apple-touch-icon.png'];
const h = createHash('sha256'); FICHIERS.forEach(f => h.update(lire('public/' + f)));
const vue = h.digest('hex').slice(0, 16);
let ko = 0;
const ok = (c, t) => { if (!c) { ko++; console.log('✗ ' + t); } };
ok(vue === EMPREINTE, 'icônes changées : monter le numéro de version partout, puis V et EMPREINTE ici (' + vue + ')');
for (const f of ['index.html', 'public/telecharger.html', 'public/manifest.webmanifest', 'public/sw.js']) {
  const refs = String(lire(f)).match(/(apple-touch-icon|icon(-[a-z0-9-]+)?)\.(png|svg)(\?v=\d+)?/g) || [];
  ok(refs.length > 0 && refs.every(r => r.endsWith('?v=' + V)), f + ' : toutes les icônes en ?v=' + V + ' (' + refs.join(', ') + ')');
}
ok(String(lire('public/sw.js')).includes("CACHE = 'pflow-v" + V + "'"), 'sw.js : CACHE pflow-v' + V);
console.log(ko ? '✗ Icônes du web : ' + ko + ' échec(s)' : '✓ Icônes du web : même version partout (v' + V + ')');
process.exit(ko ? 1 : 0);
