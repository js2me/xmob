# Server rendering and hydration

During hydration, React or Solid attaches the component to server-rendered HTML. Use the same initial data on the server and in the browser so the first render matches.

## What can run on the server? {#choose-when-code-runs}

| Task                                                             | Where to put it                                                                                 |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Initialize state or compute a derived value                      | A field, constructor or getter that works on the server                                         |
| Start one request or timer at mount                              | With `xmob()`, a standalone `fetch`, `setTimeout` or `setInterval` statement in the constructor |
| Start a custom client, listen for a DOM event or keep a timer ID | The model’s [`onMount(signal)`](api/component.md#lifetime) method                               |
| Restart a request when a prop changes                            | [`autorun` with cleanup](reactions.md#restart-work-when-inputs-change)                          |

## Deferred requests and timers {#automatic-requests-and-timers}

`Badge` initially shows `Ready · 0s`. Once it mounts in the browser, it requests the status and starts counting seconds.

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

If you pass your own signal to `fetch`, xmob combines it with the injector’s signal using `AbortSignal.any`. Either signal can cancel the request. Your `.catch()` and `.finally()` handlers still run. Here the `error.name` check prevents an `AbortError` from setting the status to `Offline`.

If you wait for more work after the request, save the injector’s signal in the constructor with [`const { signal } = inject.get(Injector)`](api/create-injector.md#lifetime). Check `signal.aborted` before updating the model.

## Open a connection in onMount {#custom-startup-with-onmount}

To display the number of users online, open an `EventSource` connection and listen for messages in [`onMount(signal)`](api/component.md#lifetime). This method runs only in the browser.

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

On unmount, xmob aborts the signal first. Since we passed `signal` to `addEventListener`, the browser removes the listener. Then xmob calls the cleanup function returned by `onMount` and `events.close()` closes the connection.

An async `onMount` may return a cleanup function too. If the component unmounted while you were waiting, xmob runs that function immediately. Check `signal.aborted` before using a late result.

Put `onMount` on the component model itself. It can use services from providers. A prop change keeps the same model and won’t call `onMount` again. To reconnect when a URL changes, read the URL in [`autorun`](reactions.md#restart-work-when-inputs-change).

## Keep requests separate {#per-request-state}

Create `root` and define `Page` with that parent injector inside `createPage`. Each request gets its own `Project` value. A root created at module scope would be shared across requests.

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

### React server

Call `createPage` for every request. The `finally` block releases the injector whether `renderToString` returns HTML or throws.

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

Pass the container with the server HTML and the same `project` value used by `renderPage` to `attachPage`. Call the function it returns when you remove the page.

With streaming, keep the injector through the last `Suspense` retry. Call `destroy()` when the response finishes or aborts. [Solid uses different rendering and hydration functions](solid.md#hydrate-server-html).

## What if the framework renders twice? {#render-retries}

Two reads of a [computed getter](computed.md#when-the-cache-is-shared) in one synchronous `component()` render share a result. A second server render or hydration can produce a fresh object. Use its data to build the HTML so object identity won’t affect the markup. Server rendering and model preparation leave no subscriptions behind, even with `keepAlive`.

Constructors, getters and provider factories may run on each attempt. Both adapters wait to start `autorun`, `reaction` and `when` created while preparing a model or service. If the framework discards the render, those subscriptions never start. Once a component using a shared service mounts, the service activates once in the injector that registered it.

If the constructor needs the DOM, specify a [`fallback`](api/component.md#fallback). React and Solid render the placeholder on the server. With `fallback: null` the output stays empty until client mount.
