package fr.bonnefete;

import android.content.ContentProviderOperation;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.OperationApplicationException;
import android.database.Cursor;
import android.net.Uri;
import android.os.RemoteException;
import android.provider.ContactsContract;
import android.provider.ContactsContract.CommonDataKinds.Event;
import android.provider.ContactsContract.CommonDataKinds.GroupMembership;
import android.provider.ContactsContract.Data;
import android.provider.ContactsContract.Groups;
import android.provider.ContactsContract.RawContacts;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Garde les choix de la personne dans le carnet du téléphone, pour les retrouver après une réinstallation.
 * On n'ajoute et on n'enlève que nos propres lignes : des groupes et des dates dont le nom commence par « Bonne fête ».
 */
final class Etiquettes {
    static final String NOM = "Bonne fête", PROCHES = NOM + " - Proches", TRAVAIL = NOM + " - Travail", NON = NOM + " - Ne pas proposer", ANNIVERSAIRE = NOM + " - Anniversaire";

    static boolean anous(String nom) { return nom != null && (nom.equals(NOM) || nom.startsWith(NOM + " - ") || nom.startsWith(NOM + " (")); }

    /** Traduit une de nos étiquettes en choix ; faux si elle n'est pas à nous. */
    static boolean lire(JSONObject choix, String nom, String date) throws JSONException {
        if (!anous(nom)) return false;
        if (date == null) {
            if (nom.equals(PROCHES)) choix.put("tri", "proche");
            else if (nom.equals(TRAVAIL)) choix.put("tri", "pro");
            else if (nom.equals(NON)) choix.put("non", 1);
        } else if (date.matches(".*\\d\\d-\\d\\d")) {
            String j = date.substring(date.length() - 5);
            if (nom.equals(ANNIVERSAIRE)) choix.put("nee", j);
            else {
                choix.put("date", j);
                if (nom.endsWith(")")) choix.put("saint", nom.substring(NOM.length() + 2, nom.length() - 1));
            }
        }
        return true;
    }

    /** Le compte où écrire : Google d'abord (il suit la personne sur un nouveau téléphone), puis le téléphone. Jamais un compte d'entreprise ni une messagerie. */
    private static int rang(String type) {
        if ("com.google".equals(type)) return 0;
        return type == null || type.matches("(?i).*(local|phone|xiaomi|samsung|huawei|honor|oppo|oneplus|vivo).*") && !type.matches("(?i).*(sim|usim).*") ? 1 : 9;
    }

    /** Chaque élément : { ids: [contacts], tri, non, date, saint, nee } ; un choix absent est retiré du carnet. */
    static void noter(ContentResolver r, JSONArray liste) throws JSONException, RemoteException, OperationApplicationException {
        Map<Long, String> groupes = groupes(r);
        Map<String, Long> crees = new HashMap<>();
        for (int i = 0; i < liste.length(); i++) {
            JSONObject p = liste.getJSONObject(i);
            for (int k = 0; k < p.getJSONArray("ids").length(); k++) noter(r, p.getJSONArray("ids").getLong(k), p, groupes, crees);
        }
    }

