// Écrit, à partir de src/textes.js, les trois pages légales du site (site/*.html) et, à partir des bibliothèques installées,
// public/licences.txt. À relancer après tout changement de texte ou de bibliothèque : node scripts/textes.mjs
// tests/textes.mjs vérifie que rien n'a été oublié.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { TEXTES, MAJ, CONTACT, nb } from '../src/textes.js';
const R = new URL('../', import.meta.url), lire = p => readFileSync(new URL(p, R), 'utf8');

// site/index.html n'accepte que son propre script, reconnu à son empreinte (CSP) : la refaire à chaque retouche du script, sinon il ne marche plus.
export const accueil = () => { const s = lire('site/index.html'), js = s.match(/<script>([\s\S]*?)<\/script>/)[1]; return s.replace(/script-src 'sha256-[^']*'/, "script-src 'sha256-" + createHash('sha256').update(js).digest('base64') + "'"); };

export function pages() {
  const s = lire('site/index.html'), entre = (a, b, d = 0) => { const i = s.indexOf(a, d); return s.slice(i, s.indexOf(b, i) + b.length); };
  const tete = entre('<meta name="theme-color"', '</style>').replace(/<!--[\s\S]*?-->\n/, ''), haut = entre('<header', '</header>').replace(/href="#"/, 'href="index.html"').replace(/href="#/g, 'href="index.html#'), bas = entre('<footer', '</footer>').replace(/href="#/g, 'href="index.html#'), logo = entre('<svg width="0"', '</svg>\n\n');
  return Object.fromEntries(Object.values(TEXTES).filter(x => x.page).map(x => [x.page, `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>${x.t} de Pofly</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; font-src 'self'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${x.t} de Pofly, l’appli de budget.">
<!-- Page écrite par scripts/textes.mjs à partir de src/textes.js : ne pas la modifier ici. -->
${tete}
</head>
<body>
<a class="saut" href="#contenu">Aller au contenu</a>
${haut}
<main id="contenu" class="l legal">
<h1>${x.t}</h1>
<p class="maj">Mis à jour le ${MAJ}</p>
${x.bref ? '<ul class="card bref">\n' + x.bref.map(t => '<li>' + nb(t) + '</li>').join('\n') + '\n</ul>\n' : ''}${x.f.map(([t, ...l]) => '<h2>' + nb(t) + '</h2>\n' + l.map(p => '<p>' + nb(p) + '</p>').join('\n')).join('\n')}
</main>
${bas}
</body>
</html>
`]));
}

// Ce qui est vraiment dans l'appli construite (relevé du 23/12/2026) ; tests/textes.mjs prévient si package.json change.
export const LIBRES = [['Firebase (@firebase/*)', 'firebase', 'Copyright Google LLC'], ['Capacitor (@capacitor/core, app, keyboard, local-notifications, android)', '@capacitor/core'], ['Capacitor Firebase Authentication', '@capacitor-firebase/authentication', 'Copyright Robin Genz'], ['Figtree', '@fontsource-variable/figtree'], ['DSEG (écran du style Calculette)', 'src/fonts/DSEG-LICENSE.txt'], ['RE2JS', 're2js'], ['idb', 'idb'], ['tslib', 'tslib'], ['AndroidX', null, 'Copyright The Android Open Source Project']];
// Lignes coupées à la main recollées (elles se couperaient deux fois sur un téléphone) ; le texte ne change pas.
const recolle = t => t.split(/\n\s*\n/).map(p => p.split('\n').map(l => l.trim()).join(' ')).join('\n\n');
export function licences() {
  const mod = p => new URL('node_modules/' + p + '/', R), lic = p => ['LICENSE', 'LICENSE.txt'].map(f => new URL(f, mod(p))).find(existsSync);
  const apache = readFileSync(lic('@capacitor-firebase/authentication'), 'utf8').replace(/\r/g, '').trim(), out = [];
  for (const [nom, p, qui] of LIBRES) {
    const f = p && (p.startsWith('src/') ? new URL(p, R) : lic(p)), t = f ? readFileSync(f, 'utf8').replace(/\r/g, '').trim() : apache;
    out.push('• ' + nom + '\n\n' + (t === apache ? qui + '. Licence Apache 2.0, texte complet à la fin.' : recolle(t)));
  }
  return 'Pofly utilise ces outils libres. Voici leurs licences.\n\n' + out.join('\n\n\n') + '\n\n\n• Licence Apache 2.0\n\n' + recolle(apache) + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL('site/index.html', R), accueil());
  for (const [n, h] of Object.entries(pages())) writeFileSync(new URL('site/' + n, R), h);
  writeFileSync(new URL('public/licences.txt', R), licences());
  console.log('Pages légales du site et licences écrites (contact : ' + CONTACT + ').');
}
