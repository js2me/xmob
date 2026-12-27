# Live examples

Check a file, then choose **Pending only**. The count and visible rows update together. Switch between React and Solid to run the same view with a different renderer. Switching examples or pressing **Reset** starts a fresh session.

<script setup>
import Examples from './components/Examples.vue'
</script>

<Examples />

## File review

Both builds use the same [view](../examples/file-list.tsx) and [models](../examples/review.ts). The `Review` model declares `static providers = [ReviewedFiles]`. The list and its rows inject the same set of reviewed paths through that service. A second list gets its own service. The `Remaining` function reads the nearest list with `inject(Review)`. Toggle a checkbox to add or remove its path. The `pending` getter filters the files, and the `pendingOnly` field chooses which rows to show.

::: code-group

<<< ../examples/file-list.tsx [Shared view]

<<< ../examples/review.ts [Models]

<<< ../examples/react/main.tsx [React entry]

<<< ../examples/solid/main.tsx [Solid entry]

:::

Run `pnpm dev:react` or `pnpm dev:solid` to edit the example locally. See [component models](models.md) for prop updates and parent lookup.

<div id="connect-a-microfrontend"></div>

## Connect a module

Choose **Modules**, click **Review next file**, then connect the progress panel. The panel starts at zero. Review two more files and reconnect the panel. The host still shows three files while the new panel starts at zero again.

::: code-group

<<< ../examples/modules/main.ts [Host]

<<< ../examples/modules/progress.ts [Panel]

<<< ../examples/modules/contracts.ts [Tokens]

:::

Run `pnpm dev:modules` to try the [host](../examples/modules/main.ts) and [panel](../examples/modules/progress.ts) locally. See [Modular architecture](modules.md) for local plugins, cancellation and cleanup.
