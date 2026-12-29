# Інтерактивні приклади {#live-examples}

Позначте два файли. Лічильник покаже **Залишилося: 3**. Натисніть **Лише неперевірені**, і в списку залишаться ці три файли. Спробуйте те саме на вкладці Solid. Коли ви перемикаєте вкладки або натискаєте **Скинути**, усі позначки зникають.

<script setup>
import Examples from '../components/Examples.vue'
</script>

<Examples />

## Спільний JSX для React і Solid {#file-review}

Версії для React і Solid використовують спільний [JSX](../examples/file-list.tsx) і ті самі [моделі](../examples/review.ts). Відрізняється лише код запуску.

Усі екземпляри `Row` отримують [спільний екземпляр `ReviewedFiles`](scopes.md#dependency-injection) від батьківської моделі `Review`. Під час фільтрації `Row` може демонтуватися, а стан сервісу збережеться.

::: code-group

<<< ../../examples/file-list.tsx [Спільний JSX]

<<< ../../examples/review.ts [Моделі]

<<< ../../examples/locale.ts [Мова]

<<< ../../examples/react/main.tsx [Запуск React]

<<< ../../examples/solid/main.tsx [Запуск Solid]

:::

Для локального запуску використовуйте `pnpm dev:react` або `pnpm dev:solid`. Оновлення пропсів і доступ до батьківської моделі описано в розділі [«Моделі компонентів»](models.md).

<div id="connect-a-microfrontend"></div>

## Стан модуля після повторного підключення {#connect-a-module}

На вкладці **Модулі** один раз натисніть **Перевірити наступний файл**. Поставте позначку **Підключити панель прогресу**.

Ще двічі натисніть **Перевірити наступний файл**, потім відключіть модуль і підключіть його знову. Спільне значення залишиться рівним 3. Новий екземпляр `Progress` почне відлік з 0.

::: code-group

<<< ../../examples/modules/main.ts [Застосунок]

<<< ../../examples/modules/progress.ts [Панель]

<<< ../../examples/modules/contracts.ts [Токени]

<<< ../../examples/locale.ts [Мова]

:::

Команда `pnpm dev:modules` запускає [застосунок](../examples/modules/main.ts) і [модуль](../examples/modules/progress.ts) локально. Про скасування завантаження й очищення читайте в розділі [про модулі](modules.md).
