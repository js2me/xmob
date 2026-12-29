# Testing and debugging {#testing-and-troubleshooting}

You can test how a model handles new props or cancels a subscription without mounting a component. To check what appears on screen, run the view through the same Vite plugins as your app. That also exercises JSX tracking, constructor transforms and hydration.

For a bug you can reproduce in the browser, open [xmob in Chrome DevTools](devtools.md). Pick the mounted model, pin the field and repeat the steps that change it.

## Check that a row closes the old file {#test-a-model-without-a-renderer}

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

`row.update({ file: 'b.ts' })` replaces the entire set of props in one batch. It leaves the props object in place and removes `prefix` because the call omitted it. That’s why the log says `open b.ts` and never `open src/b.ts`. The final `close b.ts` confirms that `destroy()` stopped the subscription.

If the model needs services, pass `providers` or a parent `injector` in the third argument to `createModel`.

## Check that a discarded render never starts work {#test-preparation-and-activation}

By default `createModel` calls `onMount` right away. With `{ deferred: true }` you can test both paths a custom renderer takes. If it discards the model, it calls `destroy()` before activation. If it commits the view, it calls `injector.activate()` and later `destroy()` on unmount. Only the second model should call `start` and `stop`.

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

## Run Vitest with the app’s Vite plugins {#test-the-vite-integration}

If you keep a separate `vitest.config.ts`, merge in the app’s Vite config or register the same plugins in both files. For Solid, resolve browser packages in DOM tests and server packages in SSR tests.

The [example tests](../tests/vite-runtime.test.ts) compile the same JSX for React and Solid in production mode and click the buttons in each build. The [test with two bundles](../tests/microfrontends.test.ts) checks that a React host and a separately built Solid module see the same state.

## When a test or the UI behaves unexpectedly {#diagnose-common-failures}

