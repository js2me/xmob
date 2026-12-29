# Підключення й відключення модулів {#modular-architecture}

Коли ви закриваєте панель прогресу, її підписки мають припинитися, а застосунок має й далі рахувати файли. З `createModule()` панель отримує власні сервіси й підписки, тож її можна відключити одним викликом. Цей API також підходить для фонової задачі, плагіна чи [мікрофронтенду](#microfrontends).

## Плагін, який виводить прогрес у консоль {#connect-a-local-plugin}

Почнімо з плагіна в тому самому файлі. Він виводить кількість перевірених файлів після кожної зміни. Його можна запустити без інтерфейсу й окремої збірки.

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

У консолі з’являться `0` та `1`. Після `log.disconnect()` лічильник застосунку досягне `2`, але в консолі нічого нового не буде. Плагін створив [підписку](reactions.md) у `mount`, тому [інжектор](di.md) з’єднання зупинив її під час відключення. Поле `reviewed` і далі належить застосунку.

## Завантаження панелі під час відкриття {#load-a-feature-on-demand}

`ModuleLoader` може одразу повернути модуль, як у попередньому прикладі, або повернути проміс. Завдяки `import()` панель можна тримати в окремому файлі. Експортуйте `mount` і, якщо панелі потрібні власні сервіси, `providers`.

Відкрийте вкладку **Модулі** в [інтерактивних прикладах](examples.md) або запустіть `pnpm dev:modules` локально. Також можна переглянути [код панелі прогресу](examples.md#connect-a-module).

### Як відкрити й закрити панель із застосунку {#connect-from-the-host}

Застосунок один раз реєструє `Workspace` у кореневому інжекторі. Застосунок і панель імпортують клас із `workspace.ts`, тож шукають поточний робочий простір за одним ключем.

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

### Окремий сервіс для панелі {#mount-the-module}

Викличте `await openReview()`, щоб показати назву проєкту, і `closeReview()`, щоб прибрати панель. Після повторного відкриття отримаєте новий екземпляр `Review` із тим самим `Workspace`.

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

Щоб відкрити панель разом із маршрутом, підключіть її в [`afterOpen`](routing.md#load-data-or-connect-a-module). Модуль може [використати кеш запитів застосунку](queries.md#choose-the-cache-lifetime) або зареєструвати власний клієнт.

## Якщо користувач закриє панель під час завантаження {#readiness-and-cancellation}

`connect(id, load, providers?)` одразу повертає `ModuleConnection`. З’єднання можна закрити ще до завершення завантаження. Повторне підключення з тим самим ідентифікатором поверне наявне з’єднання, активне або в очікуванні. Щоб завантажити нову версію, спочатку відключіть попередню.

Кожне з’єднання має дочірній інжектор. Спочатку він реєструє провайдери застосунку з третього аргументу, потім — експортовані модулем `providers`. Коли `connection.ready` виконається зі значенням `true`, публічний сервіс можна отримати через `connection.injector.get(Token)`.

Завантажувач отримує `AbortSignal`. Відключення під час `import()` активує сигнал скасування. Виклик `mount` пропускається, а `ready` виконується зі значенням `false`. Сам файл усе ще може завантажитися до кінця. Якщо запуск не вдасться, `ready` відхилиться, xmob звільнить зареєстровані ресурси й ідентифікатор можна буде використати знову.

Якщо `mount` асинхронний, після кожного `await` перевіряйте `signal.aborted`, перш ніж змінювати інтерфейс. Щойно отримаєте ресурс, зареєструйте очищення через `onDestroy`. Функцію очищення також можна повернути з `mount` напряму або в промісі. Якщо вона надійде після відключення, то виконається одразу.

Щоб закрити одне з’єднання, викличте `disconnect(id)` або `connection.disconnect()`. Метод `modules.destroy()` закриє всі з’єднання й залишить батьківський інжектор активним. Знищення батьківського інжектора також закриє його з’єднання.

## Як відрендерити панель у React {#attach-a-component}

Перейменуйте `review.ts` на `review.tsx` й замініть вміст кодом нижче. Додайте `<div id="review"></div>` до сторінки, яка міститиме панель. Передайте інжектор модуля в [`component`](models.md), щоб `Panel` знайшла `Workspace` застосунку.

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

Коли ви відключаєте панель, функція очищення викликає `root.unmount()`. Інші модулі продовжують працювати.

## Мікрофронтенди {#microfrontends}

Окремо розгорнута панель теж підключається через `connect` і експортує `mount`. Застосунок може завантажити її через середовище виконання Module Federation або власний реєстр. Він вибирає URL, вирішує, що кешувати, і відповідає за повторні спроби.

### Спільний сервіс для окремих збірок {#independent-bundles}

Якщо кожна збірка містить власний клас `Workspace`, два конструктори будуть різними [токенами впровадження](di.md#resolve-dependencies). Два виклики `new InjectionToken('name')` також дадуть різні ключі. Узгодьте рядок із версією й тип значення, щоб обидві збірки оголосили той самий спільний токен.

```ts
import { InjectionToken } from '@xmob/core';

export const SharedWorkspace = InjectionToken.shared<{ name: string }>('review/v1/workspace');
export const Target = InjectionToken.shared<HTMLElement>('review/v1/target');
```

Третім аргументом `connect` передайте наявний робочий простір застосунку й DOM-елемент, у якому треба показати панель.

- Зареєструйте `{ provide: SharedWorkspace, useExisting: Workspace }`. У панелі отримайте його через `workspace = inject.get(SharedWorkspace)`.
- Зареєструйте `{ provide: Target, useValue: container }`. У `mount` викличте `createRoot(inject.get(Target))`.

За можливості використовуйте спільну копію ядра, кожного фреймворку й адаптера. В одному середовищі JavaScript (realm) сумісні копії xmob через символи з версіями спільно відстежують залежності й використовують поточний синхронний контекст упровадження. Кореневі інжектори залишаються окремими. Між вікнами, воркерами чи несумісними версіями передавайте повідомлення або знімки даних.

Поточне ядро використовує версію 4 протоколу графа залежностей. Метадані полів зберігаються на кожному екземплярі, а мапи залежностей використовуються повторно під час читань. Старіші протоколи мають окремі черги реакцій і контексти впровадження. Якщо збірки використовують спільні спостережувані значення або інжектори, [перезберіть і розгорніть їх разом](migration.md#upgrading-independent-bundles).

[Інтеграційний тест](../tests/microfrontends.test.ts) окремо збирає [застосунок React](../tests/fixtures/host.tsx) і [панель Solid](../tests/fixtures/remote.tsx). Збільште спільний лічильник із будь-якого боку й перепідключіть панель. Спільний лічильник збереже значення, а лічильник панелі почне з нуля.
