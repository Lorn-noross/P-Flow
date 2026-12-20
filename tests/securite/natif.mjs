// Patch 10 : partie Android, sans rien construire. On joue le pirate qui détourne une mise à jour (fausse adresse),
// et on vérifie que le code source garde ses protections (manifeste, configuration, verrou).
import { readFileSync } from 'node:fs';
const R = new URL('../../', import.meta.url);
const read = p => readFileSync(new URL(p, R), 'utf8');
let ok = 0; const bad = [];
const check = (c, m) => { if (c) ok++; else bad.push(m); };

// 1. Adresse de mise à jour : la règle du module natif, lue dans le code Java, face à des adresses piégées.
const java = read('android/app/src/main/java/io/github/lornnoross/pflow/PFlowNativePlugin.java');
const m = java.match(/RELEASE_APK = Pattern\.compile\(\s*"((?:[^"\\]|\\.)*)",\s*Pattern\.CASE_INSENSITIVE/);
check(m && /RELEASE_APK\.matcher\(url\)\.matches\(\)/.test(java), 'adresse de mise à jour : règle introuvable ou plus utilisée');
const re = m ? new RegExp('^(?:' + JSON.parse('"' + m[1] + '"') + ')$', 'i') : /$^/;
const D = 'https://github.com/Lorn-noross/P-Flow/releases/download/';
for (const u of [D + 'v0.1.9-beta/P-Flow-0.1.9-beta.apk', D + 'v0.2.0-beta/P-Flow-0.2.0-beta.apk', D + 'apk-test/P-Flow-test.apk']) check(re.test(u), 'vraie mise à jour refusée : ' + u);
for (const u of [
  D.replace('https', 'http') + 'v1/P-Flow.apk', 'https://github.com/pirate/P-Flow/releases/download/v1/P-Flow.apk',
  'https://github.com.pirate.fr/Lorn-noross/P-Flow/releases/download/v1/P-Flow.apk', 'https://githubXcom/Lorn-noross/P-Flow/releases/download/v1/P-Flow.apk',
  'https://pirate.fr/?' + D + 'v1/P-Flow.apk', 'https://github.com@pirate.fr/Lorn-noross/P-Flow/releases/download/v1/P-Flow.apk',
  D + '../../../../pirate/x/releases/download/v1/P-Flow.apk', D + '../P-Flow.apk', D + '%2e%2e/P-Flow.apk', D + 'v1/..%2f..%2fP-Flow.apk',
  D + 'v1/P-Flow.apk?x=.apk', D + 'v1/P-Flow.apk#.apk', D + 'v1/P-Flow.zip', D + 'v1/P-Flow.apk\nhttps://pirate.fr', ' ' + D + 'v1/P-Flow.apk', 'file:///sdcard/P-Flow.apk', 'content://pirate/P-Flow.apk', '',
]) check(!re.test(u), 'adresse piégée acceptée : ' + JSON.stringify(u));

// 2. Installation : le paquet et le numéro sont vérifiés avant de la proposer.
const inst = java.slice(java.indexOf('public void installApk'), java.indexOf('Patch 9 : verrou'));
check(/getPackageName\(\)\.equals\(info\.packageName\)/.test(inst), 'installation : paquet non vérifié');
check(/getLongVersionCode\(info\) < PackageInfoCompat\.getLongVersionCode\(mine\)/.test(inst), 'installation : retour à une ancienne version possible');

// 3. Verrou : la veille du téléphone compte dans le temps d'absence.
check(/SystemClock\.elapsedRealtime\(\) - pausedAt >= LOCK_HIDE_MS/.test(java) && /void handleOnStart\(\) \{\s*hideIfAway\(\);/.test(java), 'verrou : veille profonde non comptée');

// 4. Manifeste et configuration : rien d'ouvert en plus.
const man = read('android/app/src/main/AndroidManifest.xml').replace(/<!--[\s\S]*?-->/g, '');
check(/android:allowBackup="false"/.test(man), 'manifeste : sauvegarde Android permise');
check(!/debuggable|usesCleartextTraffic|networkSecurityConfig/.test(man), 'manifeste : débogage ou trafic en clair');
check((man.match(/android:exported="true"/g) || []).length === 1, 'manifeste : un seul composant ouvert (MainActivity)');
const perms = [...man.matchAll(/uses-permission android:name="android\.permission\.(\w+)"/g)].map(x => x[1]).sort().join();
check(perms === 'INTERNET,REQUEST_INSTALL_PACKAGES,USE_BIOMETRIC', 'manifeste : permissions changées (' + perms + ')');
const cap = JSON.parse(read('capacitor.config.json'));
check(!cap.server && !(cap.android && (cap.android.allowMixedContent || cap.android.webContentsDebuggingEnabled)), 'Capacitor : serveur distant, contenu mixte ou débogage');
check(!/setWebContentsDebuggingEnabled|setAllowFileAccess|setAllowUniversalAccess|addJavascriptInterface/.test(java + read('android/app/src/main/java/io/github/lornnoross/pflow/MainActivity.java')), 'WebView : débogage ou accès aux fichiers');

if (bad.length) { for (const b of bad) console.log('✗ ' + b); console.log(`${ok} réussies, ${bad.length} échec(s)`); process.exit(1); }
console.log(`✓ Android (code source) : ${ok} vérifications réussies`);
