# Signals and effects

A signal is a callable value. Use `signal()` for a single writable value and `computed()` for a value derived from other reads. Both work with [observable stores](stores.md). Import these functions from `@xmob/core/signals`.

## Read and update values

```ts
import { batch, computed, effect, signal } from '@xmob/core/signals';

const files = signal(5);
const reviewed = signal(0);
const remaining = computed(() => files() - reviewed());
const log = effect(() => console.log(remaining()));

batch(() => {
  files.set(8);
  reviewed.update((n) => n + 1);
});
log.destroy();
```

Signals and observable stores share tracking, including batched updates. A signal compares writes with `Object.is` by default. Pass `{ equal }` for custom equality. `asReadonly()` exposes only the read function. To change an array stored in a signal, assign a new array or use an observable collection.

Computed signals are lazy. Tracked reads use the observable dependency graph. Standalone reads reuse a value between writes without leaving a subscription behind. Effects run synchronously when the outer batch ends. Register cleanup synchronously with `onCleanup` to release resources before the next execution and on destruction.

## Combine signals and stores

```ts
import { observable } from '@xmob/core';
import { computed, effect, signal } from '@xmob/core/signals';

const files = observable.array(['index.ts']);
const query = signal('ts');
const matches = computed(() => files.filter((name) => name.includes(query())));
const log = effect(() => console.log(matches()));

files.push('logo.png');
query.set('png');
log.destroy();
```

Reading `matches()` tracks the observable array and the query in the same graph. The [core computed value](computed.md) uses `.get()` and accepts `equals`. A computed signal is called as a function and accepts `equal`.

## Restart work when inputs change

An effect tracks synchronous reads. Read the prop before the first asynchronous step, then attach a cleanup to the current run. Here a new file ID aborts the old request. Closing the model aborts the last request too.

```tsx
import { component } from '@xmob/core';
import { effect, signal } from '@xmob/core/signals';

class Preview {
  text = signal('Loading…');

  constructor(readonly props: { id: string }) {
    effect((onCleanup) => {
      const id = props.id;
      const controller = new AbortController();
      const { signal } = controller;
      onCleanup(() => controller.abort());
      this.text.set('Loading…');

      fetch('/files/' + encodeURIComponent(id), { signal })
        .then((response) => {
          if (!response.ok) throw new Error('File unavailable');
          return response.text();
        })
        .then((text) => {
          if (!signal.aborted) this.text.set(text);
        })
        .catch(() => {
          if (!signal.aborted) this.text.set('Unable to load this file');
        });
    });
  }
}

export const FilePreview = component(Preview, (model) => <pre>{model.text()}</pre>);
```

The request is inside an effect callback. The effect owns cancellation for each run. The [constructor transform](vite.md#constructor-calls) applies only to standalone calls in the constructor.

## Choose an effect owner

- Inside a model or service, `effect` joins the current injector by default.
- Outside an injection context, keep the returned `EffectRef` and call `destroy()`, or pass `{ injector }`.
- Use `{ manualCleanup: true }` when you intentionally own the lifetime. Capture dependencies in advance if the effect can outlive the injector.
- `untracked(() => value())` reads a signal without making it a dependency of the surrounding effect.
