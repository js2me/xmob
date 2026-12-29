# Интерактивные примеры {#live-examples}

Отметьте два файла. Счётчик покажет **Осталось: 3**. Нажмите **Только непроверенные**, и в списке останутся эти три файла. Попробуйте повторить это на вкладке Solid. При переключении вкладок или нажатии **Сбросить** все отметки снимаются.

<script setup>
import Examples from '../components/Examples.vue'
import ReactTables from '../components/ReactTables.vue'
</script>

<Examples />

## Общий JSX для React и Solid {#file-review}

Обе версии используют один [JSX-файл](../examples/file-list.tsx) и одни и те же [модели](../examples/review.ts). Различается только код запуска.

Все экземпляры `Row` получают [один экземпляр `ReviewedFiles`](scopes.md#dependency-injection) от родительской модели `Review`. При фильтрации `Row` может размонтироваться, а состояние сервиса сохранится.

::: code-group

<<< ../../examples/file-list.tsx [Общее представление]

<<< ../../examples/review.ts [Модели]

<<< ../../examples/locale.ts [Язык]

<<< ../../examples/react/main.tsx [Запуск React]

<<< ../../examples/solid/main.tsx [Запуск Solid]

:::

Для локального запуска используйте `pnpm dev:react` или `pnpm dev:solid`. Обновление пропсов и доступ к родительской модели описаны в разделе [«Модели компонентов»](models.md).

<div id="connect-a-microfrontend"></div>

## Состояние модуля после переподключения {#connect-a-module}

На вкладке **Модули** один раз нажмите **Проверить следующий файл**. Поставьте галочку **Подключить панель прогресса**.

Ещё дважды нажмите **Проверить следующий файл**, затем отключите и снова подключите модуль. Общее значение останется равным 3. У нового экземпляра `Progress` отсчёт начнётся с 0.

::: code-group

<<< ../../examples/modules/main.ts [Приложение]

<<< ../../examples/modules/progress.ts [Панель]

<<< ../../examples/modules/contracts.ts [Токены]

<<< ../../examples/locale.ts [Язык]

:::

Команда `pnpm dev:modules` запускает [приложение](../examples/modules/main.ts) и [модуль](../examples/modules/progress.ts) локально. Об отмене загрузки и очистке читайте в разделе [о модулях](modules.md).

## React и 10 000 строк — MobX 7 и xmob {#react-table}

Подвигайте ползунок и переключитесь между **MobX 7** и **xmob**. При каждом изменении `threshold` график заново обходит 60 коллекций `ObservableMap` по 10 000 записей. Это 600 000 чтений за одно обновление.

<ReactTables />

Выберите **Table** и измените значение в ячейке. У каждого `Row` свой `observer`. Таблица хранит 10 000 записей в памяти и отображает только видимые строки и до шести дополнительных с каждой стороны. При смене библиотеки данные сбрасываются.

Добавьте строку через **Insert at start** или **Insert at end**. Чтобы переместить её, потяните за ⠿ или нажмите ↑ или ↓.

::: code-group

<<< ../../examples/react-table/mobx.tsx [MobX 7]

<<< ../../examples/react-table/xmob.tsx [xmob]

<<< ../../examples/react-table/stock.tsx [stock.tsx]

<<< ../../examples/react-table/table.tsx [table.tsx]

:::
