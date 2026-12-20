package io.github.lornnoross.pflow;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.webkit.WebView;
import android.view.WindowManager;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.Window;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.regex.Pattern;

/**
 * Fonctions natives de P-Flow (Android) :
 * - autorisation Google Drive limitée aux fichiers créés par P-Flow (drive.file) ;
 * - « Enregistrer sous » pour l'export des données ;
 * - téléchargement et installation des mises à jour, uniquement depuis les versions publiées de P-Flow ;
 * - couleur des barres du système (heure, batterie, navigation) assortie au thème choisi dans l'appli ;
 * - patch 9 : verrou (empreinte, visage ou code du téléphone) et contenu caché dans les applis récentes.
 */
@CapacitorPlugin(name = "PFlowNative")
public class PFlowNativePlugin extends Plugin {

    private static final String DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
    // Adresse complète imposée (patch 10) : un « .. » ou un caractère codé ne peut pas mener à un autre dépôt.
    private static final Pattern RELEASE_APK = Pattern.compile(
        "https://github\\.com/lorn-noross/p-flow/releases/download/[0-9a-z][0-9a-z.-]*/[0-9a-z][0-9a-z.-]*\\.apk",
        Pattern.CASE_INSENSITIVE
    );
    private static final String APK_DIR = "maj";
    private static final String APK_NAME = "P-Flow.apk";

    private ActivityResultLauncher<IntentSenderRequest> authLauncher;
    private PluginCall pendingAuth;
    private String pendingSaveData;

