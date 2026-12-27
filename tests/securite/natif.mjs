// Patch 10 : partie Android, sans rien construire. On vérifie que l'appli n'installe rien elle-même
// et que le code source garde ses protections (manifeste, configuration, verrou).
import { readFileSync } from 'node:fs';
const R = new URL('../../', import.meta.url);
const read = p => readFileSync(new URL(p, R), 'utf8');
let ok = 0; const bad = [];
const check = (c, m) => { if (c) ok++; else bad.push(m); };

// 1. Mises à jour : adresse fixe dans le code, jamais reçue d'ailleurs (ni de version.json, ni de la page).
const java = read('android/app/src/main/java/io/github/lornnoross/pflow/PFlowNativePlugin.java');
check(/UPDATE_PAGE = "https:\/\/lorn-noross\.github\.io\/P-Flow\/telecharger\.html";/.test(java), 'mise à jour : adresse de la page changée');
const maj = java.slice(java.indexOf('public void openUpdatePage'), java.indexOf('Patch 9 : verrou'));
check(/Uri\.parse\(UPDATE_PAGE\)/.test(maj) && !/call\.get/.test(maj), 'mise à jour : l\'adresse vient de la page');
check(!/info\.apk/.test(read('src/main.js')), 'mise à jour : l\'adresse de version.json est utilisée');

// 2. L'appli n'installe et ne télécharge aucune autre appli (Play Protect : « appli dangereuse », 20/12/2026).
check(!/package-archive|PackageInstaller|canRequestPackageInstalls|HttpURLConnection|DownloadManager|DexClassLoader/.test(java), 'module natif : téléchargement ou installation d\'une appli');

// 3. Verrou : la veille du téléphone compte dans le temps d'absence.
check(/SystemClock\.elapsedRealtime\(\) - pausedAt >= LOCK_HIDE_MS/.test(java) && /void handleOnStart\(\) \{\s*hideIfAway\(\);/.test(java), 'verrou : veille profonde non comptée');

// 4. Manifeste et configuration : rien d'ouvert en plus.
const man = read('android/app/src/main/AndroidManifest.xml').replace(/<!--[\s\S]*?-->/g, '');
check(/android:allowBackup="false"/.test(man), 'manifeste : sauvegarde Android permise');
check(!/debuggable|usesCleartextTraffic|networkSecurityConfig/.test(man), 'manifeste : débogage ou trafic en clair');
check((man.match(/android:exported="true"/g) || []).length === 1, 'manifeste : un seul composant ouvert (MainActivity)');
check(/SCHEDULE_EXACT_ALARM" tools:node="remove"/.test(man), 'manifeste : alarmes exactes pas retirées');
const perms = [...man.replace(/<uses-permission[^>]*tools:node="remove"[^>]*>/g, '').matchAll(/uses-permission android:name="android\.permission\.(\w+)"/g)].map(x => x[1]).sort().join();
check(perms === 'INTERNET,USE_BIOMETRIC', 'manifeste : permissions changées (' + perms + ')');
// Patch 17 : appui long sur l'icône : deux actions, vers notre seul écran, et l'appli ne lit que ces deux mots.
const rac = read('android/app/src/main/res/xml/shortcuts.xml');
check([...rac.matchAll(/android:data="([^"]+)"/g)].map(x => x[1]).join() === 'pofly:depense,pofly:revenu' && !/targetClass="(?!io\.github\.lornnoross\.pflow\.MainActivity")/.test(rac), 'raccourcis : adresse ou écran inattendu');
check(read('src/main.js').includes("/^(?:pofly:|\\?ajout=)(depense|revenu)$/"), 'raccourcis : l\'appli lit autre chose que les deux mots prévus');
check(/isExactNotification: false/.test(read('src/rappels.js')) && /visibility: 0/.test(read('src/rappels.js')), 'rappels : alarme exacte, ou contenu montré sur l\'écran verrouillé');
// Dessins (icône des notifications, raccourcis) : un tracé abîmé ferait planter l'appli au moment de l'afficher, et la construction ne le voit pas.
for (const f of ['ic_stat_pofly', 'ic_raccourci_depense', 'ic_raccourci_revenu']) {
  const T = [...read('android/app/src/main/res/drawable/' + f + '.xml').matchAll(/android:pathData="([^"]*)"/g)].map(x => x[1]);
  check(T.length > 0 && T.every(d => /^M[\d\s.,\-MmLlHhVvCcSsQqTtAaZz]+$/.test(d)), 'dessin abîmé : ' + f);
}
const cap = JSON.parse(read('capacitor.config.json'));
check(!cap.server && !(cap.android && (cap.android.allowMixedContent || cap.android.webContentsDebuggingEnabled)), 'Capacitor : serveur distant, contenu mixte ou débogage');
check(!/setWebContentsDebuggingEnabled|setAllowFileAccess|setAllowUniversalAccess|addJavascriptInterface/.test(java + read('android/app/src/main/java/io/github/lornnoross/pflow/MainActivity.java')), 'WebView : débogage ou accès aux fichiers');

if (bad.length) { for (const b of bad) console.log('✗ ' + b); console.log(`${ok} réussies, ${bad.length} échec(s)`); process.exit(1); }
console.log(`✓ Android (code source) : ${ok} vérifications réussies`);
