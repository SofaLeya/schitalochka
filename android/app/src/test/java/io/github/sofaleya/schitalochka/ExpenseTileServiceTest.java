package io.github.sofaleya.schitalochka;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

import static org.junit.Assert.assertNotNull;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class ExpenseTileServiceTest {
    @Test
    public void tileServiceStarts() {
        ExpenseTileService svc = Robolectric.setupService(ExpenseTileService.class);
        assertNotNull(svc);
    }
}
