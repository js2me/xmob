# Подключение и отключение модулей {#modular-architecture}

Если закрыть панель прогресса, её подписки больше не нужны. При этом приложение должно и дальше считать проверенные файлы. С `createModule()` у панели будут свои сервисы и подписки, которые можно освободить одним вызовом. Так же можно подключить фоновую задачу, плагин или [микрофронтенд](#microfrontends).

## Плагин для вывода прогресса в консоль {#connect-a-local-plugin}

Для начала напишем плагин в том же файле, что и приложение. Он выводит в консоль число проверенных файлов при каждом изменении счётчика. Для этого не нужны интерфейс и отдельная сборка.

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

В консоли появятся `0` и `1`. После `log.disconnect()` значение счётчика станет равно `2`, но в консоли новой строки не будет. Плагин создал [подписку](reactions.md) в `mount`, поэтому при отключении [инжектор](di.md) модуля её остановил. Сам счётчик `reviewed` остался у приложения.

## Загрузка панели при первом открытии {#load-a-feature-on-demand}

Загрузчик `ModuleLoader` может вернуть модуль сразу, как в предыдущем примере, или вернуть промис. С `import()` код панели можно вынести в отдельный файл. Экспортируйте из него `mount` и, если нужны собственные сервисы, `providers`.

Попробуйте вкладку **Модули** в [интерактивных примерах](examples.md) или запустите `pnpm dev:modules` локально. Там же на сайте можно посмотреть [исходный код панели](examples.md#connect-a-module).

### Как приложение открывает и закрывает панель {#connect-from-the-host}

Приложение регистрирует `Workspace` один раз в корневом инжекторе. Приложение и панель импортируют этот класс из `workspace.ts`, поэтому оба найдут текущий проект по одному и тому же ключу.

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

### Собственный сервис панели {#mount-the-module}

Вызовите `await openReview()`, чтобы показать название проекта, и `closeReview()`, чтобы убрать панель. При повторном открытии у панели будет новый экземпляр `Review` и прежний `Workspace`.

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

Если панель нужна на определённом маршруте, подключите её в [`afterOpen`](routing.md#load-data-or-connect-a-module). Модуль может [использовать кеш запросов приложения](queries.md#choose-the-cache-lifetime) или зарегистрировать свой клиент.

## Если панель закрыли до конца загрузки {#readiness-and-cancellation}

`connect(id, load, providers?)` сразу возвращает `ModuleConnection`. Подключение можно прервать, даже пока файл загружается. Повторный вызов с тем же идентификатором вернёт уже начатое или активное подключение. Чтобы загрузить новую версию, сначала отключите прежнюю.

У каждого подключения свой дочерний инжектор. Сначала он регистрирует провайдеры приложения из третьего аргумента, затем экспортированные модулем `providers`. Когда `connection.ready` вернёт `true`, можно получить публичный сервис через `connection.injector.get(Token)`.

Загрузчик получает `AbortSignal`. Если отключить модуль во время `import()`, сработает сигнал отмены, `mount` не запустится, а `ready` вернёт `false`. Сам файл при этом может успеть загрузиться. При ошибке запуска `ready` завершится с исключением, xmob освободит зарегистрированные ресурсы, и с тем же идентификатором можно будет попробовать снова.

Если `mount` асинхронный, после `await` проверяйте `signal.aborted` перед изменением интерфейса. Как только получите ресурс, зарегистрируйте его освобождение через `onDestroy`. Функцию очистки также можно вернуть из `mount` напрямую или через промис. Если она придёт уже после отключения, то выполнится сразу.

Чтобы закрыть одно подключение, вызовите `disconnect(id)` или `connection.disconnect()`. Метод `modules.destroy()` закроет все подключения, сохранив родительский инжектор. При уничтожении родителя все подключения тоже закроются.

## Панель на React {#attach-a-component}

Переименуйте `review.ts` в `review.tsx` и замените содержимое файла кодом ниже. Добавьте `<div id="review"></div>` на страницу приложения. Передайте инжектор модуля в [`component`](models.md), чтобы `Panel` мог получить `Workspace` из приложения.

```tsx
import { component, inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';
import { Workspace } from './workspace.js';

class Panel {
  workspace = inject.get(Workspace);
}

export function mount({ injector }: ModuleContext) {
  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>, { injector });
  const root = createRoot(document.getElementById('review')!);
  root.render(<Page />);
  return () => root.unmount();
}
```

При отключении панели функция очистки вызовет `root.unmount()`. Остальные модули продолжат работу.

## Микрофронтенды {#microfrontends}

Даже если вы развёртываете панель отдельно, приложение подключает её через `connect`, а сама панель экспортирует `mount`. Загрузить её можно через Module Federation или собственный реестр. Приложение выбирает адрес, решает, что кешировать, и при необходимости повторяет загрузку.

### Общий сервис в независимых сборках {#independent-bundles}

Если приложение и панель собрали каждый со своей копией класса `Workspace`, получится два разных конструктора и, следовательно, два разных [токена](di.md#resolve-dependencies). Два вызова `new InjectionToken('name')` тоже создадут разные ключи. Договоритесь о строковом ключе с номером версии и о типе значения. Тогда общий токен можно объявить независимо в каждой сборке.

```ts
import { InjectionToken } from '@xmob/core';

export const SharedWorkspace = InjectionToken.shared<{ name: string }>('review/v1/workspace');
export const Target = InjectionToken.shared<HTMLElement>('review/v1/target');
```

Через третий аргумент `connect` передайте панели существующий сервис проекта и DOM-элемент, в котором её нужно показать.

- Зарегистрируйте `{ provide: SharedWorkspace, useExisting: Workspace }`. В панели получите сервис через `workspace = inject.get(SharedWorkspace)`.
- Зарегистрируйте `{ provide: Target, useValue: container }`. В `mount` вызовите `createRoot(inject.get(Target))`.

По возможности используйте одну копию ядра и по одной копии каждого фреймворка и адаптера. В одном окружении JavaScript совместимые копии xmob используют символы с номером версии, чтобы вместе отслеживать зависимости и видеть текущий синхронный контекст внедрения. Корневые инжекторы при этом остаются разными. Между окнами, воркерами или несовместимыми версиями передавайте сообщения или снимки данных.

Текущее ядро использует версию 4 протокола графа зависимостей. Оно хранит метаданные полей на самом экземпляре и повторно использует карты зависимостей при чтении. У старых версий протокола отдельные очереди реакций и контексты внедрения. Если сборки используют общие наблюдаемые данные или инжекторы, [пересоберите и разверните их вместе](migration.md#upgrading-independent-bundles).

В [интеграционном тесте](../tests/microfrontends.test.ts) отдельно собираются [приложение на React](../tests/fixtures/host.tsx) и [панель на Solid](../tests/fixtures/remote.tsx). Из обоих можно менять общий счётчик. После переподключения панели он сохранит значение, а её собственный счётчик начнёт с нуля.
