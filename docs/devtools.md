# Chrome DevTools

Why did a file disappear from the list? In Chrome, open **xmob** to see which action ran, which fields changed and which components unmounted. You can inspect [component models](models.md), stores and [injected services](di.md) in a running development build, even if you opened DevTools after the app started. React and Solid components on the same page appear together.

![Inspecting Review and the fields that react to pendingOnly](/devtools.png)

## Install the extension and open the demo {#open-the-inspector}

1. Find `xmob-chrome-extension-<version>.zip` under **Assets** in the [latest release](https://github.com/js2me/xmob/releases?q=chrome-extension). Download and unzip it. To build the [extension from source](../packages/chrome-extension/README.md), run `pnpm build:extension`.
2. Open `chrome://extensions` in Chrome 116 or later. Turn on **Developer mode** and click **Load unpacked**. Select the folder that contains `manifest.json`. For a local build, choose `packages/chrome-extension/dist`.
3. Start your app in development mode. Open the **xmob** tab in DevTools or click the pinned xmob icon in Chrome to open the side panel.

To follow along, run `pnpm dev:react` or `pnpm dev:solid` in the xmob repository. Open the [file list](examples.md#file-review) at the address printed in the terminal. The extension inspects the main page. The demos embedded here run production builds in iframes.

In version 0.1.1 and later, **Settings** in either panel shows the installed version. Click **Release notes** to open that release on GitHub in a new tab.

## Trace a click on the file filter {#follow-a-change}

Under **Components**, select **Review**. The tree groups models by injection scope. Each **Row** shows a filename from its props and an instance number that stays the same until unmount. Press **Ctrl+F** or **Cmd+F** to search by name, instance number, prop, field or method.

1. Hover over `pendingOnly` or focus it with the keyboard. Click **Watch**, then **Show reactive links**. You’ll see the field’s version and who reads it. For computed fields, the inspector uses atoms that xmob already tracks. **Visible dependencies** lists the inputs it can match to fields on screen.
2. Check a file and click **Pending only** in the app. The checked row disappears. In **Activity**, follow the action through the field updates and reactions to the row’s unmount. Filter by event type or model. Click a model link to inspect an instance that’s still mounted.
3. Expand `pendingOnly` in **Watches** to see it change from `false` to `true`. The panel keeps up to 30 previews per pinned field, skips consecutive duplicates and keeps your pins when you switch models. A deleted field shows as unavailable.
4. Open **Runtime** to check the shared dependency graph, queued reactions, action nesting depth and `enforceActions`. Short keys next to the labels are the names xmob uses internally. Most synchronous actions finish between refreshes. To see individual events in a batch, use **Activity**.

## Read a value, edit a field or call a method {#inspect-values-and-methods}

- Expand **State** to browse the model’s own and inherited fields, including symbol keys, nested objects, arrays, maps and sets. The panel loads large branches 100 rows at a time. For deeper nesting, open the object in the console.
- Check **Props** for the current inputs and **Providers** for services registered here or higher in the tree. Inspecting a provider won’t run its factory.
- Click **Read** to evaluate a getter or computed field once, then **Read again** for a fresh value. Automatic refresh skips ordinary getters and method calls.
- Use **Edit** to enter a JSON value for a writable scalar field. Props and global runtime data are read-only.
- Use **Call** to run a method. Enter JSON arguments separated by commas, such as `2, "USD"`, or leave the input blank for no arguments. The call runs in an action with the model’s injector. The panel shows promise results and exceptions.
- **Copy** takes a size-limited snapshot without calling ordinary getters. The terminal button gives you a live reference in the page console (`$xmob1`, `$xmob2` and so on). It keeps the object in memory until you run `delete globalThis.$xmob1` for that reference or reload the page.

**These commands run in your app.** Editing a field, reading a getter or calling a method can send a request, save data or navigate away. The extension can’t undo those changes.

## Which models and stores appear {#what-the-inspector-can-see}

**Components** shows active instances created with `component()` or `createModel()`. A plain JSX function has no model to display. The tree skips discarded renders and server renders. JavaScript keeps `#private` fields and local variables in closures out of reach.

Look in **Runtime** for stores that call `makeObservable` or `makeAutoObservable` outside a DI context. Give each store a name if you need to tell several instances apart.

```ts
import { makeAutoObservable } from '@xmob/core';

class Preferences {
  theme = 'system';
  constructor() {
    makeAutoObservable(this, {}, { name: 'User preferences' });
  }
}

export const preferences = new Preferences();
```

The development registry uses weak references and removes a model as soon as its scope is destroyed. If you see **Runtime only**, the inspector can read the graph but has no component data. This can happen with a production build or an older version of `@xmob/core`. Check the version, restart the development server and reload the page.

## Tab access and saved data {#access-and-retention}

Clicking the toolbar icon gives the side panel temporary access to the active tab. To follow tab changes automatically, allow HTTP and HTTPS sites in the panel’s **Settings**. You can revoke access there too. Chrome limits access to internal pages. The DevTools tab reads the inspected window directly.

A visible panel checks the page every 500 ms, so **Watches** can miss values that change between checks. **Pause** stops polling. **Refresh** takes one sample. During inspection the page retains the last 256 events and each panel displays up to 300. The log records labels, instance IDs and counts. It omits arguments and return values.

The extension runs bundled scripts locally, sends no external requests and saves only your theme choice. Each panel has its own selection, watch history, values and commands. Loading a new document clears them.
