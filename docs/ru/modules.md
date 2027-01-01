# Подключение и отключение модулей {#modular-architecture}

Функция `createModule()` управляет подключением плагинов, фоновых задач и [микрофронтендов](#microfrontends). У каждого подключения свой инжектор. При отключении xmob освобождает его сервисы и останавливает подписки.

## Подключение локального плагина {#connect-a-local-plugin}

Плагин `review-log` выводит в консоль число проверенных файлов. Для него не нужны интерфейс и отдельная сборка.

```ts
import { autorun, observable } from '@xmob/core';
import { createModule } from '@xmob/core/modules';

const reviewed = observable.box(0);
const modules = createModule();
const log = modules.connect('review-log', () => ({
  mount() {
    autorun(() => console.log(reviewed.get()));
  },
}));

await log.ready; // 0
reviewed.set(1); // 1
log.disconnect();
reviewed.set(2); // В консоли ничего не появится.
modules.destroy();
```

Вызов `log.disconnect()` закрывает [инжектор](di.md) модуля и останавливает [подписку](reactions.md), которую создал `mount`. После `reviewed.set(2)` счётчик равен `2`, но плагин уже не выводит его значение.

## Ленивая загрузка модуля {#load-a-feature-on-demand}

Чтобы загрузить модуль только при первом открытии раздела, вызовите `import()` в функции загрузки `ModuleLoader`. Она может вернуть модуль или промис с ним. Из модуля экспортируйте `mount` и при необходимости локальные `providers`.

В [примере с двумя счётчиками](examples.md#connect-a-module) можно отключить и снова подключить модуль. Для локального запуска выполните `pnpm dev:modules`.

### Подключение модуля из приложения {#connect-from-the-host}

Чтобы приложение и модуль получали один экземпляр `Workspace`, используйте сам класс как токен. В пределах одной сборки достаточно импортировать его из одного файла.

```ts
// workspace.ts
export class Workspace {
  name = 'project-a';
}
```

```ts
// host.ts
import { createInjector } from '@xmob/core';
import { createModule } from '@xmob/core/modules';
import { Workspace } from './workspace.js';

const root = createInjector([Workspace]);
const modules = createModule(root);

export function openReview() {
  return modules.connect('review', () => import('./review.js')).ready;
}

export function closeReview() {
  modules.disconnect('review');
}

export function shutdown() {
  root.destroy();
}
```

<div id="mount-the-remote"></div>

### Локальные провайдеры модуля {#mount-the-module}

Вызов `openReview()` загружает модуль `review`, который регистрирует сервис `Review` и выводит на страницу `project-a`. Вызов `closeReview()` удаляет элемент со страницы и освобождает `Review`. При следующем подключении модуль получит новый `Review` и прежний `Workspace`.

```ts
// review.ts
import { inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { Workspace } from './workspace.js';

class Review {
  workspace = inject.get(Workspace);
}

export const providers = [Review];

export function mount({ onDestroy }: ModuleContext) {
  const view = document.createElement('section');
  view.textContent = inject.get(Review).workspace.name;
  document.body.append(view);
  onDestroy(() => view.remove());
}
```

Чтобы привязать время жизни модуля к маршруту, подключите его в [`afterOpen`](routing.md#load-data-or-connect-a-module) и верните `connection.disconnect`. Модуль может [использовать кеш запросов приложения](queries.md#choose-the-cache-lifetime) или зарегистрировать свой клиент.

## Готовность подключения и отмена загрузки {#readiness-and-cancellation}

`connect(id, load, providers?)` сразу возвращает `ModuleConnection`. Пока модуль загружается или работает, повторный вызов с тем же `id` вернёт то же подключение. Чтобы загрузить новую версию, сначала отключите прежнюю.

У каждого подключения свой инжектор. Сначала xmob регистрирует провайдеры из третьего аргумента `connect`, а после загрузки — `providers` модуля. Если токен совпадает, модуль может заменить провайдер приложения, пока тот ещё не вернул значение.

Если вызвать `connection.injector.get(Token)` во время загрузки и получить значение от провайдера приложения, попытка заменить его вызовет [ошибку xmob 9](errors/9.md). Модуль не запустится, а `await connection.ready` выбросит исключение.

Чтобы узнать, запустился ли модуль, дождитесь `connection.ready`.

- Если `await connection.ready` вернул `true`, модуль готов. Получить его сервис можно через `connection.injector.get(Token)`.
- Если отключить модуль во время `import()`, загрузчик получит сигнал отмены через `AbortSignal`. Даже если файл загрузится, xmob пропустит `mount`, а `await connection.ready` вернёт `false`.
- Если загрузка или запуск завершились ошибкой, xmob освободит ресурсы, а `await connection.ready` выбросит исключение. После этого модуль можно подключить снова с тем же `id`.

После `await` в асинхронном `mount` проверьте `signal.aborted`, прежде чем менять интерфейс. При создании ресурса зарегистрируйте функцию очистки через `onDestroy`. Её также можно вернуть из `mount` напрямую или через промис. Если модуль уже отключён, xmob сразу вызовет функцию очистки.

Чтобы закрыть одно подключение, вызовите `disconnect(id)` или `connection.disconnect()`. Метод `modules.destroy()` отключает все модули и сохраняет родительский инжектор. Закрытие родителя тоже отключает все модули.

## Монтирование React-компонента {#attach-a-component}

Переименуйте `review.ts` в `review.tsx` и замените содержимое файла кодом ниже. Добавьте `<div id="review"></div>` на страницу приложения. Вызовите `component` внутри `mount` и передайте [родительский инжектор](models.md#component-options) подключения.

```tsx
import { component, inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';
import { Workspace } from './workspace.js';

export function mount({ injector }: ModuleContext) {
  class Panel {
    workspace = inject.get(Workspace);
  }

  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>, { injector });
  const root = createRoot(document.getElementById('review')!);
  root.render(<Page />);
  return () => root.unmount();
}
```

## Микрофронтенды {#microfrontends}

Модуль, который вы развёртываете отдельно, тоже экспортирует `mount` и подключается через `connect`. Для загрузки подойдёт Module Federation или собственный реестр. Приложение выбирает URL, управляет кешем и повторяет попытки загрузки.

### Общий сервис в независимых сборках {#independent-bundles}

Если у приложения и модуля свои копии класса `Workspace`, их конструкторы — разные [токены](di.md#resolve-dependencies). Два вызова `inject.token('name')` тоже создают разные токены. Для общего токена вызовите `inject.token.shared` в обеих сборках с одинаковым строковым ключом и типом значения. Включите версию в ключ.

```ts
import { inject } from '@xmob/core';

export const SharedWorkspace = inject.token.shared<{ name: string }>('review/v1/workspace');
export const Target = inject.token.shared<HTMLElement>('review/v1/target');
```

Чтобы передать модулю существующий экземпляр `Workspace` и DOM-элемент для монтирования, укажите в третьем аргументе `connect` два провайдера.

- `{ provide: SharedWorkspace, useExisting: Workspace }` позволит модулю получить сервис приложения через `inject.get(SharedWorkspace)`.
- `{ provide: Target, useValue: container }` передаст модулю контейнер. В `mount` вызовите `createRoot(inject.get(Target))`.

По возможности используйте одну копию ядра и по одной копии каждого фреймворка и адаптера. В одном окружении JavaScript совместимые копии xmob используют общие символы с номером версии. Они отслеживают одни и те же зависимости и видят текущий инжектор при синхронном вызове. Корневые инжекторы остаются разными.

Между окнами, воркерами и несовместимыми версиями xmob передавайте сообщения или снимки данных.

Ядро xmob использует версию 4 протокола графа зависимостей. Оно хранит метаданные полей на экземпляре и повторно использует карты зависимостей при чтении. У старых версий протокола свои очереди реакций и контексты внедрения. Если сборки используют общие наблюдаемые данные или инжекторы, [пересоберите и разверните их вместе](migration.md#upgrading-independent-bundles).

[Интеграционный тест](../tests/microfrontends.test.ts) проверяет две независимые сборки — [приложение на React](../tests/fixtures/host.tsx) и [модуль на Solid](../tests/fixtures/remote.tsx). При повторном подключении локальное состояние модуля сбрасывается, а общее сохраняется.
