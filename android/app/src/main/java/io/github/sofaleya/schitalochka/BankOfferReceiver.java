package io.github.sofaleya.schitalochka;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** «Пропустить» из уведомления о трате — без открытия приложения. */
public class BankOfferReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String id = intent.getStringExtra(BankOfferNotifier.EXTRA_ID);
        if (BankOfferNotifier.ACTION_SKIP.equals(intent.getAction()) && id != null) {
            BankOffers.skip(context, id);
        }
    }
}
