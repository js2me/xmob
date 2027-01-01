# Серверний рендеринг і гідратація {#server-rendering-and-hydration}

Під час гідратації React або Solid підключає компоненти до готової HTML-розмітки із сервера. Щоб отримати таку саму розмітку під час першого рендерингу в браузері, передайте компонентам однакові початкові дані на сервері й у браузері.

## Що можна виконувати на сервері {#choose-when-code-runs}

Конструктор моделі може виконатися й на сервері, і в браузері. Залиште в ньому підготовку даних. Роботу з DOM і мережеві запити, потрібні лише в браузері, відкладіть до монтування компонента.

| Завдання                                                                        | Де виконати                                                                      |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Задати початковий стан або обчислити значення для розмітки                      | В ініціалізаторі поля, конструкторі чи гетері, доступному на сервері             |
| Один раз запустити запит або таймер під час монтування                          | З `xmob()` окремий виклик `fetch`, `setTimeout` або `setInterval` у конструкторі |
| Відкрити з’єднання, підписатися на подію DOM або зберегти ідентифікатор таймера | У методі моделі [`onMount(signal)`](api/component.md#lifetime)                   |
| Перезапустити запит у разі зміни пропса                                         | [`autorun` з очищенням](reactions.md#restart-work-when-inputs-change)            |

## Відкладений запуск запитів і таймерів {#automatic-requests-and-timers}

Компонент `Badge` спочатку показує `Ready · 0s`. Після монтування в браузері він запитує статус і починає відлік секунд.

```tsx
import { component, makeAutoObservable } from '@xmob/core';

class Status {
  label = 'Ready';
  seconds = 0;

  constructor() {
    makeAutoObservable(this);
    fetch('/api/status')
      .then((response) => {
        if (!response.ok) throw new Error('Status unavailable');
        return response.text();
      })
      .then((text) => {
        this.label = text;
      })
      .catch((error) => {
        if (error.name !== 'AbortError') this.label = 'Offline';
      });
    setInterval(() => this.seconds++, 1000);
  }
}

export const Badge = component(Status, (status) => (
  <output>
    {status.label} · {status.seconds}s
  </output>
));
```

[Плагін Vite](vite.md#constructor-calls) відкладає виклик `setInterval` і весь ланцюжок викликів від `fetch` до `.catch()`. Під час демонтування xmob зупиняє таймер і скасовує незавершений запит.

Якщо ви передали у `fetch` власний сигнал скасування, xmob об’єднує обидва сигнали через `AbortSignal.any`. Коли спрацьовує ваш сигнал або сигнал інжектора, `fetch` перериває запит. Обробники `.catch()` і `.finally()` виконуються й у разі скасування. У прикладі перевірка `error.name` не дає замінити статус на `Offline` у разі помилки `AbortError`.

Якщо після завантаження даних ви чекаєте на завершення іншої операції, збережіть сигнал інжектора в конструкторі через [`const { signal } = inject.get(Injector)`](api/create-injector.md#lifetime). Перед оновленням моделі перевірте `signal.aborted`.

## Як відкрити з’єднання в onMount {#custom-startup-with-onmount}

У прикладі компонент показує, скільки користувачів зараз у мережі. Метод [`onMount(signal)`](api/component.md#lifetime) відкриває з’єднання із сервером через `EventSource` і підписується на повідомлення. На сервері цей метод не запускається.

```tsx
import { component, observable, type OnMount } from '@xmob/core';

class Presence implements OnMount {
  online = observable.box(0);

  onMount(signal: AbortSignal) {
    const events = new EventSource('/api/presence');
    events.addEventListener('message', (event) => this.online.set(Number(event.data)), {
      signal,
    });
    return () => events.close();
  }
}

export const PeopleOnline = component(Presence, (model) => (
  <output>{model.online.get()} online</output>
));
```

Під час демонтування xmob спочатку надсилає сигнал скасування. Оскільки ми передали `signal` в `addEventListener`, браузер знімає обробник повідомлень. Потім xmob викликає функцію, яку повернув `onMount`, і `events.close()` закриває з’єднання.

У разі зміни пропсів xmob зберігає модель і не відкриває з’єднання заново. Якщо після зміни URL-адреси потрібно підключитися знову, читайте адресу в [`autorun`](reactions.md#restart-work-when-inputs-change).

## Як ізолювати запити {#per-request-state}

Створюйте `root` усередині `createPage` й передавайте його як батьківський інжектор під час створення `Page`. Тоді кожен запит матиме власне значення `Project`. Якщо створити `root` на рівні модуля, усі запити використовуватимуть його спільно.

```tsx
// page.tsx
import { component, createInjector, inject } from '@xmob/core';

const Project = inject.token<string>('project');

export function createPage(project: string) {
  const root = createInjector([{ provide: Project, useValue: project }]);

  class Header {
    project = inject.get(Project);
  }

  const Page = component(Header, (model) => <h1>{model.project}</h1>, { injector: root });
  return { Page, destroy: () => root.destroy() };
}
```

### React на сервері {#react-server}

Для кожного запиту викличте `createPage`. Коли `renderToString` поверне HTML або викине виняток, блок `finally` звільнить інжектор.

```tsx
import { renderToString } from 'react-dom/server';
import { createPage } from './page';

export function renderPage(project: string) {
  const { Page, destroy } = createPage(project);
  try {
    return renderToString(<Page />);
  } finally {
    destroy();
  }
}
```

### React на клієнті {#react-client}

Передайте в `attachPage` контейнер із серверною розміткою й те саме значення `project`, що й у `renderPage`. Збережіть функцію, яку поверне `attachPage`, і викличте її під час видалення сторінки.

```tsx
import { hydrateRoot } from 'react-dom/client';
import { createPage } from './page';

export function attachPage(container: HTMLElement, project: string) {
  const { Page, destroy } = createPage(project);
  const root = hydrateRoot(container, <Page />);
  return () => {
    root.unmount();
    destroy();
  };
}
```

Якщо сервер надсилає HTML частинами, React може повторити рендеринг усередині `Suspense`. Зберігайте інжектор до кінця відповіді й викличте `destroy()`, коли сервер завершить надсилання або клієнт скасує запит. Для Solid використовуйте [функції рендерингу й гідратації Solid](solid.md#hydrate-server-html).

## Що буде, якщо фреймворк виконає рендеринг двічі {#render-retries}

Якщо під час одного синхронного рендерингу `component` двічі прочитати [обчислюваний гетер](computed.md#when-the-cache-is-shared), xmob використає кеш. Під час наступного рендерингу на сервері чи гідратації гетер може повернути новий об’єкт із тими самими даними. Будуйте розмітку за значеннями полів, щоб вона не залежала від збігу посилань.

Під час кожної спроби React чи Solid може знову викликати конструктори, гетери й фабрики провайдерів. Серверний рендеринг і підготовка моделі не залишають активних підписок навіть із `keepAlive`.

Обидва адаптери відкладають запуск `autorun`, `reaction` і `when`, оголошених під час підготовки моделі або сервісу. Якщо компонент так і не змонтується, ці підписки не з’являться. xmob активує спільний сервіс один раз у його інжекторі, коли монтується перший компонент, який використовує цей сервіс.

Якщо конструктор звертається до DOM, задайте [`fallback`](api/component.md#fallback). React і Solid повернуть із сервера заглушку. З `fallback: null` місце залишиться порожнім до монтування в браузері.