| Symptom                                                                  | What to check                                                                                                                                                     |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`xmob() needs Vite`](errors/1.md)                                       | Check that [the plugin](vite.md) processes the file that imports `component` or `observer` in the app, test runner and server build.                              |
| The UI misses an update                                                  | Read the field in JSX. A primitive saved during setup won’t change. Make sure you write to the object that `observable` returned.                                 |
| A React component keeps showing old text                                 | If the function returns a primitive directly, use [explicit tracking](react.md#explicit-tracking).                                                                |
| A model uses a previous prop                                             | Read `this.props.id` in a getter or `autorun`. The constructor only ran once, so a field initialized from `id` still holds the first value.                       |
| The server sends a browser request                                       | Look for `fetch` in a field initializer, a call whose result you assign or a custom client. Start the request in [`onMount`](ssr.md#custom-startup-with-onmount). |
| [`No context`](errors/8.md)                                              | Call `inject` during construction or inside `injector.run`, before the first `await`.                                                                             |
| [`No provider …`](errors/11.md)                                          | Register the provider here or in a parent scope. Check that both sides use the same token object or a [shared token](modules.md#independent-bundles).             |
| [`Already destroyed`](errors/7.md) or `Injector destroyed`               | Cancel pending callbacks. Check the owner’s abort signal before asking it for another service.                                                                    |
| [`Circular computed`](errors/3.md) or [`Circular reaction`](errors/2.md) | Trace the reads. Does a getter eventually read itself? Does a reaction keep changing one of its own inputs?                                                       |

## Read a production error {#production-error-codes}

If a log says [`xmob 3`](errors/3.md), a computed getter tried to read itself. Follow the URL on the next line or find the number in the [error list](errors/index.md). Each entry shows how to reproduce and fix the problem and includes two optional AI prompts, one for diagnosis and one for the fix.

Development builds print the full message with the same URL. Production builds print just `xmob` and the number above the URL and skip [`enforceActions` warnings](actions.md#check-action-boundaries). Vite and other browser bundlers select the mode through `process.env.NODE_ENV`. A direct import in a browser without a global `process` uses production mode.

Both builds preserve errors from your code and the messages `WHEN_ABORTED`, `WHEN_CANCELLED`, `WHEN_TIMEOUT` and `FLOW_CANCELLED`.

## Compare updates in xmob and MobX {#compare-reactivity-with-mobx}

An `autorun` can print the correct total even if the getter ran twice. The [reactivity tests](../tests/reactivity/computed.test.ts) count getter calls and record each `autorun` separately to catch that extra work. The [batch cache tests](../tests/reactivity/computed-batch.test.ts) also check whether reads return the same object before and after a write and inside nested actions.

- Run `pnpm build && pnpm exec vitest run tests/reactivity` to test xmob.
- Run `pnpm test:mobx` to build the core and run the same tests in separate Vitest projects for xmob, MobX 6 and MobX 7. The [MobX 7 adapter](../scripts/mobx/mobx7.mjs) handles renamed exports.

The same command compares values, getter calls and `autorun` histories across 100 [generated dependency graphs](../scripts/mobx/graphs.mjs). Half the graphs use only boxes. The rest also read object fields, array indices, map keys and set membership. To try more graphs, run `node scripts/mobx/graphs.mjs 5000` after the build. Use `pnpm compare:mobx` for a separate [report of known differences](../scripts/mobx/differences.mjs). Its probes show where the runtimes still disagree.

CI runs `pnpm check` and `pnpm test:mobx`. Put tests that rely on xmob-only features outside `tests/reactivity`.

## Measure the cost of an update {#compare-runtime-performance}

From the repository root, run the [benchmarks](../scripts/mobx/cases.mjs) against your local xmob build and both pinned MobX versions.

```sh
pnpm bench
CHROME_BIN=google-chrome pnpm bench
```

The first command runs in Node.js. The second starts headless Chrome with a temporary profile. Set `CHROME_BIN` to the name or path of your Chrome executable.

The [runner](../scripts/mobx/bench.mjs) uses esbuild to create a production bundle for each library. It compares two equal native maps using `comparer.structural` in MobX 6 and `compareStructural` in xmob and MobX 7. It tries all six possible orders for the three libraries, with a fresh process for each measurement. After at least 120 ms of warmup per case, it times seven batches and takes their median. The table reports the median of those six medians in nanoseconds per operation. Smaller numbers mean faster runs.

Each time includes the synchronous work an update triggers. Updating one map key runs its subscriber. The batch test writes to one box 20 times and runs its subscriber once. The file test toggles a path in an observable set and filters 100 filenames.

The map traversal test overwrites one existing value and sums all 100 values in a `computed`. For `findIndex`, `findLast`, `findLastIndex`, `some` and `every`, the predicate visits all 100 entries. The decisive element is either at the far end or absent.

The benchmarks also cover direct reads of `computed` values with and without `keepAlive`, repeated and reordered dependencies, and array operations. In the price test, a getter sums all 100 prices after one changes. In two other tests, one `autorun` sums 100 or 1,000 independent boxes on every run.

Why does read order matter? Each reaction keeps a list of sources and their versions. If the next run reads them in the same order, xmob reuses the subscriptions and updates only the versions that changed. The sum still visits every item. The list costs memory per dependency, and changing the order can reduce the time saved.

The timer excludes setup, cleanup and assertions. Each case checks both the result and how often subscribers ran, so missing an update fails the test.

Compare results from the same run on an idle machine. Repeat the run if the numbers are close. These tests time synchronous JavaScript in one engine. Measure rendering, DOM updates, startup and memory separately. CI checks behavior and bundle sizes independently.

### Results from one run {#example-results}

We ran the local xmob build (graph protocol 4), MobX 6.16.1 and MobX 7.1.7 on Linux with an Intel Core i9-10900. Node.js 24.15.0 and headless Chrome 158.0.8127.107 both use V8. Each cell gives the median time in nanoseconds for one operation, including synchronous reactions. Other processes were using the CPU during these runs. Small differences can be due to background load.

| Operation                                               | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| ------------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| Create a store and read one field                       |     1,767 |       1,851 |       1,659 |       1,207 |         1,358 |         1,193 |
| Increment without subscribers                           |       166 |         259 |         211 |         112 |           213 |           156 |
| Increment with one `autorun`                            |       290 |         577 |         453 |         213 |           437 |           331 |
| Increment with `computed` and `autorun`                 |       478 |         981 |         699 |         400 |           666 |           564 |
| Increment with 100 subscribers                          |    12,275 |      25,806 |      17,470 |       9,984 |        19,580 |        15,798 |
| Batch 20 box writes                                     |       213 |         920 |         455 |         189 |           885 |           326 |
| Update one of 100 map keys                              |       209 |         509 |         365 |         195 |           422 |           325 |
| Recompute the sum of 100 items                          |       853 |       2,261 |       1,753 |         656 |         1,653 |         1,487 |
| Toggle a path and filter 100 files                      |     1,594 |       2,363 |       2,076 |       1,216 |         1,654 |         1,564 |
| Map 100 items                                           |     1,073 |       2,123 |       1,701 |         925 |         1,646 |         1,452 |
| Filter 100 items                                        |     1,582 |       2,779 |       2,311 |       1,379 |         2,194 |         2,091 |
| Use `find` to match item 100                            |     1,407 |       2,439 |       2,028 |       1,125 |         1,932 |         1,816 |
| Run `forEach` on 100 items                              |     1,468 |       2,415 |       2,089 |       1,241 |         2,010 |         1,903 |
| Change and sum 100 product prices                       |     8,439 |      11,569 |      10,830 |       6,427 |         9,439 |         8,962 |
| Read 100 boxes in one `autorun`                         |     1,550 |       3,126 |       2,917 |       1,513 |         2,730 |         2,585 |
| Read 1,000 boxes in one `autorun`                       |    18,658 |      27,630 |      26,838 |      15,279 |        24,257 |        23,555 |
| Read `computed` without subscribers                     |        22 |          81 |          53 |          20 |            74 |            47 |
| Read the sum of 100 boxes without subscribers           |       530 |       2,934 |       1,785 |         497 |         3,101 |         1,536 |
| Read `computed` with `keepAlive`                        |         6 |          14 |           8 |           7 |            12 |             9 |
| Reverse the order of 100 box reads                      |     4,361 |       3,168 |       2,989 |       4,490 |         2,853 |         2,728 |
| Read the same box after each of 100 reads               |     9,330 |       3,794 |       3,741 |       8,392 |         3,449 |         3,213 |
| Replace 100 array items                                 |    33,071 |       3,835 |       2,008 |      23,355 |         3,491 |         1,768 |
| Run `push` and `shift` on 100 items                     |     1,524 |       1,741 |       1,081 |       1,006 |         1,225 |           841 |
| Change an item and run `findLastIndex` on 100 items     |     1,965 |       2,559 |       2,076 |       1,653 |         1,979 |         1,806 |
| Change an item and run `findIndex` on 100 items         |     1,488 |       2,457 |       2,106 |       1,177 |         2,004 |         1,858 |
| Change an item and run `findLast` on 100 items          |     2,009 |       2,498 |       2,143 |       1,709 |         1,970 |         1,853 |
| Change an item and run `some` on 100 items              |     1,433 |       2,533 |       2,174 |       1,151 |         2,001 |         1,848 |
| Change an item and run `every` on 100 items             |     1,455 |       2,522 |       2,175 |       1,167 |         2,022 |         1,876 |
| Change one value and sum 100 entries via `Map.values()` |       629 |       9,776 |       9,373 |         581 |         8,500 |         8,483 |
| Structurally compare two equal 100-entry maps           |     2,421 |      22,583 |      21,397 |       2,478 |        19,974 |        19,834 |

In both runs xmob took less time than either MobX version to update a map and sum its values. MobX was faster at replacing 100 array items and at reading the same box between other reads. On ordinary extensible arrays, xmob uses the native `shift()` to move existing items in one operation.

## Check your changes locally {#check-the-repository}

`pnpm check` builds the packages, checks types and formatting, runs the tests and checks gzip size limits. `pnpm docs:build` type-checks the examples and builds this site with the embedded apps. Run `pnpm docs:serve` to preview it at `/xmob/`.
