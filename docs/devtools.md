# Chrome DevTools

The **xmob** Chrome extension shows actions, field changes and component unmounts. In a development build, you can inspect [component models](models.md), stores and [injected services](di.md) even if you opened DevTools after the app started. React and Solid components on the same page appear in one tree.

![Inspecting Review and the fields that react to pendingOnly](/devtools.png)

## Install the extension and open the demo {#open-the-inspector}

1. Find `xmob-chrome-extension-<version>.zip` under **Assets** in the [latest release](https://github.com/js2me/xmob/releases?q=chrome-extension). Download and unzip it. To build the [extension from source](../packages/chrome-extension/README.md), run `pnpm build:extension`.
2. Open `chrome://extensions` in Chrome 116 or later. Turn on **Developer mode** and click **Load unpacked**. Select the folder that contains `manifest.json`. For a local build, choose `packages/chrome-extension/dist`.
3. Open your app. Select the **xmob** tab in DevTools or click the pinned xmob icon in Chrome to open the side panel. Use a development build for the component tree.

Run `pnpm dev:react` or `pnpm dev:solid` in the xmob repository and open [`FileList`](examples.md#file-review) at the URL printed in the terminal. The extension inspects the main page. The demos embedded here run production builds in iframes.

In version 0.1.1 and later, **Settings** in either panel shows the installed version. Click **Release notes** to open that release on GitHub in a new tab.

## Tracing a field change {#follow-a-change}

Select **Review** in **Components**. The tree groups models by injection scope. Each **Row** shows `props.file` and an instance number that stays the same until unmount. Press **Ctrl+F** or **Cmd+F** to search by name, instance number, prop, field or method.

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

The development registry uses weak references and removes a model as soon as its scope is destroyed.

In production, **Runtime and Activity available** means the extension can observe the `@xmob/4` graph without a rebuild. **Activity** shows action entries, writes to values with subscribers and queued reactions. A queued reaction can skip execution. Observable numbers last for one recording session. Field and method names, flows and component lifetimes require a development build. **Runtime only** means the extension can read the graph but cannot record events.

## Tab access and saved data {#access-and-retention}

Clicking the toolbar icon gives the side panel temporary access to the active tab. To follow tab changes automatically, allow HTTP and HTTPS sites in the panel’s **Settings**. You can revoke access there too. Chrome limits access to internal pages. The DevTools tab reads the inspected window directly.

The extension adds its inspector to the page when you open the side panel or select **xmob** in DevTools. Both panels share one recorder. Hiding the last panel stops recording, restores the graph and removes the inspector. If Chrome closes the connection abruptly, cleanup runs after 1.1 seconds without a poll.

A visible panel checks the page every 500 ms, so **Watches** can miss values that change between checks. **Pause** stops polling. **Refresh** takes one sample. During inspection the page retains the last 256 events and each panel keeps the latest 300. **Trace Explorer** lists the newest operations first. While you read an expanded operation, new entries appear above it without moving your place. The view can retain up to 300 additional events in open operations until you collapse them, clear events, leave the view or change documents. In a current development build, action details include the JavaScript call stack. In the xmob DevTools panel, click a frame's **Open in Sources** button to jump to that location; the side panel displays frames but cannot switch DevTools Sources. Framework-dispatched event handlers may not include the original handler location in the synchronous stack; Trace Explorer indicates when no application frame is available. Enable **Capture arguments** to include bounded previews of action arguments. Previews stay in the in-memory event buffer and may contain sensitive application data. With multiple recording panels, capture remains active while any panel has it enabled; turn it off in every panel to stop new capture. **Clear events** clears only that panel's displayed list, not the shared recorder buffer. Reload the page to discard the buffer. Return values are not recorded. Production graph tracing remains metadata-only.

The extension runs bundled scripts locally, sends no external requests and saves only your theme choice. Each panel has its own selection, watch history, values and commands. Loading a new document clears them.

Read the [xmob DevTools privacy policy](../packages/chrome-extension/PRIVACY.md).
