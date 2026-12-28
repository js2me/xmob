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
- Run `pnpm test:mobx` to repeat the checks in separate Vitest projects for the pinned versions of MobX 6 and 7. The [MobX 7 adapter](../scripts/mobx/mobx7.mjs) handles renamed exports. Both versions are development dependencies of this repository.

CI runs both commands. Put tests that rely on xmob-only features outside `tests/reactivity`.

## Measure the cost of an update {#compare-runtime-performance}

From the repository root, run the [benchmarks](../scripts/mobx/cases.mjs) against your local xmob build and both pinned MobX versions.

```sh
pnpm bench
CHROME_BIN=google-chrome pnpm bench
```

The first command runs in Node.js. The second starts headless Chrome with a temporary profile. Set `CHROME_BIN` to the name or path of your Chrome executable.

The [runner](../scripts/mobx/bench.mjs) uses esbuild to bundle identical imports in production mode. It tries all six possible orders for the three libraries, with a fresh process for each measurement. After at least 120 ms of warmup per case, it times seven batches and takes their median. The table reports the median of those six medians in nanoseconds per operation. Smaller numbers mean faster runs.

Each time includes the synchronous work an update triggers. Updating one map key runs its subscriber. The batch test writes to one box 20 times and runs its subscriber once. The file test toggles a path in an observable set and filters 100 filenames.

In the last three tests, the code changes one input at a time, cycling through the list. A `computed` getter adds up all 100 prices after each change. In the other two tests, one `autorun` sums 100 or 1,000 independent boxes on every run.

Why does read order matter? Each reaction keeps a list of sources and their versions. If the next run reads them in the same order, xmob reuses the subscriptions and updates only the versions that changed. The sum still visits every item. The list costs memory per dependency, and changing the order can reduce the time saved.

The timer excludes setup, cleanup and assertions. Each case checks both the result and how often subscribers ran, so missing an update fails the test.

Compare results from the same run on an idle machine. Repeat the run if the numbers are close. These tests time synchronous JavaScript in one engine. Measure rendering, DOM updates, startup and memory separately. CI checks behavior and bundle sizes independently.

### Results from one run {#example-results}

We ran the local xmob build (graph protocol 4), MobX 6.16.1 and MobX 7.1.7 on Linux with an Intel Core i9-10900. Node.js 24.15.0 and headless Chrome 158.0.8127.107 both use V8. Each cell gives the median time in nanoseconds for one operation, including synchronous reactions.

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

In this run xmob finished all 15 update cases faster than either MobX version. Against MobX 7, the sum of 100 prices took about 20% less time in Node.js and 24% less in Chrome. Reading 1,000 boxes in one `autorun` took about 28% less time in Node.js and 35% less in Chrome.

For store creation the difference went both ways. Against MobX 7, xmob took 15 ns less in Node.js and 25 ns more in Chrome. A gap that small can reverse on the next run.

## Check your changes locally {#check-the-repository}

`pnpm check` builds the packages, checks types and formatting, runs the tests and checks gzip size limits. `pnpm docs:build` type-checks the examples and builds this site with the embedded apps. Run `pnpm docs:serve` to preview it at `/xmob/`.
