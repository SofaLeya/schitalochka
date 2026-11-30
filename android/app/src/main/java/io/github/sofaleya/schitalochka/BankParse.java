package io.github.sofaleya.schitalochka;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Разбор текста банковского / Mir Pay уведомления.
 * Совпадает по смыслу с bankParse() в index.html: отличает покупку, поступление,
 * возврат и перевод; не угадывает сумму, если её нет в тексте.
 */
final class BankParse {
    private static final int FLAGS = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
    private static final Pattern NON_TX = Pattern.compile(
            "(?<![\\p{L}\\p{N}_])(?:код (?:для|подтверждения)|код из смс|"
                    + "отклон[её]н[ао]?|не (?:выполнен[ао]?|прош[её]л|прошла|удалось)|"
                    + "недостаточно средств|лимит на перевод|"
                    + "реклам\\p{L}*|подключ(?:и|ите)\\p{L}*|специальн\\p{L}*\\s+предложен\\p{L}*|"
                    + "кэшбэк за подписк\\p{L}*|напомин\\p{L}*)", FLAGS);
    private static final Pattern MONEY = Pattern.compile(
            "([+\\-−]?)(\\d[\\d ]*(?:[.,]\\d{1,2})?) *(?:₽|(?:руб(?:лей|ля|ль)?|RU[BR])(?![\\p{L}\\p{N}_])|р\\.)", FLAGS);
    private static final Pattern KIND = Pattern.compile(
            "(?<![\\p{L}\\p{N}_])(?:(зачисл|поступ|пополн|возврат|вернули|кэшбэк|"
                    + "(?:zachislenie|postuplenie|popolnenie|vozvrat|cashback)(?![\\p{L}\\p{N}_])|"
                    + "(?:входящий|vhodyashchiy|vkhodyashchiy) (?:перевод|perevod)(?![\\p{L}\\p{N}_]))|"
                    + "покупк|оплат|списан|снятие|плат[её]ж|"
                    + "(?:pokupka|oplata|spisanie|snyatie|platezh)(?![\\p{L}\\p{N}_])|"
                    + "(?:исходящий|ishodyashchiy|iskhodyashchiy) (?:перевод|perevod)(?![\\p{L}\\p{N}_]))", FLAGS);
    private static final Pattern TRANSFER = Pattern.compile(
            "(?<![\\p{L}\\p{N}_])(?:перевод|perevod)(?![\\p{L}\\p{N}_])", FLAGS);
    private static final Pattern PURCHASE = Pattern.compile(
            "(?<![\\p{L}\\p{N}_])(?:покупк|оплат|списан|снятие|плат[её]ж|"
                    + "(?:pokupka|oplata|spisanie|snyatie|platezh)(?![\\p{L}\\p{N}_]))", FLAGS);
    private static final Pattern REFUND = Pattern.compile(
            "(?<![\\p{L}\\p{N}_])(?:возврат|вернули|vozvrat(?![\\p{L}\\p{N}_]))", FLAGS);
    private static final Pattern FROM = Pattern.compile("^ *(?:от|ot)(?![\\p{L}\\p{N}_])", FLAGS);
    private static final Pattern NOTE_IN = Pattern.compile(
            "(?:покупка|оплата)[^,.\\n]*?(?:в|у)\\s+([^,.\\n;]{2,40})", FLAGS);
    private static final Pattern NOTE_AFTER = Pattern.compile(
            "₽[,.]?\\s+([A-ZА-ЯЁ0-9][^,.\\n;]{2,40})");
    private static final Pattern NOTE_MIR = Pattern.compile(
            "(?:·|•|—|-|в)\\s*([A-ZА-ЯЁ0-9][^,.\\n;]{2,40})", FLAGS);

    /** Результат разбора. kind: buy | income | refund | transfer_out | transfer_in */
    static final class Result {
        final double amt;
        final String type; // e | i
        final boolean refund;
        final boolean transfer;
        final boolean purchase; // покупка/оплата/списание (не перевод)
        final String note;
        final String kind;

        Result(double amt, String type, boolean refund, boolean transfer, boolean purchase, String note, String kind) {
            this.amt = amt;
            this.type = type;
            this.refund = refund;
            this.transfer = transfer;
            this.purchase = purchase;
            this.note = note;
            this.kind = kind;
        }
    }

    private BankParse() {}

