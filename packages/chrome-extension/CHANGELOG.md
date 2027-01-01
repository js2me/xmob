# @xmob/chrome-extension

## 0.2.0

### Minor Changes

- 2f3d47d: Add Trace Explorer to compare calls, inspect source frames and follow reactions back to field writes through computed values. In development builds, opt into bounded previews of arguments and field changes independently. Activity keeps the full event stream with links back to operations. Open an observable from a write to inspect current readers, review its write history and watch its live value.

### Patch Changes

- 0db70ec: Inspect dependencies and record activity in apps that use graph protocol 5. The inspector also supports apps on protocol 4.

## 0.1.3

### Patch Changes

- f047815: Show actions, writes to observed values and queued reactions in Activity on production pages using the xmob v4 graph. The extension shares one recorder between the visible side panel and xmob DevTools tab and removes it when both close. No application rebuild is needed.

  Keep recording through long synchronous actions, including methods called from DevTools. When you return to the same document, watches still follow the original Map and Set keys, unchanged fields keep their drafts, and pending method calls show their result or error.

  Stop recording if the last panel closes unexpectedly, even when the inspected app has paused its timers.

## 0.1.2

### Patch Changes

- 8379da0: Track replacements of function-valued fields in auto-observable classes and records. Infer actions and flows when storing callbacks in deep observable values. DevTools keeps those actions and flows callable and traces replacement handlers.

  Support large observable array replacements without spreading the input into function arguments. Reuse subscriptions when a reaction repeats or reorders its reads.

## 0.1.1

### Patch Changes

- 057e408: Show the installed xmob DevTools version in **Settings** and link directly to its GitHub release notes from both the Chrome side panel and the DevTools tab.

## 0.1.0

### Minor Changes

- 96d7711: Inspect live xmob applications from the Chrome side panel or the **xmob** tab in DevTools. Browse React and Solid component models, props, methods, DI providers and the shared runtime. Search across instances and open reactive links to see which fields a computation reads.

  Pin values to watch their history. Follow actions, observable writes, reactions and model lifetimes in **Activity**. Edit fields, call methods with JSON arguments or save a live reference to the page console.

  Full component inspection requires a browser development build of `@xmob/core` with the model registry. Older versions and production builds can show the runtime graph alone.
