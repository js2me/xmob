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

For [an uncaught exception in `autorun`](errors/12.md), production logs only the URL. In development, the console shows the subscription name and the original exception. Pass `onError` to receive that exception in either build.

Both builds preserve the messages `WHEN_ABORTED`, `WHEN_CANCELLED`, `WHEN_TIMEOUT` and `FLOW_CANCELLED`.

## Compare updates in xmob and MobX {#compare-reactivity-with-mobx}

An `autorun` can print the correct total even if the getter ran twice. The [reactivity tests](../tests/reactivity/computed.test.ts) count getter calls and record each `autorun` separately to catch that extra work. The [batch cache tests](../tests/reactivity/computed-batch.test.ts) also check whether reads return the same object before and after a write and inside nested actions.

- Run `pnpm build && pnpm exec vitest run tests/reactivity` to test xmob.
- Run `pnpm test:mobx` to build the core and run the same tests in separate Vitest projects for xmob, MobX 6 and MobX 7. The [MobX 7 adapter](../scripts/mobx/mobx7.mjs) handles renamed exports.

The same command compares values, getter calls and `autorun` histories across 100 [generated dependency graphs](../scripts/mobx/graphs.mjs). Half the graphs use only boxes. The rest also read object fields, array indices, map keys and set membership. To try more graphs, run `node scripts/mobx/graphs.mjs 5000` after the build. Use `pnpm compare:mobx` for a separate [report of known differences](../scripts/mobx/differences.mjs). Its probes show where the runtimes still disagree.

CI runs `pnpm check` and `pnpm test:mobx`. Put tests that rely on xmob-only features outside `tests/reactivity`.

### Known differences {#known-differences}

These are the results of the ten examples in `pnpm compare:mobx` for MobX 6.16.1 and 7.1.11. Counts and sequences refer to those examples.

| Behavior                                                                             | xmob                       | MobX 6 / 7                 |
| ------------------------------------------------------------------------------------ | -------------------------- | -------------------------- |
| Incoming value passed to `equals` on a deep box write                                | Original object            | Observable copy            |
| Getter calls when a branch reorders computed dependencies                            | 2                          | 1                          |
| Calls when a computed setter invokes itself once                                     | 2                          | 1                          |
| Structural comparison of maps with separate, equal object keys                       | `false`                    | `true`                     |
| Stable references to `push` and `shift` on the same array                            | `false`                    | `true`                     |
| States seen by `autorun` during `[1, 2].fill(3)`                                     | `[1, 2] → [3, 3]`          | `[1, 2] → [3, 2] → [3, 3]` |
| `sort()` and `reverse()` inside an observed computed getter                          | Allowed                    | Throw                      |
| Runs including the initial read after `splice` and `sort` leave the values unchanged | 1                          | 3                          |
| `Number(box)` and `String(total)` for a box holding `2` and a computed triple        | `NaN`, `"[object Object]"` | `2`, `"6"`                 |
| `toJS` copies enumerable symbol keys                                                 | `false`                    | `true`                     |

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

For a reaction with `d` previous dependencies and `r` reads in the current run, updating its subscriptions takes `O(d + r)` time on average. Each read marks a link. At the end of the run xmob removes unused links in a single pass. This estimate excludes the work of getters and callbacks.

On a standalone write outside an `action` or `transaction`, xmob can check the version of a shared `computed` immediately. The `computed` must be the only direct reader of the source, and its cached reader must be an active reaction. A single subscriber is enough. If its value stays equal, xmob skips the subscriber traversal. Batched writes keep their usual lazy evaluation. If a getter or hook schedules work during that check, xmob queues the existing readers first.

The 45 cases include 38 core operations and seven application workloads. In the selection test, 1,000 rows each have a computed flag. Only the old and new selections should trigger their subscribers. The scrolling test moves a 20-row window by one row and sums the visible IDs. It does no layout or rendering.

Comparing a shared ID with each row ID can still run all 1,000 getters. To limit the work to the two affected rows, store the selected key in an `observable.map` and read it with `has(id)`.

```ts
import { autorun, computed, observable } from '@xmob/core';

const selected = observable.map([[0, true]]);
let checks = 0;
const stops = Array.from({ length: 1_000 }, (_, id) => {
  const active = computed(() => {
    checks++;
    return selected.has(id);
  });
  return autorun(() => active.get());
});

checks = 0;
selected.replace([[73, true]]);
console.log(checks); // 2
stops.forEach((stop) => stop());
```

