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
    /** Inset-wrapper: компенсирует поля OEM (OnePlus). */
    static final int TILE_ICON_RES = R.drawable.ic_qs_expense;
    /**
     * Доп. масштаб при растеризации в setIcon: на скрине OnePlus ink ≈68% радиуса круга,
     * у соседних плиток ≈92% → ×1.35.
     */
    static final float TILE_ICON_BITMAP_SCALE = 1.35f;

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
        tile.setIcon(buildTileIcon());
        tile.setState(Tile.STATE_INACTIVE);
        tile.updateTile();
    }

    /** Bitmap с увеличенным ink — шторка не кэширует resource id так же агрессивно. */
    Icon buildTileIcon() {
        Drawable src = getResources().getDrawable(R.drawable.ic_qs_expense_art, getTheme());
        int px = Math.round(24f * getResources().getDisplayMetrics().density);
        if (px < 24) px = 24;
        Bitmap bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        float s = TILE_ICON_BITMAP_SCALE;
        canvas.save();
        canvas.scale(s, s, px / 2f, px / 2f);
        src.setBounds(0, 0, px, px);
        src.draw(canvas);
        canvas.restore();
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
