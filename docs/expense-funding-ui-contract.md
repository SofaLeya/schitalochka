# Контракт UI: одна покупка с нескольких счетов

Для Кодекса. Финансовое ядро уже в `index.html`. Этот документ — API черновика формы и правила хранения. Финальный CSS/редизайн формы здесь не задаётся.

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

- `amt` — сумма покупки в основной валюте (как в аналитике/истории).
- `funding[0].acc === acc`.
- Σ `funding[].amt` === `amt` (в копейках).
- `nat`/`cur` — списание в валюте счёта; для FX см. существующий `entryFx` / `repairFundingParts`.
- Без `funding` — старый формат (один счёт). Обратная совместимость обязательна.
- Не использовать `split` / ожидаемый возврат для этой задачи.

## Черновик формы (`sh.d`)

| Поле | Смысл |
|------|--------|
| `acc` | Основной источник (остаток суммы считается автоматически, если заданы явные суммы остальных) |
| `fundingAccounts: string[]` | Доп. счета/копилки, без дублей и без `acc` |
| `fundingAmounts: { [accId]: number }` | Явные суммы в **валюте ввода** записи; ключ может быть и у основного |
| `fundingOpen` | UI-флаг списка «добавить источник» |

`fundingSetAmount(d, accId, amt)` / `window.__schExpenseFunding.setAmount` — выставить/сбросить явную сумму.

## API ядра (уже на `window`)

```js
__schExpenseFunding.plan(draft, total, oldEntry)
// → { parts, missing, chosen, primary, primaryRemainder, errors }

__schExpenseFunding.validate(draft, total, oldEntry)
// → { ok, errors, plan }

__schExpenseFunding.available(account, oldEntry, date)
__schExpenseFunding.accounts()
__schExpenseFunding.validEntry(entry) // validFunding
```

Правила:

1. Нехватка остатка → `missing > 0` или текст в `errors` — сохранение блокируется.
2. Дубль счёта, нулевая/отрицательная сумма, архив, нет курса FX → `errors`.
3. Списание атомарно: одна запись; каждый источник уменьшает только свой `accBalN` через `expenseDebit` / `natOf`. Копилка не списывает карту повторно.
4. В дневной бюджет/`lifeNet`/`cashPlanSpent` входит только доля с `isLive` счетов.
5. Редактирование/удаление восстанавливает остатки за счёт пересчёта баланса по entries (отдельных reverse-проводок нет).
6. Синхронизация/бэкап: поле `funding` уже в `ydPack` / migrate; невалидное режется в `migrate`.

## Ожидаемое поведение UI (минимально)

- Показать строки источников и «останется на основном: …» (`primaryRemainder`).
- Поля сумм доп. источников → `setAmount`; основной можно не вводить.
- Кнопки «добавить источник» / «сбросить» уже есть (`fundingAdd` / `fundingReset`); при редизайне сохранить `data-a`.
- Не смешивать с раскладкой чека по категориям (`parts`) в одной записи.

## Пример

Покупка 5000, карта 2000, копилка «Бьюти» 3000:

```js
d.acc = 'main';
d.fundingAccounts = ['beauty'];
d.fundingAmounts = { beauty: 3000 }; // main → remainder 2000
__schExpenseFunding.validate(d, 5000, null)
```
