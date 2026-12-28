# Testing and troubleshooting

Start with the model and add a renderer test for the view. A model test can check state transitions and cancellation without a browser. To verify JSX tracking, constructor transforms or hydration, run the framework's Vite pipeline.

Use [xmob DevTools for Chrome](devtools.md) to inspect mounted models, watch individual fields and trace writes in a running development build.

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

| Symptom                                                                  | What to check                                                                                                                                              |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`xmob() needs Vite`](errors/1.md)                                       | The module importing `component` or `observer` must pass through [the plugin](vite.md). Verify the server and test configurations too.                     |
| A change never appears in the UI                                         | Read the observable inside JSX. Avoid a primitive snapshot created during setup. Check that the updated object is the observable returned by `observable`. |
| A React function returns stale text                                      | For a primitive-only return, try [explicit tracking](react.md#explicit-tracking).                                                                          |
| A model keeps old props                                                  | Read `this.props.id` in a getter or `autorun` callback. Updating props keeps the instance and preserves its other fields.                                  |
| A fetch runs on the server                                               | Check for a field initializer, an assigned result or a custom client. Move it to [`onMount`](ssr.md#custom-startup-with-onmount).                          |
| [`No context`](errors/8.md)                                              | Resolve the dependency synchronously during construction or inside `injector.run`, before any `await`.                                                     |
| [`No provider …`](errors/11.md)                                          | Register the provider on the same scope or an ancestor. Use the same token object or a [shared token](modules.md#independent-bundles).                     |
| [`Already destroyed`](errors/7.md) or `Injector destroyed`               | Stop late callbacks and check the owner's abort signal before resolving another service.                                                                   |
| [`Circular computed`](errors/3.md) or [`Circular reaction`](errors/2.md) | Look for a getter reading itself or an effect repeatedly writing the field it reads.                                                                       |

## Production error codes

Open the link in the error or look up the number in the [error code reference](errors/index.md). Each page includes a reproduction, a fix and separate AI prompts for diagnosis and repair. For example, [`xmob 3`](errors/3.md) identifies a recursive computed getter.

Development builds include the full message. Production builds use `xmob` followed by the code and omit [`enforceActions` warnings](actions.md#check-action-boundaries). Both include the same documentation URL on the next line. Browser bundlers such as Vite select the mode via `process.env.NODE_ENV`. Direct browser imports without a global `process` use production mode.

Errors thrown by your own code pass through unchanged. `WHEN_ABORTED`, `WHEN_CANCELLED`, `WHEN_TIMEOUT` and `FLOW_CANCELLED` keep their messages in both modes.

## Compare reactivity with MobX

The [reactivity suite](../tests/reactivity/computed.test.ts) checks public store behavior. For example, it records every `autorun` execution and counts getter calls separately. This catches redundant computation even when the final value is correct. The [batch cache tests](../tests/reactivity/computed-batch.test.ts) also compare object identity before and after writes and across nested actions.

- `pnpm build && pnpm exec vitest run tests/reactivity` runs the suite on xmob.
- `pnpm test:mobx` runs the same assertions on the pinned MobX 6 and 7 releases. Each version runs in its own Vitest project. The [MobX 7 adapter](../scripts/mobx/mobx7.mjs) maps the renamed exports. Both versions are development dependencies of the workspace only.

CI runs both checks. Keep tests for xmob-specific features outside `tests/reactivity`.

## Compare runtime performance

Run the [same workloads](../scripts/mobx/cases.mjs) against the local build of xmob and the pinned MobX releases from the repository root.

```sh
pnpm bench
CHROME_BIN=google-chrome pnpm bench
```

The first command uses Node.js. The second runs Chrome headlessly with a temporary profile. Replace `google-chrome` with the path to the executable on your system.

The [runner](../scripts/mobx/bench.mjs) bundles the same imports with esbuild in production mode. It runs all six orderings of the three libraries, starting a fresh process for each measurement. Each case warms up for at least 120 ms, then times seven batches. The table shows the median of the six run medians in nanoseconds per operation. Lower values mean less elapsed time.

Each row covers a complete operation. For example, updating a map key includes running the affected subscriber. The batch case writes to a box 20 times and runs one subscriber. The file case toggles a path in an observable set and filters 100 file names.

The last three cases measure the cost of reading many dependencies in a stable order. The price case changes one observable field and runs a `computed` that sums all 100 prices. In the box cases, a single `autorun` reads and sums 100 or 1,000 independent boxes after each write. All three cases rotate through the inputs so every item changes in turn.

xmob keeps an ordered list of sources and their versions for each reaction. When the next run reads the same sources in order, xmob reuses the subscriptions and updates only the changed versions. The sum still visits every item. This shortcut uses extra memory per dependency, and a change in read order can reduce the speedup.

Setup, disposal and assertions run outside the timed intervals. The assertions check results and subscriber counts so skipped updates cannot count as speedups.

Compare libraries within one invocation on an idle machine. Repeat close results. These tests cover synchronous JavaScript work in a single engine. Rendering, DOM updates, application startup and memory use need separate measurements. CI checks behavior and bundle sizes independently of the timing results.

### Example results

These measurements used the local xmob build with graph protocol 4, MobX 6.16.1 and MobX 7.1.7 on Linux with an Intel Core i9-10900. Both Node.js 24.15.0 and headless Chrome 158.0.8127.107 use V8. Values are median nanoseconds per operation, including any synchronous reactions.

| Operation                               | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| --------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| Create a store and read one field       |     1,711 |       1,816 |       1,726 |       1,165 |         1,305 |         1,140 |
| Increment without subscribers           |       169 |         261 |         207 |         121 |           213 |           159 |
| Increment with one `autorun`            |       349 |         573 |         425 |         272 |           420 |           330 |
| Increment with `computed` and `autorun` |       522 |         955 |         689 |         437 |           646 |           553 |
| Increment with 100 subscribers          |    11,734 |      25,548 |      16,919 |       9,679 |        19,432 |        15,653 |
| Batch 20 box writes                     |       265 |         918 |         449 |         246 |           854 |           320 |
| Update one of 100 map keys              |       262 |         481 |         353 |         251 |           408 |           309 |
| Recompute the sum of 100 items          |       921 |       2,168 |       1,813 |         676 |         1,670 |         1,484 |
| Toggle a path and filter 100 files      |     1,563 |       2,363 |       2,006 |       1,289 |         1,648 |         1,550 |
| Map 100 items                           |     1,118 |       2,059 |       1,700 |         954 |         1,599 |         1,444 |
| Filter 100 items                        |     1,607 |       2,668 |       2,358 |       1,356 |         2,203 |         2,045 |
| Find the last item among 100            |     1,452 |       2,419 |       2,084 |       1,170 |         1,941 |         1,828 |
| Run `forEach` on 100 items              |     1,495 |       2,394 |       2,108 |       1,270 |         2,051 |         1,913 |
| Change and sum 100 product prices       |     8,727 |      11,281 |      10,880 |       6,549 |         8,990 |         8,566 |
| Read 100 boxes in one `autorun`         |     1,578 |       3,058 |       2,925 |       1,569 |         2,741 |         2,580 |
| Read 1,000 boxes in one `autorun`       |    19,569 |      26,818 |      27,360 |      15,033 |        24,221 |        23,290 |

In this run, xmob took less time than both MobX versions on all 15 update workloads. Compared with MobX 7, summing 100 product prices took about 20% less time in Node.js and 24% less in Chrome. Reading 1,000 boxes in one `autorun` took about 28% less time in Node.js and 35% less in Chrome.

Store creation was close. xmob took 15 ns less than MobX 7 in Node.js and 25 ns more in Chrome. Differences this small can change direction between runs.

## Check the repository

Run `pnpm check` for package builds, type checks, tests, gzip budgets and formatting. Run `pnpm docs:build` to type-check the guide examples and build the documentation with embedded apps. Use `pnpm docs:serve` to inspect the output at `/xmob/`.
