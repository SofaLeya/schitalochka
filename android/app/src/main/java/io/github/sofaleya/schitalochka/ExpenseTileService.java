package io.github.sofaleya.schitalochka;

import android.app.PendingIntent;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/**
 * Плитка Quick Settings «Новая трата».
 * Работает без доступа к уведомлениям банка, в том числе при закрытом приложении.
 */
public class ExpenseTileService extends TileService {
    static final String TILE_QUERY = "new=e&focus=1";
    static final int TILE_ICON_RES = R.drawable.ic_qs_fluff;

    @Override
    public void onTileAdded() {
        applyTileIcon();
    }

    @Override
    public void onStartListening() {
        applyTileIcon();
    }

    private void applyTileIcon() {
        Tile tile = getQsTile();
        if (tile == null) return;
        tile.setLabel(getString(R.string.tile_new_expense));
        // Bitmap каждый раз — OnePlus кэширует resource-icon и не подхватывает смену drawable.
        tile.setIcon(buildTileIconBitmap());
        tile.setState(Tile.STATE_INACTIVE);
        tile.updateTile();
    }

    Icon buildTileIconBitmap() {
        Drawable src = getResources().getDrawable(TILE_ICON_RES, getTheme());
        // 48dp растр: тонкий контур не мылится; масштаб 1:1 — без «крокодильего» zoom.
        int px = Math.max(48, Math.round(48f * getResources().getDisplayMetrics().density));
        Bitmap bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        src.setBounds(0, 0, px, px);
        src.draw(canvas);
        return Icon.createWithBitmap(bmp);
    }

    @Override
    public void onClick() {
        Intent i = new Intent(this, MainActivity.class);
        i.setAction(Intent.ACTION_VIEW);
        i.setData(Uri.parse(MainActivity.START_URL + "?" + TILE_QUERY));
        i.putExtra(MainActivity.EXTRA_FOCUS_AMT, true);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);

        if (Build.VERSION.SDK_INT >= 34) {
            PendingIntent pi = PendingIntent.getActivity(
                    this, 91, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            startActivityAndCollapse(pi);
        } else {
            startActivityAndCollapse(i);
        }
    }
}
