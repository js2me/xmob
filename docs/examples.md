# Live examples

Check two files. The counter should read **3 remaining**. Click **Pending only** and you’ll see just those three files. Try the same steps in Solid. Switching tabs or clicking **Reset** clears the checkboxes.

<script setup>
import Examples from './components/Examples.vue'
import ReactTables from './components/ReactTables.vue'
</script>

<Examples />

## How the file list works {#file-review}

React and Solid both use this [JSX](../examples/file-list.tsx) and these [models](../examples/review.ts). Only the entry point changes.

When you check a file, its row adds the path to `ReviewedFiles.paths`. Unchecking it removes the path. The list’s `pending` getter returns the files whose paths are missing from that set. The `pendingOnly` flag decides whether you see those files or the whole list.

Why do the rows and the counter agree? `Review` declares `static providers = [ReviewedFiles]`, so the list and its rows share one service. `Remaining` calls `inject(Review)` to read the closest list’s count. Mount a second list and it gets a separate set of paths.

::: code-group

<<< ../examples/file-list.tsx [Shared view]

<<< ../examples/review.ts [Models]

<<< ../examples/locale.ts [Language]

<<< ../examples/react/main.tsx [React entry]

<<< ../examples/solid/main.tsx [Solid entry]

:::

To edit the example, run `pnpm dev:react` or `pnpm dev:solid`. [Component models](models.md) explains how a row receives new props and finds its parent.

<div id="connect-a-microfrontend"></div>

## A panel with its own counter {#connect-a-module}

On the **Modules** tab, click **Review next file** once. Check **Connect progress panel**. The app has counted one file, but the panel starts at zero.

Review two more files. The app now shows three and the panel shows two. Disconnect the panel and connect it again. The app still shows three. The new panel counts only files reviewed since it connected.

::: code-group

<<< ../examples/modules/main.ts [Host]

<<< ../examples/modules/progress.ts [Panel]

<<< ../examples/modules/contracts.ts [Tokens]

<<< ../examples/locale.ts [Language]

:::

Run `pnpm dev:modules` to change the [app](../examples/modules/main.ts) or the [panel](../examples/modules/progress.ts) locally. [Loading and unloading modules](modules.md) shows how to cancel a pending load and free resources when a panel closes.

## React with 10,000 rows — MobX 7 vs xmob {#react-table}

Drag the slider quickly. Switch libraries and repeat. Each bar counts products below the threshold. For each day, an `observer` component scans an `observable.map` of 10,000 products. Each threshold change reads 600,000 values. This compares full map scans. Editing a single row skips that work.

<ReactTables />

Select **Table** to try editing. Edit a name, quantity or checkbox and scroll to the last row. Switch between MobX 7 and xmob to repeat the same steps. Switching resets the data. The selected library keeps all 10,000 records in memory. The virtualized table renders only the visible rows and up to six extra rows on each side. Each row uses its library’s `observer`.

Insert a row at the start or end. The table scrolls to the new row and selects its name for editing. Drag a row by ⠿ to another position or move it one step with ↑ and ↓.

::: code-group

<<< ../examples/react-table/mobx.tsx [MobX 7]

<<< ../examples/react-table/xmob.tsx [xmob]

<<< ../examples/react-table/stock.tsx [stock.tsx]

<<< ../examples/react-table/table.tsx [table.tsx]

:::
