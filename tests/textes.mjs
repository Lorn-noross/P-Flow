// Textes légaux (patch 15) : complets, à jour partout, typographie correcte. `--complet` (sortie publique) exige aussi le nom de l'éditeur et l'emplacement des données.
import { readFileSync } from 'node:fs';
import { TEXTES, EDITEUR, REGION, CONTACT, nb } from '../src/textes.js';
import { accueil, pages, licences, LIBRES } from '../scripts/textes.mjs';
const R = new URL('../', import.meta.url), lire = p => readFileSync(new URL(p, R), 'utf8'); let n = 0, ko = 0;
const check = (ok, quoi) => { n++; if (!ok) { ko++; console.log('❌ textes : ' + quoi); } };
check(accueil() === lire('site/index.html') && /connect-src 'none'; form-action 'none'/.test(accueil()), 'site/index.html : script changé sans refaire son empreinte, ou envoi autorisé (node scripts/textes.mjs)');
for (const [f, h] of Object.entries(pages())) { let v = ''; try { v = lire('site/' + f); } catch { /* absent */ } check(v === h, 'site/' + f + ' à refaire (node scripts/textes.mjs)'); }
check(lire('public/licences.txt') === licences(), 'public/licences.txt à refaire (node scripts/textes.mjs)');
const tout = Object.values(TEXTES).flatMap(x => [...(x.bref || []), ...(x.f || []).flat()]);
for (const t of tout) { const x = nb(t).replace(/<[^>]*>/g, ''); check(!/ [:;!?%»]|« /.test(x), 'espace insécable : ' + x.slice(0, 60)); check(!/ {2}|\bvous\b|\bvotre\b/i.test(x), 'tutoiement ou double espace : ' + x.slice(0, 60)); }
// Ce que la CNIL demande de dire (cnil.fr/fr/node/489) : responsable, buts et bases, durées, destinataires, transferts, droits, plainte.
const conf = JSON.stringify(TEXTES.confidentialite); for (const m of ['Responsable de tes données', 'contrat', 'intérêt légitime', 'ton accord', '180 jours', '90 jours', 'États-Unis', 'Data Privacy Framework', 'GitHub', 'OVH', 'supprimer', 'Récupérer', 'opposer', 'limiter', 'CNIL', 'obligatoire', 'automatiquement', CONTACT]) check(conf.includes(m), 'confidentialité : il manque « ' + m + ' »');
for (const m of ['OVH SAS', 'GitHub, Inc.', 'Google Cloud France', EDITEUR || 'particulier']) check(JSON.stringify(TEXTES.mentions).includes(m), 'mentions légales : il manque « ' + m + ' »');
check(lire('public/supprimer-compte.html').includes('mailto:' + CONTACT) && lire('site/index.html').includes('mailto:' + CONTACT), 'contact : même adresse partout');
// Une bibliothèque ajoutée doit avoir sa licence dans la liste.
const connues = LIBRES.map(x => x[1]).concat('@capacitor/app', '@capacitor/keyboard', '@capacitor/local-notifications'); for (const d of Object.keys(JSON.parse(lire('package.json')).dependencies)) check(connues.includes(d), 'licence à ajouter pour ' + d);
const blancs = [!EDITEUR && 'nom de l\'éditeur', !REGION && 'emplacement de Firestore'].filter(Boolean);
if (blancs.length) { if (process.argv.includes('--complet')) check(false, 'à compléter avant la sortie publique : ' + blancs.join(', ')); else console.log('⚠️ textes à compléter avant la sortie publique : ' + blancs.join(', ')); }
console.log(ko ? '❌ textes : ' + ko + ' sur ' + n : '✅ textes : ' + n + ' vérifications'); process.exit(ko ? 1 : 0);
