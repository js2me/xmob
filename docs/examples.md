# Live examples

<script setup>
import Examples from './components/Examples.vue'
import ReactTables from './components/ReactTables.vue'
</script>

## Why do checkmarks survive filtering? {#file-review}

Check `src/router.ts` and select **Pending only**. The row disappears, but the model still lists the file. Turn the filter off to see the checkmark again.

<Examples />

Each `Row` gets [the same `ReviewedFiles` instance](scopes.md#dependency-injection) from its parent `Review`. Filtering can unmount `Row` without resetting the service.

React and Solid both use this [JSX](../examples/file-list.tsx) and these [models](../examples/review.ts). Only the entry point changes. Switching between React and Solid or clicking **Reset** starts a fresh list.

:::: details Source for React and Solid

::: code-group

<<< ../examples/file-list.tsx [Shared view]

<<< ../examples/review.ts [Models]

<<< ../examples/locale.ts [Language]

<<< ../examples/react/main.tsx [React entry]

<<< ../examples/solid/main.tsx [Solid entry]

:::

Run `pnpm dev:react` or `pnpm dev:solid` to try this locally. See [component models](models.md) for prop updates and access to parent models.

::::

<div id="connect-a-microfrontend"></div>

## Which counter resets when the module reconnects? {#connect-a-module}

The app counts every click on **+1**. The module counts only clicks since it connected.

Click **+1**, **Connect module**, then **+1** again. The app shows `2` and the module shows `1`. Disconnect and reconnect the module.

<Examples modules />

The app still shows `2`. Each connection creates a new `Progress` instance. It subtracts the count at connection time (`startedAt`) from the current count, so the module starts at `0`.

:::: details Host and module source

::: code-group

<<< ../examples/modules/main.ts [Host]

<<< ../examples/modules/progress.ts [Module]

<<< ../examples/modules/contracts.ts [Tokens]

<<< ../examples/modules/index.html [Markup]

<<< ../examples/locale.ts [Language]

:::

Run `pnpm dev:modules` to try the [host](../examples/modules/main.ts) and [module](../examples/modules/progress.ts) locally. See [loading and unloading modules](modules.md) for cancellation and cleanup.

::::

## React with 10,000 rows — MobX 7 vs xmob {#react-table}

Drag the slider, then switch between **MobX 7** and **xmob**. Each change to `threshold` triggers a full scan of 60 `ObservableMap` instances with 10,000 entries each. The chart reads 600,000 values per update.

<ReactTables />

Select **Table** and edit a cell. Each `Row` has its own `observer`. The table keeps 10,000 entries in memory and renders only the visible rows plus up to six on either side. Switching libraries resets the data.

Use **Insert at start** or **Insert at end** to add a row. Drag it by ⠿ or move it one position with ↑ and ↓.

::: code-group

<<< ../examples/react-table/mobx.tsx [MobX 7]

<<< ../examples/react-table/xmob.tsx [xmob]

<<< ../examples/react-table/stock.tsx [stock.tsx]

<<< ../examples/react-table/table.tsx [table.tsx]

:::
