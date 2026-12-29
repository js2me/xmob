# Live examples

Check two files. The counter should read **3 remaining**. Click **Pending only** and you’ll see just those three files. Try the same steps in Solid. Switching tabs or clicking **Reset** clears the checkboxes.

<script setup>
import Examples from './components/Examples.vue'
</script>

<Examples />

## Shared JSX for React and Solid {#file-review}

React and Solid both use this [JSX](../examples/file-list.tsx) and these [models](../examples/review.ts). Only the entry point changes.

Each `Row` gets [the same `ReviewedFiles` instance](scopes.md#dependency-injection) from its parent `Review`. Filtering can unmount `Row` without resetting the service.

::: code-group

<<< ../examples/file-list.tsx [Shared view]

<<< ../examples/review.ts [Models]

<<< ../examples/locale.ts [Language]

<<< ../examples/react/main.tsx [React entry]

<<< ../examples/solid/main.tsx [Solid entry]

:::

Run `pnpm dev:react` or `pnpm dev:solid` to try this locally. See [component models](models.md) for prop updates and access to parent models.

<div id="connect-a-microfrontend"></div>

## Module state after reconnection {#connect-a-module}

On the **Modules** tab, click **Review next file** once. Check **Connect progress panel**.

Click **Review next file** twice more, then disconnect and reconnect the module. The shared value stays at 3. The new `Progress` instance starts at 0.

::: code-group

<<< ../examples/modules/main.ts [Host]

<<< ../examples/modules/progress.ts [Panel]

<<< ../examples/modules/contracts.ts [Tokens]

<<< ../examples/locale.ts [Language]

:::

Run `pnpm dev:modules` to try the [host](../examples/modules/main.ts) and [module](../examples/modules/progress.ts) locally. See [loading and unloading modules](modules.md) for cancellation and cleanup.
