# Интерактивные примеры {#live-examples}

Отметьте два файла. Счётчик покажет **Осталось: 3**. Нажмите **Только непроверенные**, и в списке останутся эти три файла. Попробуйте повторить это на вкладке Solid. При переключении вкладок или нажатии **Сбросить** все отметки снимаются.

<script setup>
import Examples from '../components/Examples.vue'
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
