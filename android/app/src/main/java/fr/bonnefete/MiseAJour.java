package fr.bonnefete;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.function.IntConsumer;
import org.json.JSONObject;

/**
 * Cherche et télécharge une nouvelle version. C'est le seul endroit de l'application qui va sur Internet :
 * deux fichiers lus sur GitHub, aucune donnée envoyée.
 */
final class MiseAJour {
    static String base = "https://raw.githubusercontent.com/MilleBii/bonne-fete/main/";
    private static final long JOUR = 20 * 3600_000L;
    private static final int TAILLE_MAX = 50_000_000;

    private static SharedPreferences memoire(Context c) { return c.getSharedPreferences("maj", Context.MODE_PRIVATE); }

    static int code(Context c) throws PackageManager.NameNotFoundException { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode; }

    /** La nouvelle version, ou null si l'on est à jour. Sans demande de la personne, GitHub n'est lu qu'une fois par jour. */
    static JSONObject nouvelle(Context c, boolean demande) throws Exception {
        SharedPreferences m = memoire(c);
        long age = System.currentTimeMillis() - m.getLong("le", 0);
        if (demande || age < 0 || age > JOUR) {
            try {
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                lire("version.json", o, 10_000, null);
                JSONObject v = new JSONObject(o.toString("UTF-8"));
                JSONObject propre = new JSONObject().put("code", v.getInt("code")).put("nom", v.getString("nom")).put("notes", v.optString("notes")).put("sha256", v.getString("sha256"));
                m.edit().putLong("le", System.currentTimeMillis()).putString("info", propre.toString()).apply();
            } catch (Exception e) { if (demande) throw e; }
        }
        JSONObject v = new JSONObject(m.getString("info", "{}"));
        return v.optInt("code") > code(c) ? v : null;
    }

    /** Après un envoi, GitHub sert l'ancien fichier pendant quelques minutes à côté du nouveau numéro. */
    static final class PasEncore extends IOException { PasEncore() { super("empreinte différente"); } }

    static File fichier(Context c) { return new File(c.getCacheDir(), "bonne-fete.apk"); }

    /** Télécharge l'application et vérifie son empreinte. Android vérifie ensuite qu'elle porte la même signature que celle installée. */
    static void telecharger(Context c, IntConsumer avancement) throws Exception {
        JSONObject v = nouvelle(c, true); // l'empreinte doit être celle du moment
        if (v == null) throw new IOException("déjà à jour");
        File f = fichier(c);
        MessageDigest d = MessageDigest.getInstance("SHA-256");
        try (OutputStream o = new java.security.DigestOutputStream(new FileOutputStream(f), d)) { lire("bonne-fete.apk", o, TAILLE_MAX, avancement); }
        StringBuilder s = new StringBuilder();
        for (byte b : d.digest()) s.append(String.format("%02x", b));
        if (!s.toString().equals(v.getString("sha256"))) { f.delete(); throw new PasEncore(); }
    }

    private static void lire(String nom, OutputStream o, int max, IntConsumer avancement) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(base + nom).openConnection();
        h.setConnectTimeout(10_000); h.setReadTimeout(20_000); h.setUseCaches(false);
        h.setRequestProperty("User-Agent", "BonneFete"); // sans le modèle du téléphone
        try {
            if (h.getResponseCode() != 200) throw new IOException("réponse " + h.getResponseCode());
            int total = h.getContentLength(), lu = 0, dit = -1;
            byte[] t = new byte[16384];
            try (InputStream i = h.getInputStream()) {
                for (int n; (n = i.read(t)) > 0; ) {
                    if ((lu += n) > max) throw new IOException("trop gros");
                    o.write(t, 0, n);
                    int p = total > 0 ? (int) (100L * lu / total) : 0;
                    if (avancement != null && p / 5 != dit) { dit = p / 5; avancement.accept(p); }
                }
            }
        } finally { h.disconnect(); }
    }

    private MiseAJour() {}
}
