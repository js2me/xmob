# Testing and troubleshooting

Start with the model and add a renderer test for the view. A model test can check state transitions and cancellation without a browser. To verify JSX tracking, constructor transforms or hydration, run the framework's Vite pipeline.

## Test a model without a renderer

```ts
import { createModel } from '@xmob/core/model';
import { autorun } from '@xmob/core';
import { expect, test } from 'vitest';

test('updates the same model and stops the subscription on destroy', () => {
  const log: string[] = [];

  class Row {
    constructor(readonly props: { file: string; prefix?: string }) {
      autorun(({ onCleanup }) => {
        const name = (props.prefix ?? '') + props.file;
        log.push('open ' + name);
        onCleanup(() => log.push('close ' + name));
      });
    }
  }

  const row = createModel(Row, { file: 'a.ts', prefix: 'src/' });
  const props = row.model.props;
  try {
    row.update({ file: 'b.ts' });
    expect(row.model.props).toBe(props);
    expect(props.prefix).toBeUndefined();
  } finally {
    row.destroy();
  }

  expect(log).toEqual(['open src/a.ts', 'close src/a.ts', 'open b.ts', 'close b.ts']);
});
```

`update` takes the complete next props object. It removes omitted keys and batches the changes. The model keeps the same props identity. You can pass `providers` or a parent `injector` in the third argument.

## Test preparation and activation

A headless model starts immediately by default. Pass `{ deferred: true }` to prepare one without running its model hook. A custom renderer calls `injector.activate()` when it commits and `destroy()` when it discards or unmounts the model.

```ts
import { createModel } from '@xmob/core/model';
import { expect, test, vi } from 'vitest';

test('a discarded model never starts', () => {
  const start = vi.fn();
  const stop = vi.fn();

  class Panel {
    onMount() {
      start();
      return stop;
    }
  }

  const discarded = createModel(Panel, {}, { deferred: true });
  discarded.destroy();
  expect(start).not.toHaveBeenCalled();

  const committed = createModel(Panel, {}, { deferred: true });
  committed.injector.activate();
  committed.destroy();
  expect(start).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledTimes(1);
});
```

## Test the Vite integration

Use the same plugin configuration for Vitest as for the app. A separate `vitest.config.ts` needs its own plugins or a merge with the Vite config. With Solid, use browser resolution for DOM tests and server resolution for SSR tests.

The [production example tests](../tests/vite-runtime.test.ts) build the same JSX for each framework and click the resulting controls. The [independent bundle test](../tests/microfrontends.test.ts) verifies shared state across a React host and a Solid remote.

## Diagnose common failures

| Symptom                                     | What to check                                                                                                                                              |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `xmob() needs Vite`                         | The module importing `component` or `observer` must pass through [the plugin](vite.md). Verify the server and test configurations too.                     |
| A change never appears in the UI            | Read the observable inside JSX. Avoid a primitive snapshot created during setup. Check that the updated object is the observable returned by `observable`. |
| A React function returns stale text         | For a primitive-only return, try [explicit tracking](react.md#explicit-tracking).                                                                          |
| A model keeps old props                     | Read `this.props.id` in a getter or `autorun` callback. Updating props keeps the instance and preserves its other fields.                                  |
| A fetch runs on the server                  | Check for a field initializer, an assigned result or a custom client. Move it to [`onMount`](ssr.md#custom-startup-with-onmount).                          |
| `No context`                                | Resolve the dependency synchronously during construction or inside `injector.run`, before any `await`.                                                     |
| `No provider …`                             | Register the provider on the same scope or an ancestor. Use the same token object or a [shared token](modules.md#independent-bundles).                     |
| `Already destroyed` or `Injector destroyed` | Stop late callbacks and check the owner's abort signal before resolving another service.                                                                   |
| `Circular computed` or `Circular reaction`  | Look for a getter reading itself or an effect repeatedly writing the field it reads.                                                                       |

## Check the repository

Run `pnpm check` for package builds, type checks, tests, gzip budgets and formatting. Run `pnpm docs:build` to type-check the guide examples and build the documentation with embedded apps. Use `pnpm docs:serve` to inspect the output at `/xmob/`.