If many callbacks need the same value, one `reaction` can read it once per update and pass it to the entire group. Only the first function tracks dependencies. Use separate reactions for independent dependencies, cleanup or error handling. A thrown error interrupts the loop.

```ts
import { observable, reaction } from '@xmob/core';

const price = observable.box(10);
const labels = new Array<number>(1_000);
const listeners = new Set(
  Array.from({ length: labels.length }, (_, id) => (value: number) => {
    labels[id] = value;
  }),
);

const stop = reaction(
  () => price.get(),
  (value) => {
    for (const listener of listeners) listener(value);
  },
  { fireImmediately: true },
);

price.set(12);
console.log(labels[999]); // 12
stop();
```

The timer covers the operation named in each row. For example, starting and stopping an `autorun` includes both its first read of ten boxes and disposal. The runner prepares the inputs before timing and checks the result and subscriber counts after each batch. In the `reaction` test, the expression runs on every write and the effect runs on every tenth write.

Compare results from the same run on an idle machine. Repeat the run if the numbers are close. These tests time synchronous JavaScript in one engine. Measure rendering, DOM updates, startup and memory separately. CI checks behavior and bundle sizes independently.

### Results from one run {#example-results}

We ran the local xmob build (graph protocol 5), MobX 6.16.1 and MobX 7.1.11 on Linux with an Intel Core i9-10900. Node.js 24.15.0 and headless Chrome 158.0.8127.107 both use V8. Each cell gives the median time in nanoseconds for one operation, including synchronous reactions. Other processes were using the CPU during these runs. Small differences can be due to background load.

