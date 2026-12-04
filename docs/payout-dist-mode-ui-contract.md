# Контракт UI: режим раскладки конкретной выплаты

Для Кодекса. Ядро уже в `index.html`. Финальный CSS/редизайн не задаётся.

## Проблема

При постоянном «Всё в копилки» нельзя удобно оставить остаток **этой** выплаты на жизнь, не меняя настройки дня/источника. Кнопка «По плану» не должна подставлять увеличенные (с излишком) суммы как обязательства.

## Модель

Приоритет prefs без изменений: **occ → src → day → legacy `payAllSave`**.

Переопределение режима пишется только в:

```js
S.payoutPrefs['occ:' + prefKey] = { mode: 'part' | 'all', allRest?: 'rules' | accId }
```

- `prefKey` = `payKey(row)` / `occKey` дохода, иначе `rulePayKey(day, ym)` (`day:N|YYYY-MM`).
- **Не** вызывать `setPayoutPref(dayPrefKey|srcPrefKey, …)` из окна раскладки.
- Отмена/`closeSheet` — без записи режима.
- Подтверждение `poDo` — единственная точка сохранения override.

## Режимы в окне

| UI | `mode` | Суммы | Остаток `inc − Σ` |
|----|--------|-------|-------------------|
| По плану, остаток на жизнь | `part` | базовые правила (`data-base`) | на жизнь |
| Всё в копилки | `all` | база + добровольный излишек (`poReplanAllSave` / rest-строка) | 0 при полной раскладке |

Переключение (`poDistMode` / `__schPayoutDist.mode`) сразу пересчитывает поля и `#po_tot`.

При `poDo`: если в UI был `all`, но `inc − Σ` > 0.5 (ручной остаток или «Уложиться»), в occ пишется `mode:'part'` (+ `surplusPolicy:'life'`), чтобы прогноз/earmark/praise не резервировали остаток повторно.

## Обязательства vs излишек

- `data-base` — обязательство по правилу.
- Излишек сверх `Σ data-base` — добровольный; отказ **не** недостача и **не** `S.carry`.
- Недостача / перенос: только `base − paid` по правилам (и carry-строкам), не по `data-plan` с излишком.
- «По плану» (`poFill('plan')`) заполняет **базу**; при `mode=all` затем снова раскидывает излишек.
- `poReplanAllSave`: излишек = `inc − carry − Σ base − уже разданный излишек` (done сверх base / rest). Без повторной раздачи.
- Явный выбор «По плану, остаток на жизнь» в окне пишет `surplusPolicy:'life'` в session/occ — это важнее постоянной `surplusPolicy:'rules'` у дня/источника.
- Перевод излишка в отдельную копилку: `allSaveRest:1` на entry; при повторном открытии строка rest восстанавливается с галочкой.

## Согласование с ядром

`plannedItems` / life / forecast / `allSaveExtraDue` / earmark / praise читают `resolvePayoutPref(day, sourceId, payKey).mode === 'all'`, а не сырой `payAllSave(day)` в обход occ.

Следующие выплаты (другой `occKey` / другой месяц) не наследуют override.

## Поведение окна

1. Не дублировать строки с `data-done` (уже переведённое).
2. Не менять подтверждённую сумму дохода (`type:'i'`) из `po_inc`.
3. Повторное открытие (`editP` / `applyP`): режим и суммы из prefs + фактических переводов.
4. Мультивалютность / migrate / **sync (`merge3`)** — `S.payoutPrefs` целиком; occ-ключи не должны теряться при склейке.

## API для проверок

```js
__schPayoutDist.open(day, ym, edit?, occKey?)
__schPayoutDist.mode('part'|'all')  // → state
__schPayoutDist.fill('plan'|'fit'|…)
__schPayoutDist.state()   // { allSave, mode, prefKey, occKey, day, ym }
__schPayoutDist.totals() // { inc, sum, base, life, shortVisible, carryCount }
```

## UI (минимум, без редизайна)

- Сегмент в листе `po`: «По плану, остаток на жизнь» / «Всё в копилки» (классы как у существующих `.seg`).
- Подсказка: только эта выплата; отмена без сохранения.
- Кнопки `data-a`: без новых action-имён для режима (onclick `poDistMode`); подтверждение по-прежнему `poDo`.
