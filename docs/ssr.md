# Server rendering and hydration

During hydration, React or Solid attaches the component to server-rendered HTML. Use the same initial data on the server and in the browser so the first render matches.

## What can run on the server? {#choose-when-code-runs}

| Task                                                             | Where to put it                                                                                 |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Initialize state or compute a derived value                      | A field, constructor or getter that works on the server                                         |
| Start one request or timer at mount                              | With `xmob()`, a standalone `fetch`, `setTimeout` or `setInterval` statement in the constructor |
| Start a custom client, listen for a DOM event or keep a timer ID | The model’s `onMount(signal)` method                                                            |
| Restart a request when a prop changes                            | [`autorun` with cleanup](reactions.md#restart-work-when-inputs-change)                          |

## Deferred requests and timers {#automatic-requests-and-timers}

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

The constructor runs on the server. The [Vite plugin](vite.md#constructor-calls) defers the entire `fetch` chain and the `setInterval` call until the component mounts in the browser. Unmounting clears the timer and aborts any pending request.

If you pass your own signal to `fetch`, xmob combines it with the injector’s signal using `AbortSignal.any`. Either signal can cancel the request. Your `.catch()` and `.finally()` handlers still run. Check for cancellation before updating state after any further async work.

## Open a connection in onMount {#custom-startup-with-onmount}

For a browser API such as `EventSource`, define `onMount()` or `onMount(signal: AbortSignal)` on the model. A plain method is enough. The optional `OnMount` interface lets TypeScript check its signature. If you need a service, call `inject.get(token)` before the first `await`.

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

Unmount aborts the signal before cleanup runs. Passing it to `addEventListener` prevents events from arriving while you close the connection.

An async `onMount` may return a cleanup function too. If the component unmounted while you were waiting, xmob runs that function immediately. Check `signal.aborted` before using a late result.

Put `onMount` on the component model itself. It can use services from providers. A prop change keeps the same model and won’t call `onMount` again. To reconnect when a URL changes, read the URL in `autorun`.

## Keep requests separate {#per-request-state}

Create the injector and declare `Header` inside `createPage`. Concurrent requests get separate service instances. Assigning `Header.injector` on a shared class could expose one request’s data to another.

```tsx
// page.tsx
import { component, createInjector, inject } from '@xmob/core';

const Project = inject.token<string>('project');

export function createPage(project: string) {
  const root = createInjector([{ provide: Project, useValue: project }]);

  class Header {
    static injector = root;
    project = inject.get(Project);
  }

  const Page = component(Header, (model) => <h1>{model.project}</h1>);
  return { Page, destroy: () => root.destroy() };
}
```

### React server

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

### React client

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

Pass the same initial data to `renderPage` and `attachPage`. With streaming, keep the injector through the last Suspense retry. Call `destroy()` when the response finishes or aborts. [Solid uses different rendering and hydration functions](solid.md#hydrate-server-html).

## What if the framework renders twice? {#render-retries}

Two reads of a [computed getter](computed.md#when-the-cache-is-shared) in one synchronous `component()` render share a result. A second server render or hydration can produce a fresh object. Use its data to build the HTML so object identity won’t affect the markup. Server rendering and model preparation leave no subscriptions behind, even with `keepAlive`.

Constructors, getters and provider factories may run on each attempt. Both adapters wait to start `autorun`, `reaction` and `when` created while preparing a model or service. If the framework discards the render, those subscriptions never start. Once a component using a shared service mounts, the service activates once in the injector that registered it.

If the constructor needs the DOM, specify a [`fallback`](api/component.md#fallback). React and Solid render the placeholder on the server. With `fallback: null` the output stays empty until client mount.
