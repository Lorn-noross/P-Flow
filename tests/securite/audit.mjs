// Patch 9 : failles connues des bibliothèques livrées dans l'appli (npm audit), lancé à chaque construction.
// Échoue sur toute faille haute ou critique, sauf celles de la liste ci-dessous, vérifiées absentes de l'appli
// (code réservé à Node.js, jamais inclus dans la version web ni dans l'APK : vérifié le 15/12/2026 par une
// recherche dans dist/). Vide depuis la montée à Firebase 13 (patch 10), qui a corrigé les deux dernières.
import { execFileSync } from 'node:child_process';

const SERVEUR_SEULEMENT = {}; // { 'paquet': 'pourquoi il n\'est jamais dans l\'appli' }
let out;
try { out = execFileSync('npm', ['audit', '--omit=dev', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
catch (e) { out = e.stdout; } // npm audit renvoie un code d'erreur quand il trouve quelque chose
const rep = JSON.parse(out || '{}');
const vulns = rep.vulnerabilities || {};
const bad = [];
for (const [name, v] of Object.entries(vulns)) {
  if (v.severity !== 'high' && v.severity !== 'critical') continue;
  // Faille propre au paquet (via = avis) ou héritée d'une dépendance (via = noms de paquets).
  const own = (v.via || []).filter(x => typeof x === 'object');
  const from = (v.via || []).filter(x => typeof x === 'string');
  if (own.length && SERVEUR_SEULEMENT[name]) { console.log('  · ' + name + ' (' + v.severity + ') ignorée : ' + SERVEUR_SEULEMENT[name]); continue; }
  if (!own.length && from.length) continue; // seulement héritée : jugée sur le paquet d'origine
  bad.push(name + ' (' + v.severity + ')');
}
if (bad.length) { console.log('✗ Failles hautes ou critiques à corriger : ' + bad.join(', ')); process.exit(1); }
console.log('✓ Aucune faille haute ou critique dans le code livré.');
