package io.github.sofaleya.schitalochka;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Неподтверждённые предложения записать трату.
 * Хранит только разобранные поля (сумма, заметка, категория), без сырого текста уведомления.
 */
final class BankOffers {
    private static final String KEY = "offers";
    private static final String FPS = "fps";
    private static final int MAX = 40;

    private BankOffers() {}

    static synchronized JSONArray list(Context c) {
        try {
            return new JSONArray(BankPrefs.prefs(c).getString(KEY, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static synchronized boolean seenFingerprint(Context c, String fp) {
        try {
            JSONArray a = new JSONArray(BankPrefs.prefs(c).getString(FPS, "[]"));
            for (int i = 0; i < a.length(); i++) if (fp.equals(a.optString(i))) return true;
        } catch (Exception ignored) {}
        return false;
    }

    static synchronized void rememberFingerprint(Context c, String fp) {
        try {
            SharedPreferences p = BankPrefs.prefs(c);
            JSONArray a = new JSONArray(p.getString(FPS, "[]"));
            a.put(fp);
            while (a.length() > 80) a.remove(0);
            p.edit().putString(FPS, a.toString()).apply();
        } catch (Exception ignored) {}
    }

    static synchronized String add(Context c, String pkg, BankParse.Result r, long time) throws Exception {
        String fp = BankParse.fingerprint(r.amt, time, r.note);
        if (seenFingerprint(c, fp)) return null;
        SharedPreferences p = BankPrefs.prefs(c);
        JSONArray a = new JSONArray(p.getString(KEY, "[]"));
        // дубль в очереди (банк + Mir Pay)
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            if (fp.equals(o.optString("fp"))) return null;
            if (Math.abs(o.optDouble("amt") - r.amt) < 0.001
                    && Math.abs(o.optLong("t") - time) < 120_000
                    && noteClose(o.optString("note"), r.note)) return null;
        }
        String id = "bo" + Long.toString(time, 36) + Integer.toHexString((int) (Math.random() * 0xffff));
        JSONObject o = new JSONObject();
        o.put("id", id);
        o.put("pkg", pkg == null ? "" : pkg);
        o.put("amt", r.amt);
        o.put("type", r.type);
        o.put("refund", r.refund);
        o.put("note", r.note == null ? "" : r.note);
        o.put("catLabel", BankParse.guessCatLabel(r.note));
        o.put("kind", r.kind);
        o.put("t", time);
        o.put("fp", fp);
        a.put(o);
        while (a.length() > MAX) a.remove(0);
        rememberFingerprint(c, fp);
        p.edit().putString(KEY, a.toString()).apply();
        return id;
    }

    private static boolean noteClose(String a, String b) {
        String x = norm(a), y = norm(b);
        if (x.isEmpty() || y.isEmpty()) return x.equals(y);
        return x.equals(y) || x.contains(y) || y.contains(x);
    }

    private static String norm(String s) {
        return s == null ? "" : s.toLowerCase(java.util.Locale.ROOT).replaceAll("[^a-zа-яё0-9]+", "");
    }

    static synchronized JSONObject take(Context c, String id) {
        try {
            SharedPreferences p = BankPrefs.prefs(c);
            JSONArray a = new JSONArray(p.getString(KEY, "[]"));
            JSONArray left = new JSONArray();
            JSONObject found = null;
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                if (id != null && id.equals(o.optString("id"))) found = o;
                else left.put(o);
            }
            p.edit().putString(KEY, left.toString()).apply();
            return found;
        } catch (Exception e) {
            return null;
        }
    }

    static synchronized void skip(Context c, String id) {
        take(c, id);
        BankOfferNotifier.cancel(c, id);
    }

    /** Для совместимости с прежним bankTake(): отдаёт очередь и очищает её. */
    static synchronized String drainForJs(Context c) {
        try {
            SharedPreferences p = BankPrefs.prefs(c);
            String q = p.getString(KEY, "[]");
            p.edit().putString(KEY, "[]").apply();
            JSONArray src = new JSONArray(q);
            JSONArray out = new JSONArray();
            for (int i = 0; i < src.length(); i++) {
                JSONObject o = src.getJSONObject(i);
                JSONObject n = new JSONObject();
                n.put("id", o.optString("id"));
                n.put("pkg", o.optString("pkg"));
                n.put("title", "");
                n.put("text", ""); // сырой текст не отдаём
                n.put("t", o.optLong("t"));
                n.put("amt", o.optDouble("amt"));
                n.put("type", o.optString("type"));
                n.put("refund", o.optBoolean("refund"));
                n.put("note", o.optString("note"));
                n.put("catLabel", o.optString("catLabel"));
                n.put("parsed", true);
                out.put(n);
                BankOfferNotifier.cancel(c, o.optString("id"));
            }
            return out.toString();
        } catch (Exception e) {
            return "[]";
        }
    }

    static synchronized void clearAll(Context c) {
        try {
            JSONArray a = list(c);
            for (int i = 0; i < a.length(); i++) {
                BankOfferNotifier.cancel(c, a.getJSONObject(i).optString("id"));
            }
        } catch (Exception ignored) {}
        BankPrefs.prefs(c).edit().remove(KEY).apply();
    }
}
