// Patch 10 : l'APK construite, ouverte comme le ferait un pirate (sans outil Android, lecture directe du fichier).
// node tests/securite/apk.mjs <fichier.apk>   (lancé par le workflow juste après la construction, avant toute publication)
// Vérifie : pas de débogage, pas de trafic en clair, un seul écran ouvert aux autres applis, permissions connues,
// aucun secret ni fichier de développement dedans, et la même clé de signature (sinon la mise à jour ne s'installe pas).
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const SIGNATURE = 'DB:72:3C:43:90:1D:9E:BD:17:85:D1:9A:64:A4:68:C9:03:64:F9:54:CF:11:79:7B:53:31:9F:19:71:F5:B9:A2';
// Patch 17 : notifications (demandée à la personne), redémarrage du téléphone et réveil court, pour les rappels. Jamais les alarmes exactes.
const PERMISSIONS = ['INTERNET', 'USE_BIOMETRIC', 'POST_NOTIFICATIONS', 'RECEIVE_BOOT_COMPLETED', 'WAKE_LOCK', 'ACCESS_NETWORK_STATE', 'USE_FINGERPRINT',
  'com.google.android.providers.gsf.permission.READ_GSERVICES']; // ces trois-là viennent des modules Google
const b = readFileSync(process.argv[2]);
let ok = 0; const bad = [];
const check = (c, m) => { if (c) ok++; else bad.push(m); };

