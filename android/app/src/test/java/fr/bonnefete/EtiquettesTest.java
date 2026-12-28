package fr.bonnefete;

import static org.junit.Assert.*;

import android.content.*;
import android.database.*;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.provider.ContactsContract;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class) @Config(sdk = 34)
public class EtiquettesTest {
    /** Un carnet minimal : trois tables, et la vue « data » jointe aux fiches comme dans Android. */
    public static class FauxCarnet extends ContentProvider {
        SQLiteDatabase b;
        @Override public boolean onCreate() {
            b = SQLiteDatabase.create(null);
            b.execSQL("create table raw_contacts(_id integer primary key, contact_id integer, account_type text, account_name text, deleted integer default 0)");
            b.execSQL("create table groups(_id integer primary key, title text, account_type text, account_name text, deleted integer default 0, group_visible integer)");
            b.execSQL("create table d(_id integer primary key, raw_contact_id integer, mimetype text, data1 text, data2 text, data3 text)");
            b.execSQL("create view data as select d.*, r.contact_id, 'Nom ' || r.contact_id display_name, 0 starred from d join raw_contacts r on r._id = raw_contact_id");
            return true;
        }
        String table(Uri u) { return u.getPathSegments().get(0); }
        String ou(Uri u, String s) { return u.getPathSegments().size() > 1 ? "_id=" + u.getLastPathSegment() : s; }
        @Override public Cursor query(Uri u, String[] c, String s, String[] a, String o) { return b.query(table(u), c, ou(u, s), a, null, null, o); }
        @Override public Uri insert(Uri u, ContentValues v) { return ContentUris.withAppendedId(u, b.insertOrThrow(table(u).equals("data") ? "d" : table(u), null, v)); }
        @Override public int delete(Uri u, String s, String[] a) { return b.delete(table(u).equals("data") ? "d" : table(u), ou(u, s), a); }
        @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
        @Override public String getType(Uri u) { return null; }
    }
    ContentResolver r; FauxCarnet f;
    static final String GROUPE = "vnd.android.cursor.item/group_membership", DATE = "vnd.android.cursor.item/contact_event", TEL = "vnd.android.cursor.item/phone_v2";

    @Before public void debut() {
        f = Robolectric.buildContentProvider(FauxCarnet.class).create(ContactsContract.AUTHORITY).get();
        r = RuntimeEnvironment.getApplication().getContentResolver();
        sql("insert into raw_contacts(_id,contact_id,account_type,account_name) values(1,1,'com.whatsapp','WhatsApp'),(2,1,'com.google','a'),(3,2,null,null),(4,3,'com.whatsapp','WhatsApp'),(5,4,'com.google.android.gm.exchange','b')");
        sql("insert into groups(_id,title,account_type,account_name) values(1,'Famille','com.google','a')");
        sql("insert into d(raw_contact_id,mimetype,data1,data2,data3) values(2,'" + TEL + "','0639980001','2',null),(3,'" + TEL + "','0639980002','2',null),(4,'" + TEL + "','0639980003','2',null),(5,'" + TEL + "','0639980004','2',null)");
        sql("insert into d(raw_contact_id,mimetype,data1,data2,data3) values(2,'" + GROUPE + "',1,null,null),(2,'" + DATE + "','1950-03-02','3',null),(2,'" + DATE + "','1975-06-01','0','Mariage')");
        depart = contenu();
    }
    String depart;
    void sql(String s) { f.b.execSQL(s); }
    String contenu() {
        StringBuilder s = new StringBuilder();
        try (Cursor c = f.b.rawQuery("select raw_contact_id, mimetype, case when mimetype='" + GROUPE + "' then (select title from groups g where g._id=data1) else data1 end, data2, data3 from d order by _id", null)) {
            while (c.moveToNext()) s.append(c.getString(0)).append(' ').append(c.getString(1).replaceAll(".*/", "")).append(' ').append(c.getString(2)).append(' ').append(c.getString(3)).append(' ').append(c.getString(4)).append('\n');
        }
        return s.toString();
    }
    void noter(String l) throws Exception { Etiquettes.noter(r, new JSONArray(l)); }
    JSONObject choix(int i) throws Exception { return Carnet.lire(r).getJSONObject(i).getJSONObject("choix"); }

    @Test public void allerRetour() throws Exception {
        noter("[{\"ids\":[\"1\"],\"tri\":\"proche\",\"date\":\"11-20\",\"saint\":\"Edmond\",\"nee\":\"04-05\"},{\"ids\":[\"2\"],\"tri\":\"pro\",\"non\":1,\"date\":\"02-14\"}]");
        assertEquals("{\"tri\":\"proche\",\"date\":\"11-20\",\"saint\":\"Edmond\",\"nee\":\"04-05\"}", choix(0).toString());
        assertEquals("pro", choix(1).getString("tri")); assertEquals(1, choix(1).getInt("non")); assertEquals("02-14", choix(1).getString("date")); assertFalse(choix(1).has("saint"));
        JSONObject un = Carnet.lire(r).getJSONObject(0);
        assertEquals("[\"Famille\"]", un.getJSONArray("groupes").toString()); // nos étiquettes ne faussent pas le tri
        assertEquals("1950-03-02", un.getString("naissance"));
        assertFalse(contenu(), contenu().contains("1 group_membership")); // rien dans WhatsApp
    }
    @Test public void changerPuisRetirerNeToucheRienDAutre() throws Exception {
        noter("[{\"ids\":[\"1\"],\"tri\":\"proche\",\"date\":\"11-20\",\"saint\":\"Edmond\"}]");
        String avant = contenu();
        noter("[{\"ids\":[\"1\"],\"tri\":\"proche\",\"date\":\"11-20\",\"saint\":\"Edmond\"}]"); assertEquals(avant, contenu()); // pas de doublon
        noter("[{\"ids\":[\"1\"],\"tri\":\"pro\"}]"); assertEquals("{\"tri\":\"pro\"}", choix(0).toString());
        noter("[{\"ids\":[\"1\"]}]"); assertEquals(depart, contenu());
    }
    @Test public void unSeulGroupeParCompte() throws Exception {
        noter("[{\"ids\":[\"1\"],\"tri\":\"pro\"}]"); noter("[{\"ids\":[\"2\"],\"tri\":\"pro\"}]"); noter("[{\"ids\":[\"1\"],\"tri\":\"proche\"}]"); noter("[{\"ids\":[\"1\"],\"tri\":\"pro\"}]");
        assertEquals(2, DatabaseUtils.longForQuery(f.b, "select count(*) from groups where title='Bonne fête - Travail'", null));
    }
    @Test public void niMessagerieNiEntreprise() throws Exception {
        noter("[{\"ids\":[\"3\",\"4\"],\"tri\":\"pro\",\"date\":\"02-14\"}]"); assertEquals(depart, contenu());
    }
    @Test public void toutEffacer() throws Exception {
        noter("[{\"ids\":[\"1\",\"2\"],\"tri\":\"proche\",\"non\":1,\"date\":\"11-20\",\"nee\":\"04-05\"}]");
        Etiquettes.oublier(r); assertEquals(depart, contenu());
        assertEquals(1, DatabaseUtils.longForQuery(f.b, "select count(*) from groups", null));
    }
}
