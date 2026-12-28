package fr.bonnefete;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.AlarmManager;
import android.app.Application;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Intent;
import java.time.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class) @Config(sdk = 34)
public class RappelTest {
    Application c; NotificationManager m; String jour = LocalDate.now().toString();
    @Before public void debut() { c = RuntimeEnvironment.getApplication(); m = c.getSystemService(NotificationManager.class); }
    String liste(int n) { return "{\"" + jour + "\":{\"n\":" + n + ",\"titre\":\"C'est la fête de Luc\",\"texte\":\"x\"}}"; }
    Notification seule() { return m.getActiveNotifications().length == 0 ? null : m.getActiveNotifications()[0].getNotification(); }
    boolean apres9() { return LocalTime.now().getHour() >= Rappel.HEURE; }

    @Test public void notificationEtPastille() {
        Assume.assumeTrue(apres9());
        Rappel.memoire(c).edit().putString("jours", liste(2)).apply();
        new Rappel().onReceive(c, new Intent());
        assertEquals("C'est la fête de Luc", seule().extras.getString(Notification.EXTRA_TITLE));
        assertEquals(2, seule().number);
        assertTrue(m.getNotificationChannel(seule().getChannelId()).canShowBadge());
        assertEquals(NotificationManager.IMPORTANCE_DEFAULT, m.getNotificationChannel(seule().getChannelId()).getImportance());
        Rappel.programmer(c, liste(1)); assertEquals(1, seule().number);
        Rappel.programmer(c, "{}"); assertNull(seule()); // tout est souhaité
    }
    @Test public void rienSansFete() { new Rappel().onReceive(c, new Intent()); assertNull(seule()); }
    @Test public void neRevientPasApresAvoirEteBalayee() {
        Assume.assumeTrue(apres9());
        Rappel.programmer(c, liste(1)); assertNotNull(seule()); m.cancelAll(); Rappel.programmer(c, liste(1)); assertNull(seule());
    }
    @Test public void reveilA9Heures() {
        Rappel.programmer(c, "{}");
        AlarmManager a = c.getSystemService(AlarmManager.class);
        ZonedDateTime t = Instant.ofEpochMilli(shadowOf(a).getNextScheduledAlarm().getTriggerAtMs()).atZone(ZoneId.systemDefault());
        assertEquals(9, t.getHour()); assertTrue(t.isAfter(ZonedDateTime.now()));
    }
}
