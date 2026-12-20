package io.github.lornnoross.pflow;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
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
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.view.Window;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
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
import java.io.File;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/**
 * Fonctions natives de P-Flow (Android) :
 * - autorisation Google Drive limitée aux fichiers créés par P-Flow (drive.file) ;
 * - « Enregistrer sous » pour l'export des données ;
 * - page de téléchargement des mises à jour ouverte dans le navigateur (patch 10 : plus d'installation par l'appli) ;
 * - couleur des barres du système (heure, batterie, navigation) assortie au thème choisi dans l'appli ;
 * - patch 9 : verrou (empreinte, visage ou code du téléphone) et contenu caché dans les applis récentes.
 */
@CapacitorPlugin(name = "PFlowNative")
public class PFlowNativePlugin extends Plugin {

    private static final String DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
    private static final String UPDATE_PAGE = "https://lorn-noross.github.io/P-Flow/telecharger.html";
    private static final String OLD_APK_DIR = "maj"; // cache des mises à jour jusqu'à la 0.1.9, vidé au démarrage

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
        // Dernière mise à jour téléchargée par une ancienne version (cache seulement, aucune donnée) : ~5 Mo rendus.
        final File old = new File(getContext().getCacheDir(), OLD_APK_DIR);
        new Thread(() -> {
            File[] files = old.listFiles();
            if (files == null) return;
            for (File f : files) f.delete();
            old.delete();
        }).start();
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

    // Patch 10 : ouvre la page de téléchargement dans le navigateur. L'appli ne télécharge et n'installe plus rien elle-même
    // (permission REQUEST_INSTALL_PACKAGES retirée). Adresse fixe : rien de ce qui vient d'Internet ne peut la changer.
    @PluginMethod
    public void openUpdatePage(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(UPDATE_PAGE)));
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("Aucun navigateur trouvé.", "NO_BROWSER", e);
        }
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
