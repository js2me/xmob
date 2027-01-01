# Інтерактивні приклади {#live-examples}

<script setup>
import Examples from '../components/Examples.vue'
import ReactTables from '../components/ReactTables.vue'
</script>

## Чому позначки зберігаються після фільтрації? {#file-review}

Позначте `src/router.ts` і натисніть **Лише неперевірені**. Рядок зникне, але назва файлу залишиться в моделі. Вимкніть фільтр, щоб знову побачити позначку.

<Examples />

Усі екземпляри `Row` отримують [спільний екземпляр `ReviewedFiles`](scopes.md#dependency-injection) від батьківської моделі `Review`. Під час фільтрації `Row` може демонтуватися, а стан сервісу збережеться.

Версії для React і Solid використовують спільний [JSX](../examples/file-list.tsx) і ті самі [моделі](../examples/review.ts). Відрізняється лише код запуску. Якщо перемкнути вкладку або натиснути **Скинути**, список створюється заново.

:::: details Код списку для React і Solid

::: code-group

<<< ../../examples/file-list.tsx [Спільний JSX]

<<< ../../examples/review.ts [Моделі]

<<< ../../examples/locale.ts [Мова]

<<< ../../examples/react/main.tsx [Запуск React]

<<< ../../examples/solid/main.tsx [Запуск Solid]

:::

Для локального запуску використовуйте `pnpm dev:react` або `pnpm dev:solid`. Оновлення пропсів і доступ до батьківської моделі описано в розділі [«Моделі компонентів»](models.md).

::::

<div id="connect-a-microfrontend"></div>

## Який лічильник обнулиться після повторного підключення? {#connect-a-module}

Застосунок рахує всі натискання **+1**. Модуль рахує лише натискання після підключення.

Натисніть **+1**, потім **Підключити модуль** і ще раз **+1**. У застосунку буде `2`, у модулі — `1`. Відключіть модуль і підключіть його знову.

<Examples modules />

У застосунку залишилося `2`. Під час кожного підключення новий екземпляр `Progress` запам’ятовує показник лічильника застосунку в `startedAt`. Модуль віднімає це значення від загальної кількості натискань, тому починає з `0`.

:::: details Код застосунку й модуля

::: code-group

<<< ../../examples/modules/main.ts [Застосунок]

<<< ../../examples/modules/progress.ts [Модуль]

<<< ../../examples/modules/contracts.ts [Токени]

<<< ../../examples/modules/index.html [Розмітка]

<<< ../../examples/locale.ts [Мова]

:::

Команда `pnpm dev:modules` запускає [застосунок](../examples/modules/main.ts) і [модуль](../examples/modules/progress.ts) локально. Про скасування завантаження й очищення читайте в розділі [про модулі](modules.md).

::::

## React і 10 000 рядків — MobX 7 та xmob {#react-table}

Пересуньте повзунок і перемкніться між **MobX 7** та **xmob**. Після кожної зміни `threshold` графік знову обходить 60 колекцій `ObservableMap` по 10 000 записів. Це 600 000 читань за одне оновлення.

<ReactTables />

Виберіть **Table** та змініть значення в клітинці. Кожен `Row` має власний `observer`. Таблиця зберігає в пам’яті 10 000 записів і відображає лише видимі рядки та до шести додаткових з кожного боку. Під час зміни бібліотеки дані скидаються.

Додайте рядок через **Insert at start** або **Insert at end**. Щоб перемістити його, потягніть за ⠿ або натисніть ↑ чи ↓.

::: code-group

<<< ../../examples/react-table/mobx.tsx [MobX 7]

<<< ../../examples/react-table/xmob.tsx [xmob]

<<< ../../examples/react-table/stock.tsx [stock.tsx]

<<< ../../examples/react-table/table.tsx [table.tsx]

:::
