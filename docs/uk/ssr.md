# Серверний рендеринг і гідратація {#server-rendering-and-hydration}

Індикатор стану може показувати `Ready · 0s` вже в HTML, який надсилає сервер. У браузері React або Solid починає з того самого тексту, підключає компонент до наявного HTML і запускає таймер. Цей етап називають гідратацією. Сервер може відрендерити індикатор ще до встановлення з’єднання.

## Що можна виконувати на сервері {#choose-when-code-runs}

| Завдання                                                                            | Де розмістити код                                                                |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Задати початковий стан або обчислити підпис                                         | Поле, конструктор або гетер, які працюють на сервері                             |
| Один раз запустити запит або таймер під час монтування                              | З `xmob()` окремий виклик `fetch`, `setTimeout` або `setInterval` у конструкторі |
| Запустити власний клієнт, відстежувати подію DOM або зберегти ідентифікатор таймера | Метод моделі `onMount(signal)`                                                   |
| Перезапустити запит у разі зміни пропса                                             | [`autorun` з очищенням](reactions.md#restart-work-when-inputs-change)            |

## Як індикатор запускає таймер і запит {#automatic-requests-and-timers}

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

Конструктор виконується на сервері, але [плагін Vite](vite.md#constructor-calls) відкладає весь ланцюжок `fetch` і виклик `setInterval` до монтування компонента в браузері. Якщо прибрати індикатор, xmob зупинить таймер і перерве запит, якщо той ще триває.

Якщо передати в `fetch` власний сигнал, xmob об’єднає його із сигналом інжектора за допомогою `AbortSignal.any`. Кожен із них може скасувати запит. Обробники `.catch()` і `.finally()` усе одно виконаються. Після подальших асинхронних операцій перевіряйте, чи не скасовано запит, перш ніж оновити стан.

## Як відкрити з’єднання в onMount {#custom-startup-with-onmount}

Для браузерних API на кшталт `EventSource` оголосіть у моделі `onMount()` або `onMount(signal: AbortSignal)`. Досить звичайного методу. Необов’язковий інтерфейс `OnMount` дає змогу TypeScript перевірити його сигнатуру. Якщо потрібен сервіс, викличте `inject.get(token)` до першого `await`.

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

Під час демонтування сигнал скасування спрацьовує до початку очищення. Передайте його в `addEventListener`, щоб обробник уже не отримував подій під час закриття з’єднання.

Асинхронний `onMount` теж може повернути функцію очищення. Якщо за час очікування компонент уже демонтували, xmob виконає її негайно. Перш ніж використати запізнілий результат, перевірте `signal.aborted`.

Оголосіть `onMount` у самій моделі компонента. Метод може використовувати сервіси від провайдерів. Зміна пропса зберігає модель і не викликає `onMount` повторно. Щоб перепідключатися після зміни URL, читайте його в `autorun`.

## Як ізолювати запити {#per-request-state}

Двоє людей можуть одночасно запитати різні проєкти. Виділіть кожному запиту окремий кореневий інжектор, щоб назва проєкту одного користувача не потрапила в заголовок іншого. І сервер, і браузер можуть викликати `createPage` з назвою проєкту від завантажувача маршруту.

```tsx
// page.tsx
import { InjectionToken, component, createInjector, inject } from '@xmob/core';

const Project = new InjectionToken<string>('project');

class Header {
  project = inject.get(Project);
}

export function createPage(project: string) {
  const injector = createInjector([{ provide: Project, useValue: project }]);
  const Page = component(Header, (model) => <h1>{model.project}</h1>, { injector });
  return { Page, destroy: () => injector.destroy() };
}
```

### React на сервері {#react-server}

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

Передайте ту саму назву проєкту в `renderPage` і `attachPage` звичним для вашого фреймворку способом. За потокового рендерингу блок `finally` із прикладу `renderToString` виконається зарано. Зберігайте інжектор до останньої спроби Suspense й знищуйте його, коли надсилання відповіді завершиться або перерветься. [У Solid інші точки входу](solid.md#hydrate-server-html).

## Що буде, якщо фреймворк виконає рендеринг двічі {#render-retries}

Два читання [обчислюваного гетера](computed.md#when-the-cache-is-shared) за один синхронний рендеринг `component()` мають спільний результат. Повторний рендеринг на сервері або гідратація може створити новий об’єкт. Формуйте HTML за його даними, щоб зміна посилання не впливала на розмітку. Після серверного рендерингу й підготовки моделі активних підписок не залишається навіть із `keepAlive`.

Конструктори, гетери й фабрики провайдерів можуть виконуватися під час кожної спроби. Обидва адаптери відкладають запуск `autorun`, `reaction` і `when`, створених під час підготовки моделі або сервісу. Якщо фреймворк відкине рендеринг, ці підписки не запустяться. Коли змонтується компонент, що використовує спільний сервіс, сервіс активується один раз в інжекторі, який його зареєстрував.

Якщо старій моделі React потрібен DOM у конструкторі, передайте `fallback`, щоб створювати модель лише в браузері. Навіть `fallback: null` вмикає цю поведінку. Пропустіть параметр, щоб сервер повернув повний HTML компонента.
