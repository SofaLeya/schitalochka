package io.github.sofaleya.schitalochka;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class BankParseTest {
    @Test
    public void parsesClassicPurchaseAndRefund() {
        BankParse.Result b1 = BankParse.parse("Покупка 369 ₽ в ПЯТЁРОЧКА. Баланс 15 279 ₽");
        assertNotNull(b1);
        assertEquals(369, b1.amt, 0.001);
        assertEquals("e", b1.type);
        assertTrue(BankParse.shouldOfferExpense(b1));
        assertEquals("ПЯТЁРОЧКА", b1.note);
        assertEquals("Продукты", BankParse.guessCatLabel(b1.note));

        BankParse.Result b2 = BankParse.parse("Зачисление 57 420,00 ₽ от ООО Рога. Доступно 70 000 ₽");
        assertNotNull(b2);
        assertEquals("i", b2.type);
        assertFalse(BankParse.shouldOfferExpense(b2));

        assertNull(BankParse.parse("Ваш код для входа 1234"));

        BankParse.Result b4 = BankParse.parse("Возврат 300 ₽ ОЗОН");
        assertNotNull(b4);
        assertTrue(b4.refund);
        assertEquals("i", b4.type);
        assertFalse(BankParse.shouldOfferExpense(b4));
    }

    @Test
    public void distinguishesTransfersAndMirPay() {
        assertEquals("e", BankParse.parse("Списание со счёта 4*7854. Perevod на 570.00 RUR").type);
        assertTrue(BankParse.shouldOfferExpense(BankParse.parse("Списание со счёта 4*7854. Perevod на 570.00 RUR")));

        BankParse.Result in = BankParse.parse("Perevod 570.00 RUR ot Анна");
        assertEquals("i", in.type);
        assertFalse(BankParse.shouldOfferExpense(in));

        BankParse.Result out = BankParse.parse("Perevod na 570.00 RUR");
        assertEquals("e", out.type);
        assertTrue(out.transfer);
        assertFalse(BankParse.shouldOfferExpense(out));

        BankParse.Result mir = BankParse.parse("Оплата 850 ₽ · Пятёрочка");
        assertNotNull(mir);
        assertEquals(850, mir.amt, 0.001);
        assertTrue(BankParse.shouldOfferExpense(mir));
    }

    @Test
    public void ignoresRejectedAndAds() {
        assertNull(BankParse.parse("Код для перевода 570.00 RUR: 1234"));
        assertNull(BankParse.parse("Perevod отклонён: 570.00 RUR"));
        assertNull(BankParse.parse("Лимит на перевод 570.00 RUR"));
        assertNull(BankParse.parse("Специальное предложение: кэшбэк 100 ₽"));
    }

    @Test
    public void fingerprintDedupsAcrossPackages() {
        String a = BankParse.fingerprint(850, 1_800_000_000_000L, "Пятёрочка");
        String b = BankParse.fingerprint(850, 1_800_000_000_000L + 30_000, "пятёрочка");
        assertEquals(a, b);
    }
}
