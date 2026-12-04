# Универсальные доходы, отпуска и автопополнение

**Этап 0 принят.** Этапы 1–2 и расчётное ядро отпусков — в main (1.0.62).  
**Этап 3 UX** — интеграция вкладки отпусков (см. `STAGE3-CALC-REPORT.md`, скрины `vac-prod-*.png`).  
Без merge / APK / деплоя до приёмки.

## Документы

| Файл | Содержание |
|---|---|
| [`STAGE0-DESIGN.md`](./STAGE0-DESIGN.md) | Архитектура, очерёдность, §8 этап 2, сценарии A/B/C |
| [`preview.html`](./preview.html) | Превью Платежи / Доходы / Отпуска |
| [`preview-autofill.html`](./preview-autofill.html) | Превью автопополнения (этап 2) |
| [`preview-vacations.html`](./preview-vacations.html) | **Этап 3 UX** — вкладка / добавление / подбор / детализация |
| [`capture-vacations.mjs`](./capture-vacations.mjs) | Скриншоты `vac-ux-*.png` |
| [`screens/`](./screens/) | Скриншоты превью |

HTML превью автономны (без локального сервера; шрифт Onest — с сети).

## Реализация этапа 1

Код в корневом `index.html` + тесты `tests/universal-income-stage1.spec.js`.