| Operation                                               | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| ------------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| Create a store and read one field                       |     1,653 |       1,963 |       1,735 |       1,065 |         1,332 |         1,234 |
| Increment without subscribers                           |       180 |         281 |         215 |         121 |           217 |           152 |
| Increment with one `autorun`                            |       298 |         584 |         444 |         217 |           414 |           337 |
| Increment with `computed` and `autorun`                 |       490 |       1,000 |         709 |         361 |           665 |           540 |
| Increment with 100 subscribers                          |    13,583 |      27,440 |      18,095 |       9,749 |        19,401 |        14,377 |
| Batch 20 box writes                                     |       223 |         952 |         471 |         178 |           862 |           311 |
| Update one of 100 map keys                              |       244 |         505 |         382 |         209 |           419 |           323 |
| Recompute the sum of 100 items                          |     1,002 |       2,163 |       1,870 |         731 |         1,606 |         1,528 |
| Update a `Set` and filter 100 strings                   |     1,873 |       2,469 |       2,127 |       1,378 |         1,630 |         1,613 |
| Map 100 items                                           |     1,167 |       2,112 |       1,738 |       1,034 |         1,586 |         1,498 |
| Filter 100 items                                        |     1,757 |       2,801 |       2,429 |       1,350 |         2,243 |         2,071 |
| Use `find` to match item 100                            |     1,541 |       2,445 |       2,114 |       1,142 |         1,924 |         1,844 |
| Run `forEach` on 100 items                              |     1,539 |       2,528 |       2,207 |       1,275 |         2,054 |         1,943 |
| Update one field and sum `price` across 100 objects     |     6,678 |      11,464 |      12,003 |       5,712 |         8,939 |         9,137 |
| Read 100 boxes in one `autorun`                         |     1,080 |       3,073 |       3,127 |       1,008 |         2,810 |         3,000 |
| Read 1,000 boxes in one `autorun`                       |    12,481 |      27,075 |      28,509 |      10,421 |        24,487 |        27,060 |
| Read `computed` without subscribers                     |        23 |          82 |          60 |          16 |            70 |            59 |
| Read the sum of 100 boxes without subscribers           |       389 |       2,849 |       2,269 |         331 |         3,108 |         2,158 |
| Read `computed` with `keepAlive`                        |         6 |          14 |           8 |           6 |            12 |             9 |
| Reverse the order of 100 box reads                      |     1,254 |       3,264 |       3,249 |       1,148 |         2,827 |         3,047 |
| Read the same box after each of 100 reads               |     1,667 |       3,945 |       4,167 |       1,671 |         3,454 |         3,513 |
| Replace 100 array items                                 |     1,463 |       3,845 |       2,118 |         762 |         3,325 |         1,778 |
| Run `push` and `shift` on 100 items                     |       834 |       1,762 |       1,074 |         596 |         1,217 |           813 |
| Change an item and run `findLastIndex` on 100 items     |     1,687 |       2,587 |       2,157 |       1,286 |         1,974 |         1,788 |
| Change an item and run `findIndex` on 100 items         |     1,513 |       2,619 |       2,118 |       1,148 |         1,975 |         1,845 |
| Change an item and run `findLast` on 100 items          |     1,666 |       2,617 |       2,159 |       1,319 |         1,951 |         1,857 |
| Change an item and run `some` on 100 items              |     1,468 |       2,536 |       2,110 |       1,150 |         1,953 |         1,789 |
| Change an item and run `every` on 100 items             |     1,544 |       2,532 |       2,145 |       1,207 |         1,963 |         1,943 |
| Change one value and sum 100 entries via `Map.values()` |       648 |      10,182 |      10,177 |         538 |         8,389 |         8,493 |
| Structurally compare two equal 100-entry maps           |     3,527 |      21,451 |      22,062 |       3,473 |        19,850 |        19,505 |
| Update a chain of 20 `computed` values                  |     2,875 |       6,587 |       4,545 |       2,474 |         4,800 |         4,098 |
| Update 32 `computed` branches and sum their values      |     5,042 |       9,552 |       7,265 |       4,347 |         7,478 |         6,412 |
| Switch between two groups of 100 boxes                  |     9,372 |      13,780 |      14,263 |       7,948 |        12,114 |        12,878 |
| Run a `reaction` effect on every tenth write            |       121 |         408 |         306 |         106 |           328 |           254 |
| Start and stop an `autorun` that reads 10 boxes         |     1,180 |       1,781 |       1,791 |       1,096 |         1,528 |         1,563 |
| Add or delete one observed `Map` key                    |       614 |       1,124 |         958 |         482 |           823 |           724 |
| Create a deep observable array of 100 objects           |   147,983 |     251,258 |     196,744 |      97,790 |       194,399 |       129,029 |
| Create a shallow observable array of 100 objects        |     1,354 |       2,340 |       2,122 |       1,241 |         2,050 |         1,875 |
| Recalculate the total and discount for 100 cart items   |    13,192 |      23,817 |      23,435 |      11,448 |        17,536 |        17,673 |
| Change the search term and filter 1,000 products        |   115,611 |     141,340 |     147,128 |      83,908 |       119,675 |       122,328 |
| Change the selected row among 1,000 rows                |   173,214 |     281,516 |     236,077 |     124,630 |       230,107 |       199,500 |
| Shift a 20-row window over 1,000 rows                   |     2,007 |       3,602 |       3,249 |       1,593 |         2,622 |         2,550 |
| Edit one field and validate a 20-field form             |     2,705 |       5,757 |       4,107 |       2,313 |         4,017 |         3,490 |
| Update 20 of 1,000 quotes in one action                 |     5,573 |       9,862 |       6,630 |       4,702 |         8,173 |         5,801 |
| Take a `toJS` snapshot of 100 nested records            |   201,762 |     236,149 |     247,283 |     140,345 |       187,034 |       199,038 |

In this run, xmob had a lower median time than both MobX 6.16.1 and MobX 7.1.11 in all 45 cases in Node.js and all 45 in Chrome.

A second run on the same build confirmed all 45 results in both environments. For each case, divide the faster MobX time by the xmob time. The geometric mean of those ratios was 1.73× in Node.js and 1.81× in Chrome for the table above, then 1.78× and 1.82× in the second run.

The array benchmark replaces 100 items. A separate compatibility test checks that `replace()` accepts 150,000 items and returns the previous values.

## Measure the core bundle {#bundle-size}

All 65 exports of `@xmob/core`, including dependency injection, take **7,997 bytes** after gzip compression. The limit is **8 KB (8,000 bytes)**. This measurement excludes framework adapters.

Run `pnpm build` and then `pnpm size` from the repository root. The [size check](../scripts/size.mjs) bundles and minifies the code as ES2022 ESM with esbuild, then compresses it with gzip at level 9.

## Check your changes locally {#check-the-repository}

`pnpm check` builds the packages, checks types and formatting, runs the tests and checks gzip size limits. `pnpm docs:build` checks the example types and builds the site with the embedded apps. It also compares the pages, sections, links and examples across languages. Run `pnpm docs:serve` to preview it at `/xmob/`.