/* ----- archive zip ----- */
let e = b.length - 22; while (e > 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
const cd = b.readUInt32LE(e + 16), files = new Map();
for (let i = 0, p = cd; i < b.readUInt16LE(e + 10); i++) {
  const nl = b.readUInt16LE(p + 28), name = b.toString('utf8', p + 46, p + 46 + nl), off = b.readUInt32LE(p + 42);
  const method = b.readUInt16LE(p + 10), start = off + 30 + b.readUInt16LE(off + 26) + b.readUInt16LE(off + 28), raw = b.subarray(start, start + b.readUInt32LE(p + 20));
  files.set(name, () => (method ? inflateRawSync(raw) : raw));
  p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
}

/* ----- manifeste binaire (AXML) ----- */
function axml(x) {
  const sp = 8, n = x.readUInt32LE(sp + 8), utf8 = !!(x.readUInt32LE(sp + 16) & 256), base = sp + x.readUInt32LE(sp + 20);
  const str = i => {
    if (i < 0 || i >= n) return '';
    let o = base + x.readUInt32LE(sp + 28 + i * 4);
    if (utf8) { o += x[o] & 128 ? 2 : 1; let l = x[o++]; if (l & 128) l = ((l & 127) << 8) | x[o++]; return x.toString('utf8', o, o + l); }
    const l = x.readUInt16LE(o); return x.toString('utf16le', o + 2, o + 2 + l * 2);
  };
  const out = [];
  for (let p = sp + x.readUInt32LE(sp + 4); p < x.length; p += x.readUInt32LE(p + 4)) {
    if (x.readUInt16LE(p) !== 0x0102) continue;
    const a = {}, as = p + 16 + x.readUInt16LE(p + 24);
    for (let i = 0; i < x.readUInt16LE(p + 28); i++) {
      const q = as + i * 20, t = x[q + 15], d = x.readInt32LE(q + 16);
      a[str(x.readInt32LE(q + 4))] = t === 3 ? str(d) : t === 18 ? d !== 0 : d;
    }
    out.push({ tag: str(x.readInt32LE(p + 20)), a });
  }
  return out;
}
const man = axml(files.get('AndroidManifest.xml')()), tag = t => man.filter(o => o.tag === t);
const app = tag('application')[0].a, root = tag('manifest')[0].a;
check(root.package === 'io.github.lornnoross.pflow', 'paquet : ' + root.package);
check(app.debuggable !== true, 'débogage permis (debuggable)');
check(app.allowBackup === false, 'sauvegarde Android permise (allowBackup)');
check(app.usesCleartextTraffic !== true, 'trafic en clair permis');
check(app.testOnly !== true, 'APK de développement (testOnly)');
const sdk = tag('uses-sdk')[0].a;
check(sdk.targetSdkVersion >= 35, 'targetSdk trop ancien : ' + sdk.targetSdkVersion);
// Composants ouverts : l'écran principal, et ceux des bibliothèques protégés par une permission du système.
const open = ['activity', 'activity-alias', 'service', 'receiver', 'provider'].flatMap(tag).filter(o => o.a.exported === true && !o.a.permission).map(o => o.a.name);
// Retour de connexion Google / reCAPTCHA de Firebase Auth : ouverts par conception (n'acceptent que les adresses de Firebase).
const CONNUS = ['io.github.lornnoross.pflow.MainActivity', 'com.google.firebase.auth.internal.GenericIdpActivity', 'com.google.firebase.auth.internal.RecaptchaActivity'];
for (const n of open) check(CONNUS.includes(n), 'composant ouvert inattendu : ' + n);
check(open.includes(CONNUS[0]), 'écran principal introuvable');
for (const p of tag('uses-permission').map(o => o.a.name)) check(PERMISSIONS.includes(p.replace('android.permission.', '')) || p.startsWith('io.github.lornnoross.pflow.'), 'permission inattendue : ' + p);

/* ----- contenu : secrets et fichiers de développement ----- */
const SECRET = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /"private_key"\s*:/, /gh[pousr]_[A-Za-z0-9]{36}/, /github_pat_[A-Za-z0-9_]{40}/, /ya29\.[\w-]{30}/, /GOCSPX-[\w-]{20}/, /AKIA[0-9A-Z]{16}/, /ANDROID_KEYSTORE_PASSWORD/];
for (const [n, get] of files) {
  check(!/\.(map|p12|jks|keystore|pem|key|env)$|(^|\/)(\.git|node_modules|tests|fixtures)\//i.test(n), 'fichier à ne pas livrer : ' + n);
  if (/\.(png|woff2|webp|dex|arsc)$/.test(n) && !/\.dex$/.test(n)) continue;
  const t = get().toString('latin1');
  for (const r of SECRET) check(!r.test(t), 'secret dans ' + n + ' : ' + r);
}
const js = [...files].filter(([n]) => /^assets\/public\/assets\/.*\.js$/.test(n)).map(([, g]) => g().toString('utf8')).join('\n');
check(js.length > 1e5 && !/__PFLOW_DB__/.test(js), 'faux Firebase des tests dans l\'APK (ou page absente)');
const cap = JSON.parse(files.get('assets/capacitor.config.json')().toString());
check(!cap.server && !(cap.android && (cap.android.webContentsDebuggingEnabled || cap.android.allowMixedContent)), 'Capacitor : serveur distant ou débogage');

/* ----- signature (bloc v2 / v3) ----- */
let cert = '';
if (b.toString('latin1', cd - 16, cd) === 'APK Sig Block 42') {
  const size = Number(b.readBigUInt64LE(cd - 24));
  for (let p = cd - size; p < cd - 24;) {
    const l = Number(b.readBigUInt64LE(p)), id = b.readUInt32LE(p + 8);
    if (id === 0x7109871a || id === 0xf05368c0) {
      let q = p + 12 + 4 + 4 + 4; // signataires, signataire, données signées
      q += 4 + b.readUInt32LE(q); // empreintes
      const c = q + 4, cl = b.readUInt32LE(c);
      cert = createHash('sha256').update(b.subarray(c + 4, c + 4 + cl)).digest('hex').toUpperCase().match(/../g).join(':');
      break;
    }
    p += 8 + l;
  }
}
check(cert === SIGNATURE, 'signature différente : la mise à jour ne s\'installerait pas (' + (cert || 'aucune') + ')');

if (bad.length) { for (const m of bad) console.log('✗ ' + m); console.log(`${ok} réussies, ${bad.length} échec(s)`); process.exit(1); }
console.log(`✓ APK : ${ok} vérifications réussies (version ${root.versionName}, code ${root.versionCode}, Android ${sdk.minSdkVersion}+, cible ${sdk.targetSdkVersion}, ${(b.length / 1e6).toFixed(1)} Mo)`);
