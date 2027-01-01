# Серверный рендеринг и гидратация {#server-rendering-and-hydration}

При гидратации React или Solid подключает компоненты к готовой HTML-разметке с сервера. Чтобы при первом рендеринге в браузере получить ту же разметку, передайте компонентам одинаковые начальные данные на сервере и в браузере.

## Какой код можно выполнить на сервере {#choose-when-code-runs}

Конструктор модели может выполниться и на сервере, и в браузере. Оставьте в нём подготовку данных. Работу с DOM и сетевые запросы, которые нужны только в браузере, отложите до монтирования компонента.

| Задача                                                                             | Где выполнить                                                                                              |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Задать начальное состояние или вычислить значение для разметки                     | В инициализаторе поля, конструкторе или геттере, доступном на сервере                                      |
| Один раз запустить запрос или таймер при монтировании                              | В конструкторе с плагином `xmob()`. Вызовите `fetch`, `setTimeout` или `setInterval` отдельной инструкцией |
| Открыть соединение, подписаться на событие DOM или сохранить идентификатор таймера | В методе модели `onMount(signal)`                                                                          |
| Повторить запрос при изменении пропса                                              | В [`autorun` с функцией очистки](reactions.md#restart-work-when-inputs-change)                             |

## Отложенный запуск запросов и таймеров {#automatic-requests-and-timers}

Компонент `Badge` сначала показывает `Ready · 0s`. После монтирования в браузере он запрашивает статус и начинает отсчитывать секунды.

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

[Плагин Vite](vite.md#constructor-calls) откладывает вызов `setInterval` и всю цепочку вызовов от `fetch` до `.catch()`. При размонтировании xmob останавливает таймер и отменяет незавершённый запрос.

Если вы передали в `fetch` свой сигнал отмены, xmob объединяет оба сигнала через `AbortSignal.any`. Когда срабатывает ваш сигнал или сигнал инжектора, `fetch` прерывает запрос. Обработчики `.catch()` и `.finally()` выполняются и при отмене. В примере проверка `error.name` не даёт заменить статус на `Offline` при ошибке `AbortError`.

Если после загрузки данных вы ждёте завершения ещё одной операции, сохраните сигнал инжектора в конструкторе через [`const { signal } = inject.get(Injector)`](api/create-injector.md#lifetime). Перед обновлением модели проверьте `signal.aborted`.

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

При размонтировании xmob сначала отправляет сигнал отмены. Поскольку мы передали `signal` в `addEventListener`, браузер снимает обработчик сообщений. Затем xmob вызывает функцию, которую вернул `onMount`, и `events.close()` закрывает соединение.

Асинхронный `onMount` тоже может вернуть функцию очистки. Если к этому моменту компонент уже размонтировали, xmob вызовет её сразу. После `await` проверяйте `signal.aborted`, прежде чем использовать результат.

Объявите `onMount` в модели компонента. В этом методе доступны сервисы модели. Когда меняются пропсы, xmob сохраняет экземпляр модели и не вызывает `onMount` повторно. Если при смене URL нужно переподключиться, читайте адрес в [`autorun`](reactions.md#restart-work-when-inputs-change).

## Как изолировать данные разных запросов {#per-request-state}

Создавайте `root` внутри `createPage` и передавайте его как родительский инжектор при создании `Page`. Тогда у каждого запроса будет своё значение `Project`. Если создать `root` на уровне модуля, его будут использовать все запросы.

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

### Серверная часть React {#react-server}

Для каждого запроса вызовите `createPage`. Когда `renderToString` вернёт HTML или выбросит исключение, блок `finally` освободит инжектор.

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

Передайте в `attachPage` контейнер с серверной разметкой и то же значение `project`, что и в `renderPage`. Сохраните функцию, которую вернёт `attachPage`, и вызовите её при удалении страницы.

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

Если сервер отправляет HTML по частям, React может повторить рендеринг внутри `Suspense`. Сохраняйте инжектор до конца ответа и вызовите `destroy()`, когда сервер закончит отправку или клиент отменит запрос. Для Solid используйте [функции рендеринга и гидратации Solid](solid.md#hydrate-server-html).

## Что произойдёт при повторном рендеринге {#render-retries}

Если при одном синхронном рендеринге `component` дважды прочитать [вычисляемый геттер](computed.md#when-the-cache-is-shared), xmob использует кеш. При следующем рендеринге на сервере или при гидратации геттер может вернуть новый объект с теми же данными. Стройте разметку по значениям полей, чтобы она не зависела от совпадения ссылок.

При каждой попытке React или Solid может заново вызвать конструкторы, геттеры и фабрики провайдеров. Серверный рендеринг и подготовка модели не оставляют активных подписок даже с `keepAlive`.

Оба адаптера откладывают запуск `autorun`, `reaction` и `when`, объявленных при подготовке модели или сервиса. Если компонент так и не смонтируется, эти подписки не появятся. xmob активирует общий сервис один раз в его инжекторе, когда монтируется первый компонент, который использует этот сервис.

Если конструктор обращается к DOM, задайте [`fallback`](api/component.md#fallback). React и Solid отдадут с сервера заглушку. При `fallback: null` место останется пустым до монтирования в браузере.
