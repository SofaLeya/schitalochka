package io.github.sofaleya.schitalochka;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;

/**
 * Настройка «предлагать записать трату из уведомлений банка».
 * По умолчанию выключено. Не хранит тексты уведомлений.
 */
final class BankPrefs {
    static final String PREFS = "bank";
    private static final String KEY_ON = "suggest_on";

    private BankPrefs() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean suggestOn(Context c) {
        return prefs(c).getBoolean(KEY_ON, false);
    }

    static void setSuggestOn(Context c, boolean on) {
        prefs(c).edit().putBoolean(KEY_ON, on).apply();
        setListenerEnabled(c, on);
        if (!on) {
            BankOffers.clearAll(c);
            prefs(c).edit().remove("q").remove("diag").remove("fps").apply();
        }
    }

    static void setListenerEnabled(Context c, boolean on) {
        PackageManager pm = c.getPackageManager();
        ComponentName cn = new ComponentName(c, BankListener.class);
        pm.setComponentEnabledSetting(cn,
            on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
               : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP);
    }

    static void purgeWhenDisabled(Context c) {
        if (!suggestOn(c)) {
            BankOffers.clearAll(c);
            prefs(c).edit().remove("q").remove("diag").remove("fps").apply();
            setListenerEnabled(c, false);
        }
    }
}