    private static void noter(ContentResolver r, long contact, JSONObject p, Map<Long, String> groupes, Map<String, Long> crees) throws RemoteException, OperationApplicationException {
        long fiche = -1; int mieux = 9; String type = null, compte = null;
        try (Cursor c = r.query(RawContacts.CONTENT_URI, new String[]{RawContacts._ID, RawContacts.ACCOUNT_TYPE, RawContacts.ACCOUNT_NAME}, RawContacts.CONTACT_ID + "=? AND " + RawContacts.DELETED + "=0", new String[]{String.valueOf(contact)}, RawContacts._ID)) {
            while (c != null && c.moveToNext()) if (rang(c.getString(1)) < mieux) { fiche = c.getLong(0); type = c.getString(1); compte = c.getString(2); mieux = rang(type); }
        }
        if (fiche < 0) return;
        Set<String> voulus = new LinkedHashSet<>(); // « nom|date », la date restant vide pour un groupe
        String tri = p.optString("tri"), date = p.optString("date"), saint = p.optString("saint"), nee = p.optString("nee");
        if (tri.equals("proche")) voulus.add(PROCHES + "|");
        if (tri.equals("pro")) voulus.add(TRAVAIL + "|");
        if (p.has("non")) voulus.add(NON + "|");
        if (!date.isEmpty()) voulus.add((saint.isEmpty() ? NOM : NOM + " (" + saint + ")") + "|--" + date);
        if (!nee.isEmpty()) voulus.add(ANNIVERSAIRE + "|--" + nee.substring(Math.max(0, nee.length() - 5)));

        ArrayList<ContentProviderOperation> l = new ArrayList<>();
        try (Cursor c = r.query(Data.CONTENT_URI, new String[]{Data._ID, Data.MIMETYPE, Data.DATA1, Data.DATA2, Data.DATA3}, Data.CONTACT_ID + "=? AND " + Data.MIMETYPE + " IN (?,?)",
            new String[]{String.valueOf(contact), GroupMembership.CONTENT_ITEM_TYPE, Event.CONTENT_ITEM_TYPE}, null)) {
            while (c != null && c.moveToNext()) {
                boolean groupe = GroupMembership.CONTENT_ITEM_TYPE.equals(c.getString(1));
                String nom = groupe ? groupes.get(c.getLong(2)) : c.getInt(3) == Event.TYPE_CUSTOM ? c.getString(4) : null;
                if (!anous(nom) || voulus.remove(nom + "|" + (groupe ? "" : c.getString(2)))) continue;
                l.add(ContentProviderOperation.newDelete(ContentUris.withAppendedId(Data.CONTENT_URI, c.getLong(0))).build());
            }
        }
        for (String v : voulus) {
            int b = v.lastIndexOf('|');
            String nom = v.substring(0, b), jour = v.substring(b + 1);
            ContentProviderOperation.Builder o = ContentProviderOperation.newInsert(Data.CONTENT_URI).withValue(Data.RAW_CONTACT_ID, fiche);
            if (jour.isEmpty()) o.withValue(Data.MIMETYPE, GroupMembership.CONTENT_ITEM_TYPE).withValue(GroupMembership.GROUP_ROW_ID, groupe(r, nom, type, compte, groupes, crees));
            else o.withValue(Data.MIMETYPE, Event.CONTENT_ITEM_TYPE).withValue(Event.TYPE, Event.TYPE_CUSTOM).withValue(Event.LABEL, nom).withValue(Event.START_DATE, jour);
            l.add(o.build());
        }
        if (!l.isEmpty()) r.applyBatch(ContactsContract.AUTHORITY, l);
    }

    private static Map<Long, String> groupes(ContentResolver r) {
        Map<Long, String> g = new HashMap<>();
        try (Cursor c = r.query(Groups.CONTENT_URI, new String[]{Groups._ID, Groups.TITLE}, Groups.DELETED + "=0", null, null)) {
            while (c != null && c.moveToNext()) if (anous(c.getString(1))) g.put(c.getLong(0), c.getString(1));
        }
        return g;
    }

    /** Le groupe de ce nom dans ce compte, créé au besoin. */
    private static long groupe(ContentResolver r, String nom, String type, String compte, Map<Long, String> groupes, Map<String, Long> crees) {
        String k = type + "|" + compte + "|" + nom;
        if (crees.containsKey(k)) return crees.get(k);
        String ou = type == null ? Groups.ACCOUNT_TYPE + " IS NULL" : Groups.ACCOUNT_TYPE + "=? AND " + Groups.ACCOUNT_NAME + "=?";
        long id = -1;
        try (Cursor c = r.query(Groups.CONTENT_URI, new String[]{Groups._ID}, Groups.TITLE + "=? AND " + Groups.DELETED + "=0 AND " + ou, type == null ? new String[]{nom} : new String[]{nom, type, compte}, null)) {
            if (c != null && c.moveToFirst()) id = c.getLong(0);
        }
        if (id < 0) {
            ContentValues v = new ContentValues();
            v.put(Groups.TITLE, nom); v.put(Groups.GROUP_VISIBLE, 1);
            if (type != null) { v.put(Groups.ACCOUNT_TYPE, type); v.put(Groups.ACCOUNT_NAME, compte); }
            Uri u = r.insert(Groups.CONTENT_URI, v);
            if (u == null) throw new IllegalStateException("groupe refusé");
            id = ContentUris.parseId(u);
        }
        groupes.put(id, nom); crees.put(k, id);
        return id;
    }

    /** « Tout effacer » : retire toutes nos étiquettes du carnet, et rien d'autre. */
    static void oublier(ContentResolver r) {
        for (long g : groupes(r).keySet()) {
            r.delete(Data.CONTENT_URI, Data.MIMETYPE + "=? AND " + Data.DATA1 + "=?", new String[]{GroupMembership.CONTENT_ITEM_TYPE, String.valueOf(g)});
            r.delete(ContentUris.withAppendedId(Groups.CONTENT_URI, g), null, null);
        }
        ArrayList<Long> dates = new ArrayList<>();
        try (Cursor c = r.query(Data.CONTENT_URI, new String[]{Data._ID, Data.DATA2, Data.DATA3}, Data.MIMETYPE + "=?", new String[]{Event.CONTENT_ITEM_TYPE}, null)) {
            while (c != null && c.moveToNext()) if (c.getInt(1) == Event.TYPE_CUSTOM && anous(c.getString(2))) dates.add(c.getLong(0));
        }
        for (long d : dates) r.delete(ContentUris.withAppendedId(Data.CONTENT_URI, d), null, null);
    }

    private Etiquettes() {}
}
