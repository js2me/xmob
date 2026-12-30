# Testing and debugging {#testing-and-troubleshooting}

You can test how a model handles new props or cancels a subscription without mounting a component. To check what appears on screen, run the view through the same Vite plugins as your app. That also exercises JSX tracking, constructor transforms and hydration.

For a bug you can reproduce in the browser, open [xmob in Chrome DevTools](devtools.md). Pick the mounted model, pin the field and repeat the steps that change it.

## Testing prop updates and cleanup without a renderer {#test-a-model-without-a-renderer}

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

`update` replaces all props in one batch and preserves the props object. Check that omitted keys disappear before the next effect runs and that `destroy()` stops the last subscription.

If the model needs services, pass `providers` or a parent `injector` in the third argument to `createModel`.

## Check that a discarded render never starts work {#test-preparation-and-activation}

Use `deferred: true` to test a render that might be discarded. Neither startup nor cleanup should run for a discarded view. A committed view should run both once. By default `createModel` calls `onMount` immediately.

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

Timings include synchronous subscriber work. Updating a map key triggers its subscriber. In a batch, 20 writes to one box trigger one run. The filter benchmark toggles a value in an observable set and checks 100 strings for membership.

The map traversal test overwrites one existing value and sums all 100 values in a `computed`. For `findIndex`, `findLast`, `findLastIndex`, `some` and `every`, the predicate visits all 100 entries. The decisive element is either at the far end or absent.

The benchmarks also cover direct `computed` reads with and without `keepAlive`, repeated and reordered dependencies, and array operations. One getter sums `price` across 100 objects after one field changes. Two other tests use one `autorun` to sum 100 or 1,000 independent boxes per run.

Each reaction records which sources it reads and their versions. Repeated reads of the same source share one subscription, even when other reads occur in between. Reading the same sources in reverse order reuses the subscriptions. Summing a list still visits every item.

The timer excludes setup, cleanup and assertions. Each case checks both the result and how often subscribers ran, so missing an update fails the test.

Compare results from the same run on an idle machine. Repeat the run if the numbers are close. These tests time synchronous JavaScript in one engine. Measure rendering, DOM updates, startup and memory separately. CI checks behavior and bundle sizes independently.

### Results from one run {#example-results}

We ran the local xmob build (graph protocol 4), MobX 6.16.1 and MobX 7.1.11 on Linux with an Intel Core i9-10900. Node.js 24.15.0 and headless Chrome 158.0.8127.107 both use V8. Each cell gives the median time in nanoseconds for one operation, including synchronous reactions. Other processes were using the CPU during these runs. Small differences can be due to background load.

| Operation                                               | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| ------------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| Create a store and read one field                       |     1,554 |       1,737 |       1,662 |       1,084 |         1,263 |         1,129 |
| Increment without subscribers                           |       156 |         255 |         207 |         117 |           207 |           150 |
| Increment with one `autorun`                            |       373 |         588 |         432 |         280 |           403 |           332 |
| Increment with `computed` and `autorun`                 |       568 |         958 |         674 |         463 |           635 |           525 |
| Increment with 100 subscribers                          |    14,438 |      24,897 |      17,348 |      12,887 |        18,941 |        13,677 |
| Batch 20 box writes                                     |       270 |         878 |         441 |         266 |           803 |           302 |
| Update one of 100 map keys                              |       276 |         472 |         370 |         265 |           390 |           312 |
| Recompute the sum of 100 items                          |       950 |       2,050 |       1,724 |         728 |         1,586 |         1,454 |
| Update a `Set` and filter 100 strings                   |     1,785 |       2,194 |       2,070 |       1,423 |         1,588 |         1,546 |
| Map 100 items                                           |     1,103 |       1,994 |       1,701 |       1,023 |         1,549 |         1,438 |
| Filter 100 items                                        |     1,615 |       2,640 |       2,226 |       1,375 |         2,117 |         2,011 |
| Use `find` to match item 100                            |     1,416 |       2,338 |       2,023 |       1,190 |         1,884 |         1,755 |
| Run `forEach` on 100 items                              |     1,502 |       2,358 |       2,040 |       1,305 |         1,967 |         1,845 |
| Update one field and sum `price` across 100 objects     |     7,909 |      11,053 |      11,059 |       6,430 |         8,777 |         8,809 |
| Read 100 boxes in one `autorun`                         |     1,755 |       2,925 |       3,032 |       1,707 |         2,671 |         2,894 |
| Read 1,000 boxes in one `autorun`                       |    16,669 |      25,932 |      27,816 |      15,983 |        23,583 |        26,295 |
| Read `computed` without subscribers                     |        20 |          76 |          58 |          14 |            67 |            56 |
| Read the sum of 100 boxes without subscribers           |       435 |       2,729 |       2,164 |         416 |         2,977 |         1,951 |
| Read `computed` with `keepAlive`                        |         6 |          14 |           7 |           6 |            12 |             9 |
| Reverse the order of 100 box reads                      |     1,843 |       3,120 |       3,278 |       1,787 |         2,775 |         2,956 |
| Read the same box after each of 100 reads               |     2,569 |       3,772 |       4,110 |       2,203 |         3,364 |         3,534 |
| Replace 100 array items                                 |       929 |       3,563 |       1,954 |         717 |         3,284 |         1,711 |
| Run `push` and `shift` on 100 items                     |       838 |       1,610 |       1,017 |         665 |         1,184 |           801 |
| Change an item and run `findLastIndex` on 100 items     |     1,937 |       2,344 |       2,023 |       1,666 |         1,879 |         1,723 |
| Change an item and run `findIndex` on 100 items         |     1,432 |       2,347 |       2,037 |       1,216 |         1,952 |         1,799 |
| Change an item and run `findLast` on 100 items          |     1,983 |       2,378 |       2,138 |       1,710 |         1,924 |         1,801 |
| Change an item and run `some` on 100 items              |     1,435 |       2,367 |       2,085 |       1,211 |         1,932 |         1,814 |
| Change an item and run `every` on 100 items             |     1,489 |       2,366 |       2,109 |       1,243 |         1,986 |         1,848 |
| Change one value and sum 100 entries via `Map.values()` |       700 |       9,516 |       9,318 |         647 |         8,188 |         8,302 |
| Structurally compare two equal 100-entry maps           |     3,158 |      20,653 |      20,025 |       3,266 |        19,030 |        18,640 |

In this run, xmob had a lower median time than MobX 7.1.11 for all 30 operations in both environments. The array benchmark replaces 100 items. A separate compatibility test checks that `replace()` accepts 150,000 items and returns the previous values.

## Check your changes locally {#check-the-repository}

`pnpm check` builds the packages, checks types and formatting, runs the tests and checks gzip size limits. `pnpm docs:build` type-checks the examples and builds this site with the embedded apps. Run `pnpm docs:serve` to preview it at `/xmob/`.