    static Result parse(String raw) {
        if (raw == null) return null;
        String t = raw.replace('\u00a0', ' ').replace('\u202f', ' ');
        String op = t.replaceAll("\\s+", " ").trim();
        if (op.isEmpty()) return null;
        if (NON_TX.matcher(op).find()) return null;

        op = cutBalance(op);

        Matcher m = MONEY.matcher(op);
        if (!m.find()) return null;
        double amt;
        try {
            amt = Double.parseDouble(m.group(2).replace(" ", "").replace(',', '.'));
        } catch (NumberFormatException e) {
            return null;
        }
        if (!(amt > 0)) return null;
        String sign = m.group(1) == null ? "" : m.group(1);

        Matcher kind = KIND.matcher(op);
        boolean kindFound = kind.find();
        Matcher transfer = TRANSFER.matcher(op);
        boolean transferFound = transfer.find();
        if (!kindFound && !transferFound) return null;

        boolean refund = REFUND.matcher(op).find();
        boolean purchase = PURCHASE.matcher(op).find();
        boolean inc = refund;
        if (kindFound && kind.group(1) != null) inc = true;

        if (!kindFound && transferFound) {
            int ti = transfer.start();
            int mi = m.start();
            String afterTransfer = op.substring(ti + transfer.group().length());
            String afterMoney = op.substring(mi + m.group().length());
            inc = "+".equals(sign) || (sign.isEmpty() && (FROM.matcher(afterTransfer).find()
                    || (ti < mi && FROM.matcher(afterMoney).find())));
        } else if (kindFound && kind.group(1) == null && !refund) {
            inc = false;
        }

        boolean isTransfer = transferFound && !purchase && !refund;
        String type = (inc || refund) ? "i" : "e";
        String k;
        if (refund) k = "refund";
        else if (isTransfer) k = type.equals("i") ? "transfer_in" : "transfer_out";
        else if (type.equals("i")) k = "income";
        else k = "buy";

        String note = extractNote(t);
        return new Result(Math.round(amt * 100.0) / 100.0, type, refund, isTransfer, purchase && type.equals("e"), note, k);
    }

    /** Предлагать системное уведомление «Записать трату?» только для покупок/списаний. */
    static boolean shouldOfferExpense(Result r) {
        return r != null && "e".equals(r.type) && !r.refund && (r.purchase || "buy".equals(r.kind));
    }

    private static String cutBalance(String op) {
        Matcher bal = Pattern.compile("(^|[^а-яёa-z0-9_])(?:баланс|доступно|остаток|balans|dostupno|ostatok)(?![а-яёa-z0-9_])", FLAGS).matcher(op);
        if (!bal.find()) return op;
        return op.substring(0, bal.start() + bal.group(1).length());
    }

    private static String extractNote(String t) {
        Matcher nm = NOTE_IN.matcher(t);
        if (nm.find()) return cleanNote(nm.group(1));
        nm = NOTE_AFTER.matcher(t);
        if (nm.find()) return cleanNote(nm.group(1));
        nm = NOTE_MIR.matcher(t);
        if (nm.find()) return cleanNote(nm.group(1));
        return "";
    }

    private static String cleanNote(String s) {
        return s.replaceAll("(?i)\\s*(баланс|доступно|остаток).*$", "").trim();
    }

    /** Короткое имя категории для подписи уведомления (без полного словаря JS). */
    static String guessCatLabel(String note) {
        String n = note == null ? "" : note.toLowerCase(Locale.ROOT);
        if (n.isEmpty()) return "";
        if (n.contains("пятёр") || n.contains("пятер") || n.contains("перекрёст") || n.contains("перекрест")
                || n.contains("магнит") || nContains(n, "лента") || n.contains("вкусвилл") || n.contains("ашан")
                || n.contains("дикси") || n.contains("чижик") || n.contains("продукты")) return "Продукты";
        if (n.contains("яндекс") && (n.contains("еда") || n.contains("лавк"))) return "Кафе и доставка";
        if (n.contains("макд") || n.contains("kfc") || n.contains("додо") || n.contains("бургер")
                || n.contains("кофе") || n.contains("starbucks") || n.contains("кафе")) return "Кафе и доставка";
        if (n.contains("такси") || n.contains("uber") || n.contains("ситимобил") || n.contains("яндекс go")) return "Такси и каршеринг";
        if (n.contains("метро") || nContains(n, "транспорт") || n.contains("парковк")) return "Транспорт";
        if (n.contains("аптек") || n.contains("ригла") || n.contains("горздрав")) return "Аптека";
        if (n.contains("ozon") || n.contains("озон") || n.contains("wildberries") || n.contains("вайлд") || n.contains("wb ")) return "Прочее";
        return "";
    }

    private static boolean nContains(String n, String w) {
        return n.contains(w);
    }

    static String fingerprint(double amt, long time, String note) {
        long bucket = time / 120_000L;
        String n = note == null ? "" : note.toLowerCase(Locale.ROOT).replaceAll("[^a-zа-яё0-9]+", "");
        if (n.length() > 24) n = n.substring(0, 24);
        return Math.round(amt * 100) + "|" + bucket + "|" + n;
    }
}
