# Подключение и отключение модулей {#modular-architecture}

`createModule()` управляет подключениями плагинов, фоновых задач и [микрофронтендов](#microfrontends). У каждого подключения свой инжектор. При отключении xmob освобождает его сервисы и подписки.

## Подключение локального плагина {#connect-a-local-plugin}

Локальный плагин может работать без интерфейса и отдельной сборки.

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

await log.ready; // Prints 0.
reviewed.set(1); // Prints 1.
log.disconnect();
reviewed.set(2); // The count changes silently.
modules.destroy();
```

За [подписку](reactions.md), созданную в `mount`, отвечает [инжектор](di.md) модуля. При отключении подписка остановится, а значение `reviewed`, объявленное вне модуля, сохранится.

## Ленивая загрузка модуля {#load-a-feature-on-demand}

`ModuleLoader` может вернуть модуль или промис. С `import()` загрузка начнётся при вызове `connect`. Экспортируйте из модуля `mount` и при необходимости локальные `providers`.

Откройте вкладку **Модули** в [интерактивных примерах](examples.md), посмотрите [исходный код модуля](examples.md#connect-a-module) или запустите `pnpm dev:modules` локально.

### Подключение модуля из приложения {#connect-from-the-host}

Для доступа к одному экземпляру `Workspace` из корневого инжектора приложение и модуль должны использовать один и тот же конструктор как токен. В пределах одной сборки достаточно импортировать класс из одного файла.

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

При повторном подключении модуль получит новый экземпляр `Review` и прежний экземпляр `Workspace` из корневого инжектора.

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

`connect(id, load, providers?)` сразу возвращает `ModuleConnection`. Подключение можно прервать, даже пока файл загружается. Повторный вызов с тем же идентификатором вернёт уже начатое или активное подключение. Чтобы загрузить новую версию, сначала отключите прежнюю.

У каждого подключения свой дочерний инжектор. Сначала он регистрирует провайдеры приложения из третьего аргумента, затем экспортированные модулем `providers`. Когда `connection.ready` вернёт `true`, можно получить публичный сервис через `connection.injector.get(Token)`.

Загрузчик получает `AbortSignal`. Если отключить модуль во время `import()`, сработает сигнал отмены, `mount` не запустится, а `ready` вернёт `false`. Сам файл при этом может успеть загрузиться. При ошибке запуска `ready` завершится с исключением, xmob освободит зарегистрированные ресурсы, и с тем же идентификатором можно будет попробовать снова.

Если `mount` асинхронный, после `await` проверяйте `signal.aborted` перед изменением интерфейса. Как только получите ресурс, зарегистрируйте его освобождение через `onDestroy`. Функцию очистки также можно вернуть из `mount` напрямую или через промис. Если она придёт уже после отключения, то выполнится сразу.

Чтобы закрыть одно подключение, вызовите `disconnect(id)` или `connection.disconnect()`. Метод `modules.destroy()` закроет все подключения, сохранив родительский инжектор. При уничтожении родителя все подключения тоже закроются.

## Монтирование React-компонента {#attach-a-component}

Переименуйте `review.ts` в `review.tsx` и замените содержимое файла кодом ниже. Добавьте `<div id="review"></div>` на страницу приложения. Объявите `Panel` внутри `mount`, чтобы у каждого подключения был свой [родительский инжектор](models.md#component-options).

```tsx
import { component, inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';
import { Workspace } from './workspace.js';

export function mount({ injector }: ModuleContext) {
  class Panel {
    static injector = injector;
    workspace = inject.get(Workspace);
  }

  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>);
  const root = createRoot(document.getElementById('review')!);
  root.render(<Page />);
  return () => root.unmount();
}
```

## Микрофронтенды {#microfrontends}

Если модуль развёртывается отдельно, он по-прежнему экспортирует `mount` и подключается через `connect`. Для загрузки подойдёт Module Federation или собственный реестр. Приложение выбирает URL и управляет кешированием и повторными попытками.

### Общий сервис в независимых сборках {#independent-bundles}

Если в каждой сборке своя копия класса `Workspace`, конструкторы будут разными [токенами](di.md#resolve-dependencies). Два вызова `inject.token('name')` тоже создают разные токены. Для `inject.token.shared` задайте в обеих сборках одинаковый строковый ключ с версией и один тип значения.

```ts
import { inject } from '@xmob/core';

export const SharedWorkspace = inject.token.shared<{ name: string }>('review/v1/workspace');
export const Target = inject.token.shared<HTMLElement>('review/v1/target');
```

В третьем аргументе `connect` передайте провайдеры существующего экземпляра `Workspace` и DOM-элемента для монтирования.

- Зарегистрируйте `{ provide: SharedWorkspace, useExisting: Workspace }`, чтобы `inject.get(SharedWorkspace)` вернул тот же экземпляр.
- Зарегистрируйте `{ provide: Target, useValue: container }`. В `mount` вызовите `createRoot(inject.get(Target))`.

По возможности используйте одну копию ядра и по одной копии каждого фреймворка и адаптера. В одном окружении JavaScript совместимые копии xmob используют символы с номером версии, чтобы вместе отслеживать зависимости и видеть текущий синхронный контекст внедрения. Корневые инжекторы при этом остаются разными. Между окнами, воркерами или несовместимыми версиями передавайте сообщения или снимки данных.

Текущее ядро использует версию 4 протокола графа зависимостей. Оно хранит метаданные полей на самом экземпляре и повторно использует карты зависимостей при чтении. У старых версий протокола отдельные очереди реакций и контексты внедрения. Если сборки используют общие наблюдаемые данные или инжекторы, [пересоберите и разверните их вместе](migration.md#upgrading-independent-bundles).

[Интеграционный тест](../tests/microfrontends.test.ts) проверяет две независимые сборки — [приложение на React](../tests/fixtures/host.tsx) и [модуль на Solid](../tests/fixtures/remote.tsx). При повторном подключении локальное состояние модуля сбрасывается, а общее сохраняется.
