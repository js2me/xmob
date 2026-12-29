# Live examples

Check two files. The counter should read **3 remaining**. Click **Pending only** and you’ll see just those three files. Try the same steps in Solid. Switching tabs or clicking **Reset** clears the checkboxes.

<script setup>
import Examples from './components/Examples.vue'
</script>

<Examples />

## How the file list works {#file-review}

React and Solid both use this [JSX](../examples/file-list.tsx) and these [models](../examples/review.ts). Only the entry point changes.

Check a file while the filter is on, then turn the filter off. The row comes back checked because the [list keeps the checkmarks](scopes.md#dependency-injection) even when individual rows disappear.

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
