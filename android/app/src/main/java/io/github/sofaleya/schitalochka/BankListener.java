package io.github.sofaleya.schitalochka;

import android.app.Notification;
import android.content.Context;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/**
 * Слушает уведомления банков и Mir Pay (только при явном включении в настройках).
 * Package проверяется до чтения текста. Сырой текст не сохраняется.
 */
public class BankListener extends NotificationListenerService {

    private static final String[] BANK_EXACT = {
            "ru.nspk.mirpay",
            "ru.sberbankmobile",
            "ru.sberbank_sbbol",
            "com.idamob.tinkoff.android",
            "ru.alfabank.mobile.android",
            "ru.vtb24.mobilebanking.android",
            "ru.otpbank.mobile",
            "ru.gazprombank.android.mobilebank.app",
            "ru.raiffeisennews",
            "com.openbank",
            "ru.letobank.Prometheus",
            "ru.sovcomcard.halva.v1",
            "ru.mkb.mobile",
            "ru.bankuralsib.mb.android",
            "ru.bspb",
            "ru.akbars.mobile",
            "ru.mts.money",
            "ru.unicredit.android",
            "com.yandex.bank",
            "ru.yoo.money",
            "ru.rshb.dbo",
            "ru.bcs.bcsbank",
            "ru.finambank.app",
            "ru.psbank",
            "ru.rosbank.android",
            "ru.ozon.fintech.finance",
            "ru.tochka.bank",
            "ru.modulbank.mobile"
    };
    private static final String[] BANK_PREFIX = {
            "ru.sberbank",
            "ru.alfabank.",
            "ru.tinkoff.",
            "com.idamob.tinkoff",
            "ru.vtb",
            "ru.gazprombank.",
            "ru.otpbank.",
            "ru.raiffeisen",
            "ru.psbank",
            "ru.rosbank.",
            "ru.rshb.",
            "ru.sovcombank",
            "ru.sovcomcard.",
            "ru.yoo.money",
            "ru.yoomoney",
            "com.yandex.bank",
            "ru.ozon.fintech",
            "ru.wb.",
            "ru.tochka.",
            "ru.modulbank",
            "ru.ftc.faktura.",
            "com.isimplelab.ibank.",
            "com.bifit.mobile.citizen.",
            "ru.nspk.mirpay"
    };

    static boolean isBankPackage(String pkg) {
        if (pkg == null || pkg.isEmpty()) return false;
        for (String p : BANK_EXACT) if (pkg.equals(p)) return true;
        for (String p : BANK_PREFIX) if (pkg.startsWith(p)) return true;
        return false;
    }

    static synchronized String diagnostics(Context c) { return "[]"; }

    static synchronized void clearDiagnostics(Context c) {
        BankPrefs.prefs(c).edit().remove("diag").apply();
    }

    static synchronized void purgeWhenDisabled(Context c) {
        BankPrefs.purgeWhenDisabled(c);
    }

    /** Старый API: больше не пишет тексты уведомлений. */
    static synchronized void diagnostic(Context c, String pkg, String title, String text, String status, long time) {
        // намеренно пусто — личные сообщения не сохраняем
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (!BankPrefs.suggestOn(this)) return;
        processNotification(sbn);
    }

    void processNotification(StatusBarNotification sbn) {
        try {
            if (!BankPrefs.suggestOn(this)) return;
            String pkg = sbn.getPackageName();
            // Сначала package — чужие приложения не читаем.
            if (pkg == null || pkg.equals(getPackageName())) return;
            if (!isBankPackage(pkg)) return;

            Notification n = sbn.getNotification();
            if (n == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;

            Bundle ex = n.extras;
            if (ex == null) return;

            CharSequence titleCs = ex.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence big = ex.getCharSequence(Notification.EXTRA_BIG_TEXT);
            CharSequence txt = ex.getCharSequence(Notification.EXTRA_TEXT);
            CharSequence inbox = null;
            try {
                CharSequence[] lines = ex.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
                if (lines != null && lines.length > 0) {
                    StringBuilder sb = new StringBuilder();
                    for (CharSequence line : lines) if (line != null) sb.append(line).append(' ');
                    inbox = sb;
                }
            } catch (Exception ignored) {}

            String title = titleCs == null ? "" : titleCs.toString();
            String text = firstNonEmpty(big, inbox, txt);

            // Скрытое системой содержимое — не угадываем и не предлагаем ложную трату.
            if (isRedacted(title, text)) return;

            String operation = (title + " " + text).replaceAll("[\\s\\u00a0\\u202f]+", " ").trim();
            if (operation.isEmpty()) return;

            BankParse.Result r = BankParse.parse(operation);
            if (r == null) return;
            // Только покупка/списание → предложение «Записать трату?»
            if (!BankParse.shouldOfferExpense(r)) return;

            String id = BankOffers.add(this, pkg, r, sbn.getPostTime());
            if (id == null) return; // дубль (банк + Mir Pay и т.п.)
            String cat = BankParse.guessCatLabel(r.note);
            BankOfferNotifier.show(this, id, r.amt, r.note, cat);
        } catch (Exception ignored) {
        }
    }

    private static String firstNonEmpty(CharSequence... parts) {
        if (parts == null) return "";
        for (CharSequence p : parts) {
            if (p == null) continue;
            String s = p.toString().trim();
            if (!s.isEmpty()) return s;
        }
        return "";
    }

    static boolean isRedacted(String title, String text) {
        String t = title == null ? "" : title.trim();
        String x = text == null ? "" : text.trim();
        if (t.isEmpty() && x.isEmpty()) return true;
        if ("…".equals(t) || "...".equals(t) || "•••".equals(t)) return true;
        String low = (t + " " + x).toLowerCase(java.util.Locale.ROOT);
        return low.contains("sensitive notification content")
                || low.contains("содержимое скрыто")
                || low.contains("content hidden");
    }

    static synchronized void add(Context c, String pkg, String title, String text, long time) throws Exception {
        if (!BankPrefs.suggestOn(c)) return;
        if (!isBankPackage(pkg)) return;
        BankParse.Result r = BankParse.parse((title == null ? "" : title) + " " + (text == null ? "" : text));
        if (!BankParse.shouldOfferExpense(r)) return;
        String id = BankOffers.add(c, pkg, r, time);
        if (id != null) BankOfferNotifier.show(c, id, r.amt, r.note, BankParse.guessCatLabel(r.note));
    }

    static synchronized String take(Context c) {
        if (!BankPrefs.suggestOn(c)) return "[]";
        return BankOffers.drainForJs(c);
    }
}
