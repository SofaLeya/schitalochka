package io.github.sofaleya.schitalochka;

import android.app.Notification;
import android.os.Process;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class BankListenerTest {
    private static final String ALFA = "ru.alfabank.mobile.android";
    private static final String MIR = "ru.nspk.mirpay";
    private static final String ALFA_TRANSFER = "Списание со счёта 4*7854. Perevod на 570.00 RUR";
    private static final long TIME = 1_800_000_000_000L;
    private BankListener listener;

    @Before
    public void setUp() {
        listener = Robolectric.setupService(BankListener.class);
        BankPrefs.setSuggestOn(listener, true);
        BankOffers.clearAll(listener);
        BankPrefs.prefs(listener).edit().remove("fps").apply();
    }

    @Test
    public void queuesAlfaPurchaseOnce() throws Exception {
        Notification notification = notification("Альфа-Банк", "Списание со счёта 4*7854");
        notification.extras.putCharSequence(Notification.EXTRA_BIG_TEXT, ALFA_TRANSFER);
        post(ALFA, notification, TIME);
        post(ALFA, notification, TIME + 1_000);

        JSONArray queue = take();
        assertEquals(1, queue.length());
        assertEquals(ALFA, queue.getJSONObject(0).getString("pkg"));
        assertEquals(570, queue.getJSONObject(0).getDouble("amt"), 0.001);
        assertEquals("", queue.getJSONObject(0).optString("text"));
    }

    @Test
    public void mirPayAndBankDedupSamePurchase() throws Exception {
        post(ALFA, notification("Альфа", "Покупка 850 ₽ в Пятёрочка"), TIME);
        post(MIR, notification("Mir Pay", "Оплата 850 ₽ · Пятёрочка"), TIME + 5_000);
        assertEquals(1, take().length());
    }

    @Test
    public void queuesPurchasesIgnoresIncome() throws Exception {
        post(ALFA, notification("Альфа-Банк", "Perevod 570.00 RUR ot Анна"), TIME);
        post(ALFA, notification("Zachislenie", "1\u202f200,50 rur"), TIME);
        post(ALFA, notification("Альфа-Банк", "Pokupka 100.50 RUB"), TIME);
        post("ru.sberbankmobile", notification("Сбер", "Покупка 369 ₽. Баланс 15 279 ₽"), TIME);
        post(MIR, notification("Mir Pay", "Оплата 200 ₽ · Кофе"), TIME + 10_000);

        assertEquals(3, take().length());
    }

    @Test
    public void ignoresNonBanksSummariesNonTransactionsAndRedacted() throws Exception {
        post("org.telegram.messenger", notification("Альфа-Банк", ALFA_TRANSFER), TIME);
        Notification summary = notification("Альфа-Банк", ALFA_TRANSFER);
        summary.flags |= Notification.FLAG_GROUP_SUMMARY;
        post(ALFA, summary, TIME);
        post(ALFA, notification("Альфа-Банк", "Код для перевода 570.00 RUR: 1234"), TIME);
        post(ALFA, notification("Альфа-Банк", "Perevod отклонён: 570.00 RUR"), TIME);
        post(ALFA, notification("Альфа-Банк", "Списание со счёта 4*7854. Баланс 570.00 RUR"), TIME);
        post(ALFA, notification("Альфа-Банк", "Perevod 570.00 RURXYZ"), TIME);
        post(ALFA, notification("Альфа-Банк", "Megaperevod 570.00 RUR"), TIME);
        post(ALFA, notification("…", ""), TIME + 50);
        assertTrue(BankListener.isRedacted("…", ""));
        assertEquals(0, take().length());
    }

    @Test
    public void disabledImportDoesNotCollectAndPurgesOldData() throws Exception {
        BankPrefs.setSuggestOn(listener, false);
        listener.onNotificationPosted(new StatusBarNotification(
                ALFA, ALFA, 1, null, 0, 0, 0, notification("Альфа-Банк", ALFA_TRANSFER), Process.myUserHandle(), TIME));
        assertEquals(0, take().length());
        assertEquals(0, new JSONArray(BankListener.diagnostics(listener)).length());

        BankPrefs.setSuggestOn(listener, true);
        BankListener.add(listener, ALFA, "Альфа-Банк", "Покупка 100 ₽ в Магнит", TIME);
        assertEquals(1, new JSONArray(BankListener.take(listener)).length());

        BankPrefs.setSuggestOn(listener, false);
        BankListener.purgeWhenDisabled(listener);
        assertEquals(0, take().length());
        assertFalse(BankPrefs.suggestOn(listener));
    }

    @Test
    public void offerTakeRemovesWithoutRawText() throws Exception {
        post(ALFA, notification("Альфа", "Покупка 120 ₽ в Дикси"), TIME);
        JSONArray q = new JSONArray(BankOffers.list(listener).toString());
        assertEquals(1, q.length());
        String id = q.getJSONObject(0).getString("id");
        JSONObject got = BankOffers.take(listener, id);
        assertEquals(120, got.getDouble("amt"), 0.001);
        assertFalse(got.has("text") && got.getString("text").length() > 0);
        assertEquals(0, BankOffers.list(listener).length());
    }

    private Notification notification(String title, String text) {
        return new Notification.Builder(listener, "test")
                .setContentTitle(title)
                .setContentText(text)
                .build();
    }

    private void post(String pkg, Notification notification, long time) {
        listener.processNotification(new StatusBarNotification(
                pkg, pkg, 1, null, 0, 0, 0, notification, Process.myUserHandle(), time));
    }

    private JSONArray take() throws Exception {
        return new JSONArray(BankListener.take(listener));
    }
}
