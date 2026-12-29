# Серверный рендеринг и гидратация {#server-rendering-and-hydration}

При гидратации React или Solid связывает компонент с HTML, полученным от сервера. Чтобы разметка совпала, используйте одинаковые начальные данные на сервере и в браузере.

## Какой код можно выполнить на сервере {#choose-when-code-runs}

| Задача                                                                             | Где написать код                                                                                                |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Задать начальное состояние или вычислить производное значение                      | В поле, конструкторе или геттере, который может работать на сервере                                             |
| Один раз запустить запрос или таймер при монтировании                              | При подключённом `xmob()` вызовите `fetch`, `setTimeout` или `setInterval` отдельной инструкцией в конструкторе |
| Открыть соединение, подписаться на событие DOM или сохранить идентификатор таймера | В методе модели `onMount(signal)`                                                                               |
| Повторить запрос при изменении пропса                                              | В [`autorun` с функцией очистки](reactions.md#restart-work-when-inputs-change)                                  |

## Отложенный запуск запросов и таймеров {#automatic-requests-and-timers}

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

Конструктор выполняется и на сервере. [Плагин Vite](vite.md#constructor-calls) откладывает всю цепочку `fetch` и вызов `setInterval` до монтирования компонента в браузере. При размонтировании xmob остановит таймер и отменит незавершённый запрос.

Если вы передали в `fetch` свой сигнал, xmob объединит его с сигналом инжектора через `AbortSignal.any`. Запрос отменится при срабатывании любого из них. Обработчики `.catch()` и `.finally()` всё равно выполнятся. Если после загрузки вы ещё ждёте результат другой операции, перед записью в модель снова проверьте, не отменена ли работа.

## Как открыть соединение в onMount {#custom-startup-with-onmount}

Для работы с браузерным API, например `EventSource`, добавьте в модель метод `onMount()` или `onMount(signal: AbortSignal)`. Наследоваться от специального класса и добавлять декораторы не нужно. Интерфейс `OnMount` пригодится, если хотите проверить сигнатуру через TypeScript. Зависимости получайте через `inject.get(token)` до первого `await`.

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

При размонтировании сигнал отмены срабатывает до начала очистки. Передайте его в `addEventListener`, чтобы обработчик уже не принимал события во время закрытия соединения.

Асинхронный `onMount` тоже может вернуть функцию очистки. Если за время ожидания компонент уже размонтировали, xmob вызовет её сразу. Перед использованием запоздавшего результата проверьте `signal.aborted`.

Объявляйте `onMount` в самой модели компонента. Внутри можно пользоваться сервисами, которые предоставляют провайдеры. Изменение пропсов сохраняет модель и не запускает `onMount` повторно. Если при смене URL нужно переподключиться, читайте адрес в `autorun`.

## Как изолировать данные разных запросов {#per-request-state}

Для каждого SSR-запроса создавайте отдельный корневой инжектор. Тогда у параллельных запросов будут свои значения провайдеров, экземпляры сервисов и подписки.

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

### Серверная часть React {#react-server}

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

### Клиентская часть React {#react-client}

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

Передайте одинаковые начальные данные в `renderPage` и `attachPage`. При потоковой отдаче HTML инжектор нужен до последней повторной попытки Suspense. Вызовите `destroy()` при завершении ответа или отмене запроса. В Solid для этого есть [свои функции рендеринга и гидратации](solid.md#hydrate-server-html).

## Что произойдёт при повторном рендеринге {#render-retries}

В пределах одного синхронного вызова функции рендеринга `component()` два чтения [вычисляемого геттера](computed.md#when-the-cache-is-shared) используют общий результат. При повторном рендеринге на сервере или при гидратации геттер может вернуть новый объект. Стройте разметку по его содержимому, чтобы она не зависела от совпадения ссылок. После серверного рендеринга и подготовки модели не остаётся подписок даже с `keepAlive`.

При каждой попытке могут снова выполниться конструкторы, геттеры и фабрики провайдеров. Оба адаптера откладывают запуск `autorun`, `reaction` и `when`, объявленных при подготовке модели или сервиса. Если фреймворк отбросит результат, подписки не запустятся. Общий сервис активируется один раз в своём инжекторе, когда смонтируется первый компонент, который его использует.

Если старому React-компоненту нужен DOM уже в конструкторе модели, передайте `fallback`. Модель будет создана только в браузере. Даже `fallback: null` включает этот режим. Чтобы получить полный HTML компонента на сервере, не указывайте `fallback`.
