package fr.bonnefete;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;

/** Montre les écrans du site, embarqués dans l'application, et leur donne les contacts du téléphone. */
public class Accueil extends Activity {
    private static final String HOTE = "bonnefete.invalid";
    private WebView vue;
    private boolean prete, demande, demandeEcrire, attendAccord;
    /** Lectures et écritures du carnet passent l'une après l'autre. */
    private final ExecutorService fil = Executors.newSingleThreadExecutor();
    private final ExecutorService reseau = Executors.newSingleThreadExecutor();
    private static final String[] CONTACTS = {Manifest.permission.READ_CONTACTS, Manifest.permission.WRITE_CONTACTS};

    @Override protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        vue = new WebView(this);
        vue.getSettings().setJavaScriptEnabled(true);
        vue.getSettings().setDomStorageEnabled(true);
        vue.getSettings().setAllowFileAccess(false);
        vue.getSettings().setAllowContentAccess(false);
        vue.addJavascriptInterface(new Pont(), "Telephone");
        vue.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return HOTE.equals(r.getUrl().getHost()) ? fichier(r.getUrl().getPath())
                    : new WebResourceResponse("text/plain", "utf-8", 403, "Interdit", null, null); // les écrans n'ont pas accès au réseau
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOTE.equals(r.getUrl().getHost())) return false;
                ouvrir(r.getUrl());
                return true;
            }
        });
        setContentView(vue);
        vue.loadUrl("https://" + HOTE + "/index.html");
    }

    private WebResourceResponse fichier(String chemin) {
        try {
            InputStream f = getAssets().open("site" + chemin);
            String ext = chemin.substring(chemin.lastIndexOf('.') + 1);
            String type;
            switch (ext) {
                case "html": type = "text/html"; break;
                case "css": type = "text/css"; break;
                case "js": type = "text/javascript"; break;
                case "svg": type = "image/svg+xml"; break;
                case "woff2": type = "font/woff2"; break;
                default: type = "application/json";
            }
            return new WebResourceResponse(type, "woff2".equals(ext) ? null : "utf-8", f);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Absent", null, null);
        }
    }

    private void ouvrir(Uri u) {
        Intent i;
        if ("sms".equals(u.getScheme())) {
            String s = u.toString();
            int q = s.indexOf('?'), b = s.indexOf("body=");
            i = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + s.substring(4, q < 0 ? s.length() : q)));
            if (b >= 0) i.putExtra("sms_body", Uri.decode(s.substring(b + 5)));
        } else if ("mailto".equals(u.getScheme())) i = new Intent(Intent.ACTION_SENDTO, u);
        else if ("tel".equals(u.getScheme())) i = new Intent(Intent.ACTION_DIAL, u);
        else i = new Intent(Intent.ACTION_VIEW, u);
        try { startActivity(i); }
        catch (ActivityNotFoundException e) { Toast.makeText(this, "Aucune application pour l'ouvrir sur ce téléphone.", Toast.LENGTH_LONG).show(); }
    }

    private boolean permis() { return checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED; }

    private void envoyer() {
        fil.execute(() -> {
            String js;
            try { js = "contactsRecus(" + Carnet.lire(getContentResolver()) + ")"; }
            catch (Exception e) { js = "contactsRefuses()"; }
            String fini = js;
            runOnUiThread(() -> { vue.evaluateJavascript(fini, null); demanderRappels(); });
        });
    }

    private void js(String s) { runOnUiThread(() -> vue.evaluateJavascript(s, null)); }

    private void installer() {
        reseau.execute(() -> {
            try {
                MiseAJour.telecharger(this, p -> js("majEtat(" + p + ")"));
                runOnUiThread(() -> {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(Paquet.ADRESSE, Paquet.TYPE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                        js("majEtat('installe')");
                    } catch (ActivityNotFoundException e) { js("majEtat('erreur')"); }
                });
            } catch (MiseAJour.PasEncore e) { js("majEtat('patience')");
            } catch (Exception e) { js("majEtat('erreur')"); }
        });
    }

    private boolean peutEcrire() { return checkSelfPermission(Manifest.permission.WRITE_CONTACTS) == PackageManager.PERMISSION_GRANTED; }

    private interface Ecriture { void faire() throws Exception; }
    private void ecrire(Ecriture e) {
        fil.execute(() -> { try { e.faire(); } catch (Exception x) { android.util.Log.w("BonneFete", "Étiquettes non enregistrées", x); } });
    }

    /** Une seule fois, après les contacts : Android 13 et plus demande l'accord pour les notifications. */
    private void demanderRappels() {
        android.content.SharedPreferences p = getSharedPreferences("app", MODE_PRIVATE);
        if (Build.VERSION.SDK_INT < 33 || p.getBoolean("rappels", false) || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return;
        p.edit().putBoolean("rappels", true).apply();
        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2);
    }

    private class Pont {
        @JavascriptInterface public String version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (PackageManager.NameNotFoundException e) { return ""; }
        }
        @JavascriptInterface public void chercherMiseAJour(boolean demande) {
            reseau.execute(() -> {
                try { js("majTrouvee(" + MiseAJour.nouvelle(Accueil.this, demande) + "," + demande + ")"); }
                catch (Exception e) { if (demande) js("majEtat('introuvable')"); }
            });
        }
        /** Android veut d'abord que la personne autorise l'application à en installer une : on reprend à son retour. */
        @JavascriptInterface public void mettreAJour() {
            runOnUiThread(() -> {
                if (getPackageManager().canRequestPackageInstalls()) { installer(); return; }
                attendAccord = true;
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            });
        }
        /** Garde les choix dans le carnet. Sans autorisation, ils restent dans l'application et seront proposés à nouveau. */
        @JavascriptInterface public void noter(String liste) {
            runOnUiThread(() -> {
                if (peutEcrire()) ecrire(() -> Etiquettes.noter(getContentResolver(), new JSONArray(liste)));
                else if (!demandeEcrire) { demandeEcrire = true; requestPermissions(CONTACTS, 3); }
            });
        }
        @JavascriptInterface public void oublier() { runOnUiThread(() -> { if (peutEcrire()) ecrire(() -> Etiquettes.oublier(getContentResolver())); }); }
        @JavascriptInterface public void programmer(String jours) { Rappel.programmer(Accueil.this, jours); }
        @JavascriptInterface public boolean rappels() { return getSystemService(NotificationManager.class).areNotificationsEnabled(); }
        @JavascriptInterface public void activerRappels() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())));
        }
        @JavascriptInterface public void lire() {
            runOnUiThread(() -> {
                prete = true;
                if (permis()) envoyer();
                else if (!demande) { demande = true; requestPermissions(CONTACTS, 1); }
                else vue.evaluateJavascript("contactsRefuses()", null);
            });
        }
        /** Après un refus définitif, Android ne repose plus la question : on ouvre les réglages. */
        @JavascriptInterface public void autoriser() {
            runOnUiThread(() -> {
                if (permis()) envoyer();
                else if (shouldShowRequestPermissionRationale(Manifest.permission.READ_CONTACTS)) requestPermissions(CONTACTS, 1);
                else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            });
        }
        @JavascriptInterface public void copier(String texte) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Bonne fête", texte)));
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] noms, int[] reponses) {
        if (code == 2) { vue.evaluateJavascript("programmer()", null); return; }
        if (code == 3 && !peutEcrire()) return;
        if (permis()) envoyer(); else vue.evaluateJavascript("contactsRefuses()", null);
    }

    /** Un contact ajouté dans le téléphone apparaît au retour dans l'application. */
    @Override protected void onRestart() {
        super.onRestart();
        if (prete && permis()) envoyer();
        if (attendAccord) {
            attendAccord = false;
            if (getPackageManager().canRequestPackageInstalls()) installer(); else js("majEtat('refus')");
        } else if (prete) js("Telephone.chercherMiseAJour(false)");
    }

    /** Ouverture par la notification : on revient au calendrier du jour. */
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); if (i.getBooleanExtra("rappel", false)) vue.evaluateJavascript("window.retour && retour()", null); }

    @Override public void onBackPressed() {
        vue.evaluateJavascript("window.retour ? retour() : false", r -> { if (!"true".equals(r)) finish(); });
    }
}
