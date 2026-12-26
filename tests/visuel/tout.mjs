// Contrôles visuels, à lancer avant de montrer quoi que ce soit au propriétaire dès qu'un style, un fond, une animation ou un écran change.
// Chacun attrape une erreur qu'il a déjà dû signaler (voir « Erreurs déjà reprises » dans CLAUDE.md).
// node tests/visuel/tout.mjs [clarte fusion coupures bulle unique centre arrets redessins vides fluide gestes chaos]   (~10 min pour tout)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const ICI = fileURLToPath(new URL('.', import.meta.url)), C = [
  ['clarte', 'Couleurs claires en sombre ou l\'inverse, haut de l\'écran au défilement'],
  ['fusion', 'Un style qui déborde sur un autre'],
  ['coupures', 'Changements brusques, sans animation'],
  ['bulle', 'La fenêtre part ronde du bouton et y rentre ronde ; ni le bouton ni la page ne se décalent'],
  ['unique', 'Un appui = un seul geste : le « + » ouvre la fenêtre et rien d\'autre (ni liste, ni clavier, ni message)'],
  ['centre', 'Bulle de la barre du bas décalée de son onglet (téléphone, PC, quatre styles)'],
  ['arrets', 'Un geste qui part en plusieurs fois ou se fige au milieu, comme sur son téléphone'],
  ['redessins', 'Ce qui est redessiné alors qu\'on le voit : les « actualisations » de son téléphone, que Chrome cache'],
  ['vides', 'Images incomplètes ou écran vide pendant un mouvement (clignotements)'],
  ['fluide', 'Arrêts en changeant d\'onglet'],
  ['gestes', 'Arrêts dans les autres gestes (+, mois, menus, cartes)'],
  ['chaos', 'Touchers rapides au hasard : tout finit à sa place'],
], voulu = process.argv.slice(2), F = [];
const lance = f => spawnSync(process.execPath, [join(ICI, f + '.mjs')], { encoding: 'utf8', env: process.env, maxBuffer: 1e8 });
const b = lance('construit'); if (b.status) { console.log(b.stdout, b.stderr); process.exit(1); }
for (const [f, t] of C) { if (voulu.length && !voulu.includes(f)) continue; const r = lance(f), ok = r.status === 0; if (!ok) F.push(f); console.log((ok ? '✅ ' : '❌ ') + t); const L = (r.stdout + (r.status == null || /Error/.test(r.stderr) ? r.stderr : '')).split('\n').filter(Boolean); console.log((ok ? L.slice(-1) : L.filter(x => !x.startsWith('✓')).slice(-14)).map(x => '   ' + x.slice(0, 180)).join('\n')); }
console.log(F.length ? 'À corriger : ' + F.join(', ') : 'Tout est bon.'); process.exitCode = F.length ? 1 : 0;
