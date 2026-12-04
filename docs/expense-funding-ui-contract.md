# Контракт UI: одна покупка с нескольких счетов

Для Кодекса. Финансовое ядро уже в `index.html`. Финальный CSS/редизайн формы здесь не задаётся.

## Модель записи

Одна операция `type:'e'`:

```js
{
  id, type:'e', amt, cat, date, note, acc, // acc = первый источник
  funding: [
    { acc:'main', amt:2000, nat:2000, cur:'RUB' },
    { acc:'beauty', amt:3000, nat:3000, cur:'RUB' }
  ]
}
```

- `amt` — сумма покупки в **основной валюте** (как в аналитике/истории).
- `funding[0].acc === acc`.
- Σ `funding[].amt` === `amt` (в копейках).
- `nat`/`cur` — списание в валюте счёта; FX через `entryFx` / `repairFundingParts`.
- Без `funding` — старый формат. Обратная совместимость обязательна.
- Не использовать `split` / ожидаемый возврат.

## Черновик формы (`sh.d`)

| Поле | Смысл |
|------|--------|
| `acc` | Основной источник |
| `fundingAccounts: string[]` | Доп. счета/копилки, без дублей и без `acc` |
| `fundingAmounts: { [accId]: number }` | Явные суммы в **валюте ввода** записи (`entCur` / поле суммы). Ключ может быть и у основного |
| `fundingOpen` | UI-флаг списка «добавить источник» |

Режимы:

1. **Авто** — нет `fundingAmounts`: greedy-добор по доступным остаткам (как раньше при нехватке).
2. **Ручной** — есть `fundingAmounts`: списываются только указанные суммы; доп. счёт без суммы **не** трогаем; явные суммы **не** обрезаются молча (ошибка в `errors`, если не хватает или сумма больше покупки). Остаток покупки — на основной (`primaryRemainder`).

`fundingSetAmount(d, accId, amt)` / `__schExpenseFunding.setAmount` — выставить/сбросить (`null`/'' снимает ключ).

## API

```js
__schExpenseFunding.plan(draft, total, oldEntry)
// → {
//   parts, missing, chosen, primary, errors, manual,
//   primaryRemainder,      // число в ОСНОВНОЙ валюте (как parts[].amt)
//   primaryRemainderCur    // код основной валюты, обычно baseCur()
// }

__schExpenseFunding.validate(draft, total, oldEntry) // → { ok, errors, plan }
__schExpenseFunding.available(account, oldEntry, date)
__schExpenseFunding.accounts()
__schExpenseFunding.validEntry(entry)
```

Правила:

1. Нехватка / дубль / архив / нет курса / нулевая или отрицательная явная сумма → `errors`, сохранение блокируется.
2. Ручной режим: превышение суммы покупки явными долями → ошибка, без тихой обрезки.
3. Атомарно одна запись; каждый источник уменьшает только свой счёт.
4. В дневной бюджет входит только доля `isLive`.
5. Редактирование/удаление — пересчёт балансов по entries.
6. Бэкап/migrate: поле `funding` уже поддерживается.

## UI (минимум)

- Строки источников; для остатка основного показывать `primaryRemainder` + символ `primaryRemainderCur` (не валюту ввода при FX).
- Поля сумм доп. источников → `setAmount`.
- Сохранить `data-a`: `fundingAdd` / `fundingReset` / `fundingFree` / `fundingOpen`.
- Не смешивать с раскладкой чека по категориям (`parts`) в одной записи.

## Пример

Покупка 5000 (ввод в RUB = база), карта + «Бьюти» 3000:

```js
d.acc = 'main';
d.fundingAccounts = ['beauty'];
d.fundingAmounts = { beauty: 3000 }; // main → primaryRemainder 2000 (RUB)
__schExpenseFunding.validate(d, 5000, null)
```
