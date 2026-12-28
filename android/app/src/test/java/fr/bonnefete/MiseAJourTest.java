package fr.bonnefete;

import static org.junit.Assert.*;

import android.app.Application;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class) @Config(sdk = 34)
public class MiseAJourTest {
    ServerSocket s; Application c; Map<String, byte[]> site = new HashMap<>(); List<String> demandes = Collections.synchronizedList(new ArrayList<>());
    byte[] apk = new byte[100_000];

    @Before public void debut() throws Exception {
        c = RuntimeEnvironment.getApplication(); new Random(1).nextBytes(apk);
        s = new ServerSocket(0, 5, InetAddress.getLoopbackAddress());
        MiseAJour.base = "http://127.0.0.1:" + s.getLocalPort() + "/";
        new Thread(() -> { try { while (true) try (Socket k = s.accept()) {
            BufferedReader r = new BufferedReader(new InputStreamReader(k.getInputStream())); StringBuilder t = new StringBuilder(); String l;
            while ((l = r.readLine()) != null && !l.isEmpty()) t.append(l).append('\n');
            demandes.add(t.toString()); byte[] b = site.get(t.toString().split(" ")[1]);
            k.getOutputStream().write(((b == null ? "HTTP/1.1 404 Non" : "HTTP/1.1 200 OK") + "\r\nConnection: close\r\nContent-Length: " + (b == null ? 0 : b.length) + "\r\n\r\n").getBytes());
            if (b != null) k.getOutputStream().write(b);
        } } catch (IOException e) { /* arrêt */ } }).start();
        site.put("/bonne-fete.apk", apk);
    }
    @After public void fin() throws Exception { s.close(); }
    void version(int code, byte[] de) throws Exception {
        StringBuilder h = new StringBuilder(); for (byte b : MessageDigest.getInstance("SHA-256").digest(de)) h.append(String.format("%02x", b));
        site.put("/version.json", ("{\"code\":" + code + ",\"nom\":\"9.9\",\"notes\":\"Été\",\"sha256\":\"" + h + "\"}").getBytes(StandardCharsets.UTF_8));
    }

    @Test public void uneFoisParJourEtSansRienDire() throws Exception {
        version(9999, apk);
        assertEquals("Été", MiseAJour.nouvelle(c, false).getString("notes"));
        assertEquals("9.9", MiseAJour.nouvelle(c, false).getString("nom")); assertEquals(1, demandes.size());
        assertTrue(demandes.get(0), demandes.get(0).contains("User-Agent: BonneFete"));
        MiseAJour.nouvelle(c, true); assertEquals(2, demandes.size());
    }
    @Test public void aJour() throws Exception { version(MiseAJour.code(c), apk); assertNull(MiseAJour.nouvelle(c, true)); }
    @Test public void sansReseau() throws Exception {
        assertNull(MiseAJour.nouvelle(c, false));
        try { MiseAJour.nouvelle(c, true); fail(); } catch (IOException attendu) { }
        version(9999, apk); assertNotNull(MiseAJour.nouvelle(c, false)); // on réessaie sans attendre un jour
    }
    @Test public void telechargerPuisDonnerALInstallateur() throws Exception {
        version(9999, apk); List<Integer> p = new ArrayList<>(); MiseAJour.telecharger(c, p::add); assertEquals(100, (int) p.get(p.size() - 1));
        Paquet q = Robolectric.buildContentProvider(Paquet.class).create("fr.bonnefete.paquet").get();
        try (InputStream i = new FileInputStream(q.openFile(Paquet.ADRESSE, "r").getFileDescriptor())) { assertArrayEquals(apk, i.readAllBytes()); }
        try { q.openFile(android.net.Uri.parse("content://fr.bonnefete.paquet/../shared_prefs/maj.xml"), "r"); fail(); } catch (FileNotFoundException attendu) { }
        try { q.openFile(Paquet.ADRESSE, "rw"); fail(); } catch (FileNotFoundException attendu) { }
    }
    @Test public void fichierAbime() throws Exception {
        version(9999, new byte[]{1});
        try { MiseAJour.telecharger(c, null); fail(); } catch (MiseAJour.PasEncore attendu) { }
        assertFalse(MiseAJour.fichier(c).exists());
    }
}
