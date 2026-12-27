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

## Production error codes

The core reports descriptive errors during development. Production builds use the codes below and omit `enforceActions` warnings. Browser bundlers such as Vite select the mode via `process.env.NODE_ENV`. Direct browser imports without a global `process` use production mode.

| Code      | Development message  | What to check                                                             |
| --------- | -------------------- | ------------------------------------------------------------------------- |
| `xmob 1`  | `xmob() needs Vite`  | Enable the [Vite plugin](vite.md) for the module that defines the view.   |
| `xmob 2`  | `Circular reaction`  | Break the loop of writes between reactions.                               |
| `xmob 3`  | `Circular computed`  | Check for a getter depending on itself, including through other getters.  |
| `xmob 4`  | `No setter`          | Provide a setter or write to the source observable.                       |
| `xmob 5`  | `No observable`      | Check the target and property passed to `getAtom` or an observation hook. |
| `xmob 6`  | `Already observable` | Assign the existing field directly instead of extending it again.         |
| `xmob 7`  | `Already destroyed`  | Check the lifetime of the injector.                                       |
| `xmob 8`  | `No context`         | Call `inject` inside a model, provider or `injector.run`.                 |
| `xmob 9`  | `Already resolved …` | Register overrides before resolving the token.                            |
| `xmob 10` | `Circular …`         | Check whether a provider directly or indirectly requests itself.          |
| `xmob 11` | `No provider …`      | Check the token identity and provider scope.                              |

Errors thrown by your own code pass through unchanged. `WHEN_ABORTED`, `WHEN_CANCELLED`, `WHEN_TIMEOUT` and `FLOW_CANCELLED` keep their messages in both modes.

## Compare reactivity with MobX

The [reactivity suite](../tests/reactivity/computed.test.ts) checks public store behavior. For example, it records every `autorun` execution and counts getter calls separately. This catches redundant computation even when the final value is correct.

- `pnpm build && pnpm exec vitest run tests/reactivity` runs the suite on xmob.
- `pnpm test:mobx` runs the same assertions on the pinned MobX 6 and 7 releases. Each version runs in its own Vitest project. The [MobX 7 adapter](../scripts/mobx/mobx7.mjs) maps the renamed exports. Both versions are development dependencies of the workspace only.

CI runs both checks. Keep tests for xmob-specific features outside `tests/reactivity`.

## Check the repository

Run `pnpm check` for package builds, type checks, tests, gzip budgets and formatting. Run `pnpm docs:build` to type-check the guide examples and build the documentation with embedded apps. Use `pnpm docs:serve` to inspect the output at `/xmob/`.
