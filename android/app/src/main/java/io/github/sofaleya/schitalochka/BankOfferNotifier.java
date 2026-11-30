package io.github.sofaleya.schitalochka;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import java.util.Locale;

/** Системное уведомление «Записать трату …?» с действиями Записать / Изменить / Пропустить. */
final class BankOfferNotifier {
    static final String CHANNEL = "bank_offers";
    static final String ACTION_SAVE = "io.github.sofaleya.schitalochka.BANK_OFFER_SAVE";
    static final String ACTION_EDIT = "io.github.sofaleya.schitalochka.BANK_OFFER_EDIT";
    static final String ACTION_SKIP = "io.github.sofaleya.schitalochka.BANK_OFFER_SKIP";
    static final String EXTRA_ID = "offer_id";
    static final String EXTRA_MODE = "offer_mode";

    private BankOfferNotifier() {}

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Предложения записать трату", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Появляется после покупки в банке или Mir Pay. Без подтверждения ничего не записывается.");
        nm.createNotificationChannel(ch);
    }

    static void show(Context c, String id, double amt, String note, String catLabel) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        ensureChannel(c);

        String money = formatMoney(amt);
        String title = "Записать трату " + money + "?";
        String body = buildBody(note, catLabel);

        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(c, CHANNEL)
                : new Notification.Builder(c);
        b.setSmallIcon(android.R.drawable.ic_menu_edit)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setContentIntent(openPi(c, id, "edit", 1))
                .addAction(0, "Записать", openPi(c, id, "save", 2))
                .addAction(0, "Изменить", openPi(c, id, "edit", 3))
                .addAction(0, "Пропустить", skipPi(c, id, 4));

        nm.notify(notifyId(id), b.build());
    }

    static void cancel(Context c, String id) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && id != null) nm.cancel(notifyId(id));
    }

    private static PendingIntent openPi(Context c, String id, String mode, int req) {
        Intent i = new Intent(c, MainActivity.class);
        i.setAction(mode.equals("save") ? ACTION_SAVE : ACTION_EDIT);
        i.putExtra(EXTRA_ID, id);
        i.putExtra(EXTRA_MODE, mode);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, req + id.hashCode(), i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent skipPi(Context c, String id, int req) {
        Intent i = new Intent(c, BankOfferReceiver.class);
        i.setAction(ACTION_SKIP);
        i.putExtra(EXTRA_ID, id);
        return PendingIntent.getBroadcast(c, req + id.hashCode(), i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static int notifyId(String id) {
        return 0xB0F00000 | (id == null ? 0 : id.hashCode() & 0xFFFF);
    }

    private static String buildBody(String note, String cat) {
        String n = note == null ? "" : note.trim();
        String c = cat == null ? "" : cat.trim();
        if (!n.isEmpty() && !c.isEmpty()) return n + " · " + c;
        if (!n.isEmpty()) return n;
        if (!c.isEmpty()) return c;
        return "Подтверди в приложении — без этого запись не появится";
    }

    private static String formatMoney(double amt) {
        if (Math.abs(amt - Math.rint(amt)) < 0.001) {
            return String.format(Locale.GERMAN, "%,.0f ₽", amt).replace('\u00a0', ' ');
        }
        return String.format(Locale.GERMAN, "%,.2f ₽", amt).replace('\u00a0', ' ');
    }
}
