# Server rendering and hydration

A status badge can show `Ready · 0s` in the HTML the server sends. In the browser, React or Solid starts from that same text, attaches the component to the existing HTML and starts the timer. This step is called hydration. The server can render the badge before it has a live connection.

## What can run on the server? {#choose-when-code-runs}

| Task                                                             | Where to put it                                                                                 |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Set the initial state or calculate a label                       | A field, constructor or getter that works on the server                                         |
| Start one request or timer at mount                              | With `xmob()`, a standalone `fetch`, `setTimeout` or `setInterval` statement in the constructor |
| Start a custom client, listen for a DOM event or keep a timer ID | The model’s `onMount(signal)` method                                                            |
| Restart a request when a prop changes                            | [`autorun` with cleanup](reactions.md#restart-work-when-inputs-change)                          |

## How the badge starts its timer and request {#automatic-requests-and-timers}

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

The constructor runs on the server, but the [Vite plugin](vite.md#constructor-calls) defers the entire `fetch` chain and the `setInterval` call. They start when the component mounts in the browser. If you remove the badge, xmob clears the timer and aborts the request if it’s still pending.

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

When the component unmounts, xmob aborts the signal first. That removes the event listener. Then it calls the function you returned, which closes the connection.

An async `onMount` may return a cleanup function too. If the component unmounted while you were waiting, xmob runs that function immediately. Check `signal.aborted` before using a late result.

Put `onMount` on the component model itself. It can use services from providers. A prop change keeps the same model and won’t call `onMount` again. To reconnect when a URL changes, read the URL in `autorun`.

## Keep requests separate {#per-request-state}

Two people can request different projects at the same time. Give each request its own root injector so one person’s project name can’t end up in the other’s header. Both the server and browser can call `createPage` with the project name from the route loader.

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

Pass the same project name to `renderPage` and `attachPage` using your framework’s usual data transfer mechanism. With streaming, `renderToString`’s `finally` would run too early. Keep the injector through the last Suspense retry and destroy it when the response finishes or aborts. [Solid uses a different pair of entry points](solid.md#hydrate-server-html).

## What if the framework renders twice? {#render-retries}

Two reads of a [computed getter](computed.md#when-the-cache-is-shared) in one synchronous `component()` render share a result. A second server render or hydration can produce a fresh object. Use its data to build the HTML so object identity won’t affect the markup. Server rendering and model preparation leave no subscriptions behind, even with `keepAlive`.

Constructors, getters and provider factories may run on each attempt. Both adapters wait to start `autorun`, `reaction` and `when` created while preparing a model or service. If the framework discards the render, those subscriptions never start. Once a component using a shared service mounts, the service activates once in the injector that registered it.

If an older React model needs the DOM in its constructor, pass `fallback` to build the model only in the browser. Even `fallback: null` selects this behavior. Leave the option out to get the full component HTML from the server.
