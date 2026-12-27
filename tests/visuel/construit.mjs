// Démo tactile et base des contrôles visuels : la vraie appli (faux Firebase, données inventées) dans une seule page.
// Comparer à une ancienne version : la construire depuis son étiquette git, puis APPLI=<sa page> devant le contrôle.
// Page « avant / après » du patch 14 (choix mouvement par mouvement) : `git show 3e24bd6:tests/visuel/page.html`.
// node tests/visuel/construit.mjs [dossier]
import { build, mergeConfig } from 'vite';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import base, { TODAY, QUI } from '../../docs/maquettes/patch13/donnees.mjs';
import cfg from '../vite.config.js';
import { latestNotes } from '../../vite.config.js';
const ICI = fileURLToPath(new URL('.', import.meta.url)), OUT = process.argv[2] || '/tmp/demo', TMP = '/tmp/demo-build', lire = f => readFileSync(f, 'utf8');
await build(mergeConfig(cfg, { configFile: false, build: { minify: process.env.LISIBLE ? false : undefined, outDir: TMP, emptyOutDir: true, assetsInlineLimit: 1e6, cssCodeSplit: false, modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } } }));
const U = 'users/uid-test/', T0 = Date.parse('2026-01-01T08:00:00Z'), docs = Object.assign({ 'allowlist/test@example.invalid': { addedAt: 1 } }, base);
docs[U + 'meta/settings'] = Object.assign({}, base[U + 'meta/settings'], { foyer: { partage: 'revenus', membres: { camille: { nom: 'Camille', couleur: 'rose', pro: true, taux: null, createdAt: T0 }, alex: { nom: 'Alex', couleur: 'turquoise', pro: false, taux: null, createdAt: T0 + 1 } } } });
for (const [id, qui] of Object.entries(QUI)) docs[U + 'qui/' + id] = { membre: qui, createdAt: T0 };
docs[U + 'soldes/b'] = { montant: 1386.4, date: '2026-10-20', createdAt: Date.parse('2026-10-20T19:00:00Z') };
docs[U + 'buts/v'] = { compte: 'Vacances', montant: 1500, date: '2027-06', createdAt: T0 };
docs[U + 'budgets/courses'] = { montant: 420, createdAt: T0 }; docs[U + 'budgets/transport'] = { montant: 180, createdAt: T0 };
// Patch 17 : dépenses avancées, remboursement, abonnement à l'essai, activité.
docs[U + 'meta/settings'].activite = 'services'; docs[U + 'recurring/vid'] = { type: 'depense', label: 'Abonnement vidéo', amount: 13.99, urssaf: false, start: '2026-11', end: null, createdAt: T0 }; docs[U + 'abonnements/vid'] = { rappel: 'essai', fin: '2026-11-02', createdAt: T0 }; docs[U + 'remboursements/r'] = { date: '2026-09-30', lignes: [{ de: 'alex', a: 'camille', montant: 64.2 }], createdAt: Date.parse('2026-09-30T18:00:00Z') };
[['Courses', 112.4, '03', 'camille'], ['Restaurant', 62, '10', 'alex'], ['Courses', 96.3, '14', 'camille']].forEach(([label, amount, j, membre], i) => { const date = '2026-10-' + j, createdAt = Date.parse(date + 'T10:00:00Z'); docs[U + 'entries/av' + i] = { type: 'depense', label, amount, urssaf: false, date, month: '2026-10', createdAt }; docs[U + 'avances/av' + i] = { membre, mois: '2026-10', createdAt }; });
docs[U + 'dettes/d'] = { label: 'Crédit voiture', total: 7200, mensualite: 200, start: '2025-06', jour: 10, createdAt: T0 };
const LS = { 'pf-nouveautes': latestNotes().version, 'pf-tuto': 'vu', 'pf-solde-plus-tard': TODAY + '|fin', 'pf-copie-uid-test': '2027-01-01', 'pf-suivi': '0', 'pf-offre-ep': '2026-01-01|9', 'pf-effets': 'normal', 'pf-maj-auto': 'jamais' };
const A = join(TMP, 'assets'), fs = readdirSync(A), js = lire(join(A, fs.find(f => f.endsWith('.js')))), css = lire(join(A, fs.find(f => f.endsWith('.css'))));
let h = lire(join(TMP, 'index.html'));
h = h.replace(/<link rel="(icon|apple-touch-icon|manifest)"[^>]*>\s*/g, '').replace(/<script type="module"[^>]*src=[^>]*><\/script>/, '').replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>');
const J = o => JSON.stringify(o).replace(/</g, '\\u003c'), S = s => s.replace(/<\/script/gi, '<\\/script');
h = h.replace(/<script>/, () => '<script>' + S(lire(join(ICI, 'avant.js')).replace('__LS__', J(LS)).replace('__SEED__', J(docs))) + '</script>\n<script>');
h = h.replace(/<\/body>/, () => '<script type="module">' + S(js) + '</script>\n<script>' + S(lire(join(ICI, 'apres.js'))) + '</script>\n</body>');
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'appli.html'), h);
rmSync(TMP, { recursive: true, force: true });
console.log('appli.html', (h.length / 1024).toFixed(0), 'Ko');