    @Override
    public void load() {
        // Doit être enregistré pendant la création de l'activité (c'est le cas de load()).
        authLauncher = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), result -> {
            PluginCall call = pendingAuth;
            pendingAuth = null;
            if (call == null) return;
            if (result.getResultCode() != Activity.RESULT_OK) {
                call.reject("Autorisation Google Drive annulée.", "CANCELED");
                return;
            }
            try {
                AuthorizationResult ar = Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(result.getData());
                resolveToken(call, ar);
            } catch (ApiException e) {
                call.reject("Autorisation Google Drive refusée.", "AUTH_ERROR", e);
            }
        });
    }

    /* ---------- Google Drive ---------- */

    @PluginMethod
    public void authorizeDrive(PluginCall call) {
        final boolean interactive = call.getBoolean("interactive", false);
        AuthorizationRequest request = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(DRIVE_SCOPE)))
            .build();
        Identity.getAuthorizationClient(getActivity())
            .authorize(request)
            .addOnSuccessListener(ar -> {
                if (!ar.hasResolution()) {
                    // Accès déjà accordé : jeton sans rien afficher.
                    resolveToken(call, ar);
                    return;
                }
                if (!interactive || ar.getPendingIntent() == null) {
                    call.reject("Il faut autoriser l'accès à Google Drive.", "NEEDS_CONSENT");
                    return;
                }
                if (pendingAuth != null) pendingAuth.reject("Autorisation remplacée.", "CANCELED");
                pendingAuth = call;
                authLauncher.launch(new IntentSenderRequest.Builder(ar.getPendingIntent().getIntentSender()).build());
            })
            .addOnFailureListener(e -> call.reject("Google Drive est indisponible pour le moment.", "AUTH_ERROR", e));
    }

    private void resolveToken(PluginCall call, AuthorizationResult ar) {
        String token = ar.getAccessToken();
        if (token == null) {
            call.reject("L'accès à Google Drive n'a pas été accordé.", "NO_TOKEN");
            return;
        }
        JSObject r = new JSObject();
        r.put("accessToken", token);
        call.resolve(r);
    }

    /* ---------- Barres du système ---------- */

    // Thème choisi dans l'appli (Automatique, Clair, Sombre, Noir absolu) : couleur du haut (barre d'état avant
    // Android 15), couleur du bas (fond de la fenêtre, visible derrière la barre de navigation) et couleur des icônes
    // du système, pour qu'elles restent lisibles. Sur Android 15+, la page passe sous la barre d'état.
    @PluginMethod
    public void setSystemBars(PluginCall call) {
        final boolean light = call.getBoolean("light", true);
        final int color = parseColorOr(call.getString("color"), light ? "#E2E9F8" : "#111A2B");
        final int bottom = parseColorOr(call.getString("bottom"), null, color);
        getActivity().runOnUiThread(() -> {
            Window w = getActivity().getWindow();
            w.setBackgroundDrawable(new ColorDrawable(bottom));
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                // Avant Android 15 (sans affichage bord à bord imposé), les barres ont leur propre couleur.
                w.setStatusBarColor(color);
                w.setNavigationBarColor(bottom);
            }
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
            c.setAppearanceLightStatusBars(light);
            c.setAppearanceLightNavigationBars(light);
        });
        // Android 15+ : hauteur de la barre d'état sous laquelle passe la page (voir MainActivity.immersiveTop).
        JSObject r = new JSObject();
        if (MainActivity.topInsetCss >= 0) r.put("top", MainActivity.topInsetCss);
        call.resolve(r);
    }

    private static int parseColorOr(String value, String fallback) {
        return parseColorOr(value, fallback, Color.BLACK);
    }

    private static int parseColorOr(String value, String fallback, int last) {
        if (value != null) {
            try {
                return Color.parseColor(value);
            } catch (IllegalArgumentException e) {
                /* couleur illisible : valeur par défaut */
            }
        }
        return fallback != null ? Color.parseColor(fallback) : last;
    }

    /* ---------- Enregistrer sous (export des données) ---------- */

    @PluginMethod
    public void saveFile(PluginCall call) {
        String name = call.getString("name", "p-flow.json");
        String data = call.getString("data");
        if (data == null) {
            call.reject("Rien à enregistrer.", "NO_DATA");
            return;
        }
        pendingSaveData = data;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mime", "application/json"));
        intent.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, intent, "saveFileResult");
    }

    @ActivityCallback
    private void saveFileResult(PluginCall call, ActivityResult result) {
        String data = pendingSaveData;
        pendingSaveData = null;
        if (call == null) return;
        Intent res = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || res == null || res.getData() == null || data == null) {
            call.reject("Enregistrement annulé.", "CANCELED");
            return;
        }
        try (OutputStream os = getContext().getContentResolver().openOutputStream(res.getData(), "wt")) {
            if (os == null) throw new IllegalStateException("Fichier inaccessible");
            os.write(data.getBytes(StandardCharsets.UTF_8));
            JSObject r = new JSObject();
            r.put("saved", true);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Le fichier n'a pas pu être enregistré.", "WRITE_ERROR", e);
        }
    }

    /* ---------- Mises à jour ---------- */

    @PluginMethod
    public void downloadApk(PluginCall call) {
        final String url = call.getString("url");
        if (url == null || !RELEASE_APK.matcher(url).matches()) {
            call.reject("Adresse de mise à jour refusée.", "BAD_URL");
            return;
        }
        new Thread(() -> {
            HttpURLConnection c = null;
            File dir = new File(getContext().getCacheDir(), APK_DIR);
            File part = new File(dir, APK_NAME + ".part");
            File out = new File(dir, APK_NAME);
            try {
                if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("Dossier inaccessible");
                // Les redirections de GitHub restent en https : suivies automatiquement.
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setInstanceFollowRedirects(true);
                c.setConnectTimeout(20000);
                c.setReadTimeout(30000);
                int code = c.getResponseCode();
                if (code != HttpURLConnection.HTTP_OK) throw new IllegalStateException("HTTP " + code);
                long total = c.getContentLengthLong();
                long done = 0;
                int lastPct = -1;
                try (InputStream in = new BufferedInputStream(c.getInputStream()); OutputStream os = new FileOutputStream(part)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        os.write(buf, 0, n);
                        done += n;
                        if (total > 0) {
                            int pct = (int) (done * 100 / total);
                            if (pct != lastPct) {
                                lastPct = pct;
                                JSObject p = new JSObject();
                                p.put("percent", pct);
                                notifyListeners("downloadProgress", p);
                            }
                        }
                    }
                }
                if (total > 0 && done != total) throw new IllegalStateException("Téléchargement incomplet");
                if (out.exists() && !out.delete()) throw new IllegalStateException("Ancien fichier bloqué");
                if (!part.renameTo(out)) throw new IllegalStateException("Fichier inaccessible");
                JSObject r = new JSObject();
                r.put("size", done);
                call.resolve(r);
            } catch (Exception e) {
                part.delete();
                call.reject("La mise à jour n'a pas pu être téléchargée.", "DOWNLOAD_ERROR", e);
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

    @PluginMethod
    public void installApk(PluginCall call) {
        File f = new File(new File(getContext().getCacheDir(), APK_DIR), APK_NAME);
        if (!f.exists()) {
            call.reject("La mise à jour n'est pas encore téléchargée.", "NO_FILE");
            return;
        }
        PackageManager pm = getContext().getPackageManager();
        PackageInfo info = pm.getPackageArchiveInfo(f.getAbsolutePath(), 0);
        if (info == null || !getContext().getPackageName().equals(info.packageName)) {
            f.delete();
            call.reject("Le fichier téléchargé n'est pas une version de P-Flow.", "BAD_APK");
            return;
        }
        // Patch 10 : jamais de retour à une version plus ancienne (Android le refuse aussi, mais après coup).
        try {
            PackageInfo mine = pm.getPackageInfo(getContext().getPackageName(), 0);
            if (PackageInfoCompat.getLongVersionCode(info) < PackageInfoCompat.getLongVersionCode(mine)) {
                f.delete();
                call.reject("Cette version est plus ancienne que la tienne.", "OLD_APK");
                return;
            }
        } catch (PackageManager.NameNotFoundException e) {
            /* impossible : c'est l'appli elle-même ; Android vérifie de toute façon */
        }
        JSObject r = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !pm.canRequestPackageInstalls()) {
            // Première fois : Android demande d'autoriser P-Flow à installer des applis.
            Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
            s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(s);
            r.put("needsPermission", true);
            call.resolve(r);
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        r.put("needsPermission", false);
        call.resolve(r);
    }

    /* ---------- Patch 9 : verrou de l'appli ---------- */

    // Contenu caché dans les applis récentes quand le verrou est activé (réglage de l'appareil, pf-verrou).
    private volatile boolean hideRecents = false;
    private CancellationSignal lockCancel;

    // Déverrouille avec ce que le téléphone propose : empreinte, visage ou code / schéma de l'écran de verrouillage.
    // Résout { ok: true } si c'est bon, { ok: false, reason: "none" } sans verrouillage d'écran, sinon { ok: false, reason: "cancel" }.
    @PluginMethod
    public void authenticate(PluginCall call) {
        final Activity a = getActivity();
        KeyguardManager km = (KeyguardManager) a.getSystemService(Context.KEYGUARD_SERVICE);
        if (km == null || !km.isDeviceSecure()) { lockDone(call, false, "none"); return; }
        final String title = call.getString("title", "P-Flow");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            a.runOnUiThread(() -> {
                try {
                    BiometricPrompt p = new BiometricPrompt.Builder(a)
                        .setTitle(title)
                        .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL)
                        .build();
                    if (lockCancel != null) lockCancel.cancel();
                    lockCancel = new CancellationSignal();
                    p.authenticate(lockCancel, a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) { lockDone(call, true, null); }

                        @Override
                        public void onAuthenticationError(int code, CharSequence msg) { lockDone(call, false, "cancel"); }
                    });
                } catch (RuntimeException e) {
                    lockDone(call, false, "cancel");
                }
            });
        } else {
            // Android 8 à 10 : écran de confirmation du système (code, schéma, parfois l'empreinte).
            Intent i = km.createConfirmDeviceCredentialIntent(title, null);
            if (i == null) { lockDone(call, false, "none"); return; }
            startActivityForResult(call, i, "authenticateResult");
        }
    }

    @ActivityCallback
    private void authenticateResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        lockDone(call, result.getResultCode() == Activity.RESULT_OK, "cancel");
    }

    private static void lockDone(PluginCall call, boolean ok, String reason) {
        JSObject r = new JSObject();
        r.put("ok", ok);
        if (!ok && reason != null) r.put("reason", reason);
        call.resolve(r);
    }

    // Cacher (ou non) le contenu de l'appli dans les applis récentes. N'empêche pas les captures d'écran dans l'appli.
    @PluginMethod
    public void setPrivacy(PluginCall call) {
        hideRecents = call.getBoolean("hide", false);
        getActivity().runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) getActivity().setRecentsScreenshotEnabled(!hideRecents);
        });
        call.resolve();
    }

    // Au bout de LOCK_HIDE_MS en arrière-plan, la page est cachée en natif (rien à recalculer côté page) : au retour,
    // on voit seulement le fond de la fenêtre, puis l'écran du verrou, jamais les montants. Retour plus rapide :
    // rien ne bouge (pas d'écran du verrou qui clignote). La page redemande le déverrouillage après 60 s (main.js).
    private static final long LOCK_HIDE_MS = 59000;
    private final Handler lockHandler = new Handler(Looper.getMainLooper());
    private boolean pageHidden = false;
    // Patch 10 : moment du départ, veille comprise (elapsedRealtime). Le minuteur ci-dessous s'arrête pendant la veille
    // profonde du téléphone : sans cette heure, la page pouvait se voir un instant au retour.
    private long pausedAt = 0;
    private final Runnable hidePage = () -> {
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null && hideRecents) { wv.setVisibility(View.INVISIBLE); pageHidden = true; }
    };

    // Avant Android 13 : écran protégé seulement pendant que l'appli est en arrière-plan (aperçu des applis récentes).
    @Override
    protected void handleOnPause() {
        if (!hideRecents) return;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
        pausedAt = SystemClock.elapsedRealtime();
        lockHandler.removeCallbacks(hidePage);
        lockHandler.postDelayed(hidePage, LOCK_HIDE_MS);
    }

    // Au retour, avant la première image : parti depuis assez longtemps mais page pas encore cachée (veille) → cachée.
    private void hideIfAway() {
        if (pausedAt > 0 && !pageHidden && SystemClock.elapsedRealtime() - pausedAt >= LOCK_HIDE_MS) hidePage.run();
    }

    @Override
    protected void handleOnStart() {
        hideIfAway();
    }

    @Override
    protected void handleOnResume() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
        lockHandler.removeCallbacks(hidePage);
        hideIfAway();
        pausedAt = 0;
        if (!pageHidden) return;
        pageHidden = false;
        final WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv == null) return;
        // L'écran du verrou d'abord, puis la page réapparaît (une image plus tard, le temps de l'afficher).
        wv.evaluateJavascript("document.documentElement.classList.add('locked');window.dispatchEvent(new Event('pf-locked'))", v -> wv.postDelayed(() -> wv.setVisibility(View.VISIBLE), 50));
    }
}
