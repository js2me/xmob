# Server rendering and hydration

React and Solid render the model, props and injected services into HTML. The browser uses the same initial data during hydration. Neither renderer needs a loading placeholder for a model with browser work.

## Choose when code runs

| Work                                                   | Where it belongs                                                                      |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Initial state or a derived label                       | A field, constructor or getter that can run during SSR                                |
| Start a request or timer once after mount              | A standalone constructor call to `fetch`, `setTimeout` or `setInterval` with `xmob()` |
| A custom client, a browser event or an assigned handle | A model method named `onMount(signal)`                                                |
| Work that follows a changing input                     | [`autorun` with cleanup](reactions.md#restart-work-when-inputs-change)                |

## Automatic requests and timers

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

The server produces `Ready · 0s` without contacting the endpoint or starting the timer. The [Vite transform](vite.md#constructor-calls) delays the full statements until client mount. When the model closes, xmob clears the interval and aborts a pending fetch.

An existing request signal is combined with the scope signal through `AbortSignal.any`. Your own promise handlers still run, including `.catch()` and `.finally()`. Handle application errors and guard late writes when a later asynchronous step can outlive the request.

## Custom startup with onMount

A component model can define `onMount()` or `onMount(signal: AbortSignal)`. No base class or decorator is required. The optional `OnMount` interface checks its signature. The synchronous part of the method can call `inject()`.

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

The signal aborts before the returned cleanup runs. An async `onMount` can also resolve to a cleanup function. If the scope closed during the wait, xmob runs the late cleanup immediately. Capture dependencies before `await` and check `signal.aborted` before applying late results.

Changing props keeps the model and does not restart `onMount`. Use `autorun` to replace a connection when its URL changes. Providers can supply services to a model. The `onMount` hook belongs to the component model itself.

## Per-request state

Create one root injector per request. A small factory can give the server and client the same page definition. This example takes a plain string from a route loader.

```tsx
// page.tsx
import { InjectionToken, component, createInjector, inject } from '@xmob/core';

const Project = new InjectionToken<string>('project');

class Header {
  project = inject(Project);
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

Use your framework's data transport to pass the same project name to both calls. For streaming, keep the request injector alive through the last Suspense retry. Release it when the response finishes or aborts. See [Solid hydration](solid.md#hydrate-server-html) for the corresponding Solid entry points.

## Render retries

Repeated reads of a [computed getter](computed.md#when-the-cache-is-shared) in one synchronous `component()` view share a result during SSR. A later server render evaluates it again. Server reads and model preparation do not start input subscriptions, even with `keepAlive`. Hydration can create a fresh result, so derive the HTML from the data.

Constructors, getters and provider factories can run more than once. Both adapters defer `autorun`, `reaction` and `when` created during model and service preparation. A discarded render starts none of them. A committed consumer activates a shared service once for its declaring scope.

In React, supplying a `fallback` value, including `null`, explicitly opts into client-only construction. Reserve it for a legacy constructor that needs the DOM immediately. Omit the option to render the full view on the server.
