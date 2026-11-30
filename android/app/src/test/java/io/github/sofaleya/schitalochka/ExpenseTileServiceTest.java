package io.github.sofaleya.schitalochka;

import android.graphics.drawable.Drawable;
import android.service.quicksettings.Tile;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class ExpenseTileServiceTest {
    @Test
    public void tileServiceStarts() {
        ExpenseTileService svc = Robolectric.setupService(ExpenseTileService.class);
        assertNotNull(svc);
    }

    @Test
    public void tileIconDrawableExists() {
        Drawable wrap = RuntimeEnvironment.getApplication()
                .getResources()
                .getDrawable(R.drawable.ic_qs_expense, null);
        Drawable art = RuntimeEnvironment.getApplication()
                .getResources()
                .getDrawable(R.drawable.ic_qs_expense_art, null);
        assertNotNull(wrap);
        assertNotNull(art);
    }

    @Test
    public void onStartListeningSetsMonsterIcon() {
        ExpenseTileService svc = Robolectric.setupService(ExpenseTileService.class);
        svc.onStartListening();
        Tile tile = svc.getQsTile();
        assertNotNull(tile);
        assertEquals(
                RuntimeEnvironment.getApplication().getString(R.string.tile_new_expense),
                tile.getLabel().toString());
        assertNotNull(tile.getIcon());
        assertEquals(Tile.STATE_INACTIVE, tile.getState());
    }

    @Test
    public void buildTileIconReturnsBitmapIcon() {
        ExpenseTileService svc = Robolectric.setupService(ExpenseTileService.class);
        assertNotNull(svc.buildTileIcon());
        assertEquals(1.35f, ExpenseTileService.TILE_ICON_BITMAP_SCALE, 0.001f);
    }
}
