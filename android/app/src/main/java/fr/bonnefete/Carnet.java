package fr.bonnefete;

import android.content.ContentResolver;
import android.database.Cursor;
import android.provider.ContactsContract.CommonDataKinds.Email;
import android.provider.ContactsContract.CommonDataKinds.Event;
import android.provider.ContactsContract.CommonDataKinds.GroupMembership;
import android.provider.ContactsContract.CommonDataKinds.Organization;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import android.provider.ContactsContract.CommonDataKinds.StructuredName;
import android.provider.ContactsContract.Data;
import android.provider.ContactsContract.Groups;
import android.provider.ContactsContract.RawContacts;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Lit le carnet d'adresses, avec les indices qui servent au tri proches / travail. */
final class Carnet {
    static JSONArray lire(ContentResolver r) throws JSONException {
        Map<Long, String> groupes = new HashMap<>(), comptes = new HashMap<>();
        try (Cursor c = r.query(Groups.CONTENT_URI, new String[]{Groups._ID, Groups.TITLE}, Groups.DELETED + "=0", null, null)) {
            while (c != null && c.moveToNext()) groupes.put(c.getLong(0), c.getString(1));
        }
        try (Cursor c = r.query(RawContacts.CONTENT_URI, new String[]{RawContacts.CONTACT_ID, RawContacts.ACCOUNT_TYPE, RawContacts.ACCOUNT_NAME}, RawContacts.DELETED + "=0", null, null)) {
            while (c != null && c.moveToNext()) if (c.getString(1) != null) comptes.merge(c.getLong(0), c.getString(1) + " " + c.getString(2), (a, b) -> a + " " + b);
        }
        Map<Long, JSONObject> gens = new LinkedHashMap<>();
        String[] colonnes = {Data.CONTACT_ID, Data.DISPLAY_NAME_PRIMARY, Data.STARRED, Data.MIMETYPE, Data.DATA1, Data.DATA2, Data.DATA3};
        try (Cursor c = r.query(Data.CONTENT_URI, colonnes, null, null, Data.CONTACT_ID + "," + Data._ID)) {
            while (c != null && c.moveToNext()) {
                long id = c.getLong(0);
                String nom = c.getString(1), v = c.getString(4), d2 = c.getString(5);
                if (nom == null) continue;
                JSONObject g = gens.get(id);
                if (g == null) {
                    g = new JSONObject().put("id", String.valueOf(id)).put("nom", nom).put("prenom", "").put("favori", c.getInt(2) == 1)
                        .put("societe", "").put("compte", comptes.get(id)).put("tels", new JSONArray()).put("mails", new JSONArray()).put("groupes", new JSONArray()).put("choix", new JSONObject());
                    gens.put(id, g);
                }
                switch (c.getString(3)) {
                    case StructuredName.CONTENT_ITEM_TYPE:
                        if (d2 != null && g.getString("prenom").isEmpty()) g.put("prenom", d2);
                        break;
                    case Phone.CONTENT_ITEM_TYPE:
                        if (v == null) break;
                        g.getJSONArray("tels").put(v);
                        boolean w = String.valueOf(Phone.TYPE_WORK).equals(d2) || String.valueOf(Phone.TYPE_WORK_MOBILE).equals(d2);
                        g.put("travail", w && g.optBoolean("travail", true)); // vrai si tous ses numéros sont professionnels
                        break;
                    case Email.CONTENT_ITEM_TYPE:
                        if (v != null) g.getJSONArray("mails").put(v);
                        break;
                    case Event.CONTENT_ITEM_TYPE:
                        if (v != null && String.valueOf(Event.TYPE_CUSTOM).equals(d2)) Etiquettes.lire(g.getJSONObject("choix"), c.getString(6), v);
                        if (v != null && String.valueOf(Event.TYPE_BIRTHDAY).equals(d2)) g.put("naissance", v);
                        break;
                    case Organization.CONTENT_ITEM_TYPE:
                        if (v != null) g.put("societe", v);
                        break;
                    case GroupMembership.CONTENT_ITEM_TYPE:
                        String t = groupes.get(c.getLong(4));
                        if (t != null && !Etiquettes.lire(g.getJSONObject("choix"), t, null)) g.getJSONArray("groupes").put(t);
                        break;
                    default:
                }
            }
        }
        JSONArray l = new JSONArray();
        for (JSONObject g : gens.values()) if (g.getJSONArray("tels").length() + g.getJSONArray("mails").length() > 0 || g.has("naissance")) l.put(g);
        return l;
    }

    private Carnet() {}
}
