# Testing and debugging {#testing-and-troubleshooting}

You can test how a model handles new props or cancels a subscription without mounting a component. To check what appears on screen, run the view through the same Vite plugins as your app. That also exercises JSX tracking, constructor transforms and hydration.

For a bug you can reproduce in the browser, open [xmob in Chrome DevTools](devtools.md). Pick the mounted model, pin the field and repeat the steps that change it.

## Testing prop updates and cleanup without a renderer {#test-a-model-without-a-renderer}

The `Row` model simulates opening and closing files. After a prop change, expect `close src/a.ts` followed by `open b.ts`. The new filename should have no `src/` prefix.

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

`row.update` changes the same `props` object in one action. By the next run of `autorun`, the `prefix` key is gone. Calling `row.destroy()` stops the subscription and the cleanup function logs `close b.ts`.

If the model needs services, pass `providers` or a parent `injector` in the third argument to `createModel`.

## Check that a discarded render never starts work {#test-preparation-and-activation}

By default, [`createModel`](api/create-model.md#parameters) immediately calls [`onMount`](api/component.md#lifetime). Set `deferred: true` to wait for `injector.activate()`. Closing `discarded` before activation should run neither startup nor cleanup. Activating and then closing `committed` should log `start` and `stop` once each.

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

| Symptom                                  | What to check                                                                                                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`xmob() needs Vite`](errors/1.md)       | Check that [the plugin](vite.md) processes the file that imports `component` or `observer` in the app, test runner and server build.                     |
| The UI misses an update                  | Read the field in JSX. A primitive saved during setup won’t change. Make sure you write to the object that `observable` returned.                        |
| A React component keeps showing old text | If the function returns a primitive directly, use [explicit tracking](react.md#explicit-tracking).                                                       |
| A model uses a previous prop             | Read `this.props.id` in a getter or `autorun`. The constructor only ran once, so a field initialized from `id` still holds the first value.              |
| The server sends a browser request       | Look for `fetch` in a field initializer, a call whose result you assign or a custom client. Start the request in [`onMount`](api/component.md#lifetime). |
| [`No context`](errors/8.md)              | Call `inject.get` during construction or inside `injector.run`, before the first `await`.                                                                |
| [`No provider …`](errors/11.md)          | Register the provider here or in a parent scope. Check that both sides use the same token object or a [shared token](modules.md#independent-bundles).    |
| [`Already destroyed`](errors/7.md)       | Cancel pending callbacks. Check that `injector.signal.aborted` is `false` before the next lookup.                                                        |
| [`Circular computed`](errors/3.md)       | Check whether a getter reads itself directly or through another getter.                                                                                  |
| [`Circular reaction`](errors/2.md)       | Check whether a reaction changes one of its own inputs or two reactions keep triggering each other.                                                      |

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

The 45 cases include 38 core operations and seven application workloads. In the selection test, 1,000 rows each have a computed flag. Only the old and new selections should trigger their subscribers. The scrolling test moves a 20-row window by one row and sums the visible IDs. It does no layout or rendering.

The timer covers the operation named in each row. For example, starting and stopping an `autorun` includes both its first read of ten boxes and disposal. The runner prepares the inputs before timing and checks the result and subscriber counts after each batch. In the `reaction` test, the expression runs on every write and the effect runs on every tenth write.

Compare results from the same run on an idle machine. Repeat the run if the numbers are close. These tests time synchronous JavaScript in one engine. Measure rendering, DOM updates, startup and memory separately. CI checks behavior and bundle sizes independently.

### Results from one run {#example-results}

We ran the local xmob build (graph protocol 4), MobX 6.16.1 and MobX 7.1.11 on Linux with an Intel Core i9-10900. Node.js 24.15.0 and headless Chrome 158.0.8127.107 both use V8. Each cell gives the median time in nanoseconds for one operation, including synchronous reactions. Other processes were using the CPU during these runs. Small differences can be due to background load.

| Operation                                               | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| ------------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| Create a store and read one field                       |     1,746 |       1,881 |       2,170 |       1,288 |         1,403 |         1,333 |
| Increment without subscribers                           |       174 |         277 |         261 |         139 |           233 |           168 |
| Increment with one `autorun`                            |       425 |         615 |         525 |         311 |           452 |           369 |
| Increment with `computed` and `autorun`                 |       666 |       1,012 |         832 |         501 |           689 |           598 |
| Increment with 100 subscribers                          |    16,833 |      27,095 |      18,498 |      14,118 |        20,534 |        15,181 |
| Batch 20 box writes                                     |       310 |       1,050 |         487 |         297 |           884 |           345 |
| Update one of 100 map keys                              |       299 |         561 |         384 |         305 |           429 |           350 |
| Recompute the sum of 100 items                          |     1,071 |       2,262 |       1,994 |         841 |         1,736 |         1,625 |
| Update a `Set` and filter 100 strings                   |     1,952 |       2,478 |       2,263 |       1,565 |         1,748 |         1,711 |
| Map 100 items                                           |     1,264 |       2,174 |       1,877 |       1,119 |         1,723 |         1,580 |
| Filter 100 items                                        |     1,846 |       2,867 |       2,485 |       1,494 |         2,335 |         2,216 |
| Use `find` to match item 100                            |     1,577 |       2,725 |       2,164 |       1,333 |         2,058 |         1,918 |
| Run `forEach` on 100 items                              |     1,632 |       2,647 |       2,262 |       1,401 |         2,153 |         2,112 |
| Update one field and sum `price` across 100 objects     |     9,227 |      12,340 |      12,275 |       6,948 |         9,495 |        10,280 |
| Read 100 boxes in one `autorun`                         |     1,982 |       3,301 |       3,327 |       1,820 |         2,852 |         3,176 |
| Read 1,000 boxes in one `autorun`                       |    17,988 |      29,177 |      30,582 |      17,759 |        25,903 |        28,210 |
| Read `computed` without subscribers                     |        26 |          91 |          67 |          16 |            73 |            64 |
| Read the sum of 100 boxes without subscribers           |       531 |       3,146 |       2,440 |         470 |         3,371 |         2,343 |
| Read `computed` with `keepAlive`                        |         6 |          14 |           8 |           7 |            13 |             9 |
| Reverse the order of 100 box reads                      |     2,040 |       3,509 |       3,490 |       2,057 |         2,982 |         3,302 |
| Read the same box after each of 100 reads               |     2,832 |       4,217 |       4,385 |       2,816 |         3,665 |         3,850 |
| Replace 100 array items                                 |     1,078 |       3,925 |       2,143 |         863 |         3,563 |         1,918 |
| Run `push` and `shift` on 100 items                     |       944 |       1,860 |       1,109 |         797 |         1,389 |           862 |
| Change an item and run `findLastIndex` on 100 items     |     2,144 |       2,575 |       2,186 |       1,907 |         2,339 |         1,899 |
| Change an item and run `findIndex` on 100 items         |     1,625 |       2,598 |       2,219 |       1,406 |         2,414 |         1,976 |
| Change an item and run `findLast` on 100 items          |     2,121 |       2,828 |       2,248 |       1,936 |         2,119 |         1,935 |
| Change an item and run `some` on 100 items              |     1,558 |       2,809 |       2,260 |       1,371 |         2,141 |         1,932 |
| Change an item and run `every` on 100 items             |     1,613 |       2,627 |       2,167 |       1,443 |         2,165 |         2,072 |
| Change one value and sum 100 entries via `Map.values()` |       778 |      10,895 |      10,632 |         774 |         9,194 |         9,227 |
| Structurally compare two equal 100-entry maps           |     3,552 |      25,144 |      22,842 |       3,886 |        21,977 |        20,544 |
| Update a chain of 20 `computed` values                  |     3,625 |       6,402 |       4,789 |       3,680 |         5,349 |         4,451 |
| Update 32 `computed` branches and sum their values      |     7,496 |      10,147 |       7,399 |       7,531 |         8,162 |         6,750 |
| Switch between two groups of 100 boxes                  |    33,219 |      14,094 |      15,134 |      28,764 |        13,685 |        13,757 |
| Run a `reaction` effect on every tenth write            |       214 |         440 |         317 |         195 |           361 |           275 |
| Start and stop an `autorun` that reads 10 boxes         |     4,308 |       1,863 |       1,890 |       3,050 |         1,600 |         1,641 |
| Add or delete one observed `Map` key                    |       640 |       1,199 |         936 |         521 |           991 |           752 |
| Create a deep observable array of 100 objects           |   227,228 |     337,039 |     194,176 |     168,267 |       222,007 |       133,676 |
| Create a shallow observable array of 100 objects        |     1,237 |       2,712 |       2,127 |       1,206 |         2,332 |         1,996 |
| Recalculate the total and discount for 100 cart items   |    17,806 |      26,438 |      24,434 |      15,304 |        19,498 |        18,660 |
| Change the search term and filter 1,000 products        |   124,749 |     149,915 |     152,524 |     104,616 |       132,371 |       129,506 |
| Change the selected row among 1,000 rows                |   223,034 |     335,436 |     234,954 |     172,564 |       244,188 |       209,278 |
| Shift a 20-row window over 1,000 rows                   |     8,363 |       3,901 |       3,342 |       6,521 |         2,959 |         2,691 |
| Edit one field and validate a 20-field form             |     6,147 |       6,077 |       4,352 |       5,421 |         4,761 |         3,834 |
| Update 20 of 1,000 quotes in one action                 |     6,558 |      12,181 |       6,798 |       5,377 |         9,027 |         6,311 |
| Take a `toJS` snapshot of 100 nested records            |   757,956 |     276,294 |     266,473 |     468,336 |       205,684 |       223,820 |

In this run, xmob recorded a lower median time than MobX 7.1.11 in 38 of 45 cases in Node.js and 36 of 45 in Chrome.

The array benchmark replaces 100 items. A separate compatibility test checks that `replace()` accepts 150,000 items and returns the previous values.

## Check your changes locally {#check-the-repository}

`pnpm check` builds the packages, checks types and formatting, runs the tests and checks gzip size limits. `pnpm docs:build` checks the example types and builds the site with the embedded apps. It also compares the pages, sections, links and examples across languages. Run `pnpm docs:serve` to preview it at `/xmob/`.
