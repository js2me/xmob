# Live examples

<script setup>
import Examples from './components/Examples.vue'
import ReactTables from './components/ReactTables.vue'
</script>

## Why do checkmarks survive filtering? {#file-review}

The pull request has five files. Check `src/router.ts` and select **Pending only**. The row disappears, but the filename stays under **Checked files in the model**.

<Examples />

Turn off the filter. The row returns with its checkmark.

When you check a file, the [list’s shared service](scopes.md#dependency-injection) adds its path to `ReviewedFiles.paths`. xmob tracks this set and updates the counter. Filtering hides the row and leaves the path in the set. When the row returns, its new `Row` model finds the path and restores the checkmark.

React and Solid both use this [JSX](../examples/file-list.tsx) and these [models](../examples/review.ts). Only the entry point changes. Switching between React and Solid or clicking **Reset** starts a fresh list.

:::: details Source for React and Solid

::: code-group

<<< ../examples/review.ts [Models]

<<< ../examples/file-list.tsx [File list]

<<< ../examples/react/main.tsx [React entry]

<<< ../examples/solid/main.tsx [Solid entry]

<<< ../examples/locale.ts [Translations]

:::

Run `pnpm dev:react` or `pnpm dev:solid` to try this locally. See [component models](models.md) for prop updates and access to parent models.

::::

<div id="connect-a-microfrontend"></div>

## Which counter resets when the module reconnects? {#connect-a-module}

The app counts every click on **+1**. The module counts only clicks since it connected.

Click **+1**, **Connect module**, then **+1** again. The app shows `2` and the module shows `1`.

<Examples modules />

Disconnect and reconnect the module. The app keeps its count of `2` and the module starts at `0`.

Each connection creates a new `Progress` instance. It saves the app’s current count in `startedAt`. The module subtracts `startedAt` from the total to count clicks since it connected.

:::: details Host and module source

::: code-group

<<< ../examples/modules/progress.ts [Module]

<<< ../examples/modules/main.ts [Host]

<<< ../examples/modules/contracts.ts [Tokens]

<<< ../examples/modules/index.html [Markup]

<<< ../examples/locale.ts [Translations]

:::

Run `pnpm dev:modules` to try the [host](../examples/modules/main.ts) and [module](../examples/modules/progress.ts) locally. See [loading and unloading modules](modules.md) for cancellation and cleanup.

::::

## React with 10,000 rows — MobX 7 vs xmob {#react-table}

Move the **Stock threshold** slider. Each bar shows how many products fell below the threshold that day. Switch from **MobX 7** to **xmob** and compare how quickly the chart updates.

Each change to `threshold` scans 10,000 products across 60 days. The chart reads 600,000 values from 60 `ObservableMap` instances per update.

<ReactTables />

Select **Table** and edit a cell. Each `Row` has its own `observer`. The table keeps 10,000 entries in memory and renders only the visible rows plus up to six on either side. Switching libraries resets the data.

Use **Insert at start** or **Insert at end** to add a row. Drag it by ⠿ or move it one position with ↑ and ↓.

::: code-group

<<< ../examples/react-table/mobx.tsx [MobX 7]

<<< ../examples/react-table/xmob.tsx [xmob]

<<< ../examples/react-table/stock.tsx [stock.tsx]

<<< ../examples/react-table/table.tsx [table.tsx]

:::
