# Підключення й відключення модулів {#modular-architecture}

`createModule()` керує підключеннями плагінів, фонових завдань і [мікрофронтендів](#microfrontends). Кожне підключення має власний інжектор. Під час відключення xmob звільняє його сервіси й підписки.

## Підключення локального плагіна {#connect-a-local-plugin}

Плагін `review-log` виводить у консоль кількість перевірених файлів. Для нього не потрібні інтерфейс і окрема збірка.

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

Виклик `log.disconnect()` закриває [інжектор](di.md) модуля й зупиняє [підписку](reactions.md), яку створив `mount`. Після `reviewed.set(2)` лічильник дорівнює `2`, але плагін уже не виводить його значення.

## Ліниве завантаження модуля {#load-a-feature-on-demand}

`ModuleLoader` може повернути модуль або проміс. З `import()` завантаження почнеться під час виклику `connect`. Експортуйте з модуля `mount` і за потреби локальні `providers`.

У [прикладі з двома лічильниками](examples.md#connect-a-module) можна відключити модуль і підключити його знову. Для локального запуску виконайте `pnpm dev:modules`.

### Підключення модуля із застосунку {#connect-from-the-host}

Для доступу до спільного екземпляра `Workspace` з кореневого інжектора застосунок і модуль мають використовувати один і той самий конструктор як токен. У межах однієї збірки достатньо імпортувати клас з одного файлу.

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

### Локальні провайдери модуля {#mount-the-module}

Виклик `openReview()` завантажує модуль `review`, який реєструє сервіс `Review` і виводить на сторінку `project-a`. Виклик `closeReview()` видаляє елемент зі сторінки й звільняє `Review`. Під час наступного підключення модуль отримає новий `Review` і попередній `Workspace`.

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

Щоб прив’язати час життя модуля до маршруту, підключіть його в [`afterOpen`](routing.md#load-data-or-connect-a-module) і поверніть `connection.disconnect`. Модуль може [використовувати кеш запитів застосунку](queries.md#choose-the-cache-lifetime) або зареєструвати власний клієнт.

## Готовність підключення та скасування завантаження {#readiness-and-cancellation}

`connect(id, load, providers?)` одразу повертає `ModuleConnection`. Доки модуль завантажується або працює, повторний виклик із тим самим `id` поверне те саме підключення. Щоб завантажити нову версію, спочатку відключіть попередню.

Кожне підключення має власний інжектор. Спочатку xmob реєструє провайдери з третього аргументу `connect`, а після завантаження — `providers` модуля. Якщо токени збігаються, модуль може замінити провайдер застосунку лише до першого звернення до нього.

Якщо під час завантаження `connection.injector.get(Token)` отримає значення від провайдера застосунку, спроба його замінити спричинить [помилку xmob 9](errors/9.md). Модуль не запуститься, а `await connection.ready` викине виняток.

Щоб дізнатися, чи запустився модуль, дочекайтеся `connection.ready`.

- Якщо `await connection.ready` повернув `true`, модуль готовий. Отримати його сервіс можна через `connection.injector.get(Token)`.
- Якщо відключити модуль під час `import()`, завантажувач отримає сигнал скасування через `AbortSignal`. Навіть якщо файл завантажиться, xmob пропустить `mount`, а `await connection.ready` поверне `false`.
- Якщо завантаження або запуск завершилися з помилкою, xmob звільнить ресурси, а `await connection.ready` викине виняток. Після цього модуль можна підключити знову з тим самим `id`.

Якщо `mount` асинхронний, після кожного `await` перевіряйте `signal.aborted`, перш ніж змінювати інтерфейс. Щойно отримаєте ресурс, зареєструйте очищення через `onDestroy`. Функцію очищення також можна повернути з `mount` напряму або в промісі. Якщо вона надійде після відключення, то виконається одразу.

Щоб закрити одне з’єднання, викличте `disconnect(id)` або `connection.disconnect()`. Метод `modules.destroy()` закриє всі з’єднання й залишить батьківський інжектор активним. Знищення батьківського інжектора також закриє його з’єднання.

## Монтування React-компонента {#attach-a-component}

Перейменуйте `review.ts` на `review.tsx` і замініть вміст кодом нижче. Додайте `<div id="review"></div>` до сторінки застосунку. Викличте `component` усередині `mount` і передайте [батьківський інжектор](models.md#component-options) підключення.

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

## Мікрофронтенди {#microfrontends}

Окремо розгорнутий модуль теж експортує `mount` і підключається через `connect`. Для завантаження підійде Module Federation або власний реєстр. Застосунок вибирає URL і керує кешуванням та повторними спробами.

### Спільний сервіс для окремих збірок {#independent-bundles}

Якщо кожна збірка має власну копію класу `Workspace`, конструктори будуть різними [токенами](di.md#resolve-dependencies). Два виклики `inject.token('name')` теж створюють різні токени. Для `inject.token.shared` задайте в обох збірках однаковий рядковий ключ із версією й той самий тип значення.

```ts
import { inject } from '@xmob/core';

export const SharedWorkspace = inject.token.shared<{ name: string }>('review/v1/workspace');
export const Target = inject.token.shared<HTMLElement>('review/v1/target');
```

У третьому аргументі `connect` передайте провайдери наявного екземпляра `Workspace` і DOM-елемента для монтування.

- З `{ provide: SharedWorkspace, useExisting: Workspace }` виклик `inject.get(SharedWorkspace)` поверне той самий екземпляр.
- Зареєструйте `{ provide: Target, useValue: container }`. У `mount` викличте `createRoot(inject.get(Target))`.

За можливості використовуйте спільну копію ядра, кожного фреймворку й адаптера. В одному середовищі JavaScript (realm) сумісні копії xmob через символи з версіями спільно відстежують залежності й використовують поточний синхронний контекст упровадження. Кореневі інжектори залишаються окремими. Між вікнами, воркерами чи несумісними версіями передавайте повідомлення або знімки даних.

Поточне ядро використовує версію 4 протоколу графа залежностей. Метадані полів зберігаються на кожному екземплярі, а мапи залежностей використовуються повторно під час читань. Старіші протоколи мають окремі черги реакцій і контексти впровадження. Якщо збірки використовують спільні спостережувані значення або інжектори, [перезберіть і розгорніть їх разом](migration.md#upgrading-independent-bundles).

[Інтеграційний тест](../tests/microfrontends.test.ts) перевіряє дві незалежні збірки — [застосунок на React](../tests/fixtures/host.tsx) і [модуль на Solid](../tests/fixtures/remote.tsx). Після повторного підключення локальний стан модуля скидається, а спільний зберігається.
