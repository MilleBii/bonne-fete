package fr.bonnefete;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.service.notification.StatusBarNotification;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Le matin d'une fête, montre une notification ; la pastille sur l'icône en découle.
 * Les jours sont calculés par les écrans (app.js) et gardés ici, pour marcher application fermée.
 */
public class Rappel extends BroadcastReceiver {
    static final int HEURE = 9;
    private static final int ID = 1;
    private static final String SON = "rappels", MUET = "rappels-muets";

    static SharedPreferences memoire(Context c) { return c.getSharedPreferences("rappels", Context.MODE_PRIVATE); }

    /** Nouvelle liste venue des écrans : on met à jour la notification déjà affichée, ou on la pose sans bruit. */
    static void programmer(Context c, String jours) {
        memoire(c).edit().putString("jours", jours).apply();
        reveil(c);
        String jour = LocalDate.now().toString();
        if (affichee(c) || (LocalDateTime.now().getHour() >= HEURE && !jour.equals(memoire(c).getString("vu", "")))) montrer(c, MUET);
    }

    @Override public void onReceive(Context c, Intent i) {
        reveil(c);
        // Réveil du matin, ou téléphone rallumé après 9 heures.
        if (LocalDateTime.now().getHour() >= HEURE && !LocalDate.now().toString().equals(memoire(c).getString("vu", ""))) montrer(c, SON);
    }

    static void reveil(Context c) {
        ZonedDateTime t = LocalDate.now().atTime(HEURE, 0).atZone(ZoneId.systemDefault());
        if (!t.isAfter(ZonedDateTime.now())) t = t.plusDays(1);
        PendingIntent p = PendingIntent.getBroadcast(c, 0, new Intent(c, Rappel.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t.toInstant().toEpochMilli(), p);
    }

    private static boolean affichee(Context c) {
        for (StatusBarNotification n : c.getSystemService(NotificationManager.class).getActiveNotifications()) if (n.getId() == ID) return true;
        return false;
    }

    private static void montrer(Context c, String canal) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        if (!m.areNotificationsEnabled()) return;
        JSONObject j;
        try { j = new JSONObject(memoire(c).getString("jours", "{}")).optJSONObject(LocalDate.now().toString()); }
        catch (JSONException e) { j = null; }
        if (j == null) { m.cancel(ID); return; } // tout est souhaité, ou personne aujourd'hui
        for (String id : new String[]{SON, MUET}) {
            NotificationChannel k = new NotificationChannel(id, id.equals(SON) ? "Fêtes et anniversaires" : "Fêtes du jour, sans bruit",
                id.equals(SON) ? NotificationManager.IMPORTANCE_DEFAULT : NotificationManager.IMPORTANCE_LOW);
            k.setShowBadge(true);
            m.createNotificationChannel(k);
        }
        Intent ouvrir = new Intent(c, Accueil.class).putExtra("rappel", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        long minuit = Duration.between(LocalDateTime.now(), LocalDate.now().plusDays(1).atStartOfDay()).toMillis();
        m.notify(ID, new Notification.Builder(c, canal)
            .setSmallIcon(R.drawable.notif).setColor(c.getColor(R.color.bleu))
            .setContentTitle(j.optString("titre")).setContentText(j.optString("texte")).setStyle(new Notification.BigTextStyle().bigText(j.optString("texte")))
            .setNumber(j.optInt("n", 1)).setBadgeIconType(Notification.BADGE_ICON_SMALL)
            .setContentIntent(PendingIntent.getActivity(c, 0, ouvrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .setVisibility(Notification.VISIBILITY_PRIVATE).setOnlyAlertOnce(true).setTimeoutAfter(minuit).build());
        memoire(c).edit().putString("vu", LocalDate.now().toString()).apply();
    }
}
