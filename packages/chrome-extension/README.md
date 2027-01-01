# xmob DevTools for Chrome

Inspect a running xmob application in the **xmob** DevTools tab or Chrome's side panel. Open either panel after the app has started. The inspector discovers mounted models from development builds of `@xmob/core` in the main frame.

In production, **Activity** can trace a compatible `@xmob/4` or `@xmob/5` graph without rebuilding the app. The extension temporarily observes action depth, the last write to an observed value and the reaction queue. Both panels share one recorder. Hiding the last panel restores the graph and removes the page script. If Chrome destroys DevTools without sending a close event, the page cleans up after 1.1 seconds without a poll.

![The Review model, its reactive links, props and actions](../../docs/public/devtools.png)

## Install

Chrome 116 or later supports both surfaces. Open the latest [Chrome extension release](https://github.com/js2me/xmob/releases?q=chrome-extension), download `xmob-chrome-extension-<version>.zip` from **Assets** and unzip it. See the [changelog](CHANGELOG.md) for each version. From version 0.1.1, **Settings → Release notes** opens the GitHub release for the installed version.

To build from source, run these commands from the repository root with Node.js 24.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm build:extension
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the directory containing `manifest.json`. Local builds put it in `packages/chrome-extension/dist`.
3. Run `pnpm dev:react` or `pnpm dev:solid`. Open the local URL and click the xmob toolbar icon. Alternatively, open DevTools and select **xmob** in the tab bar or its **»** menu.

The build also writes `artifacts/xmob-chrome-extension-<version>.zip` in this package. After rebuilding, reload the extension in Chrome and reopen the inspector. This workspace stays private on npm. Include `@xmob/chrome-extension` in a [changeset](../../.changeset/README.md#chrome-extension) to version and publish the extension on GitHub.

## Try it

Select **Review**. Hover or focus `pendingOnly`, pin it and click **Pending only** in the app. **Watches** keeps recent values, **Activity** links changes to live models and **Runtime** lists the shared graph, stores and root services. Use **Show reactive links** on an observable to see its readers.

In **Trace Explorer**, enable **Capture changes** in a current development build, toggle **Pending only** twice, then pin one `toggleFilter` call and compare it with the other. Follow a linked reaction back to its writes or open **Unlinked** to inspect other events in Activity.

See the [guide](../../docs/devtools.md) for editing, invoking methods, supported models and privacy. Edits and calls affect the live application.

[Privacy policy](PRIVACY.md)

## Test

```sh
pnpm --filter @xmob/chrome-extension exec playwright install chromium
pnpm test:extension
```

Playwright extracts the built ZIP, loads it into a fresh Chromium profile and controls the actual side panel and DevTools targets through CDP. The tests use the repository's React and Solid examples. `pnpm check` also verifies the inspector protocol, development registry, production tree-shaking and size budgets.
