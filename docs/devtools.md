# Chrome DevTools

The **xmob** Chrome extension shows actions, field changes and component unmounts. In a development build, you can inspect [component models](models.md), stores and [injected services](di.md) even if you opened DevTools after the app started. React and Solid components on the same page appear in one tree.

![Inspecting Review and the fields that react to pendingOnly](/devtools.png)

## Install the extension and open the demo {#open-the-inspector}

1. Find `xmob-chrome-extension-<version>.zip` under **Assets** in the [latest release](https://github.com/js2me/xmob/releases?q=chrome-extension). Download and unzip it. To build the [extension from source](../packages/chrome-extension/README.md), run `pnpm build:extension`.
2. Open `chrome://extensions` in Chrome 116 or later. Turn on **Developer mode** and click **Load unpacked**. Select the folder that contains `manifest.json`. For a local build, choose `packages/chrome-extension/dist`.
3. Open your app. Select the **xmob** tab in DevTools or click the pinned xmob icon in Chrome to open the side panel. Use a development build for the component tree.

Run `pnpm dev:react` or `pnpm dev:solid` in the xmob repository and open [`FileList`](examples.md#file-review) at the URL printed in the terminal. The extension inspects the main page. The demos embedded here run production builds in iframes. Use `?lang=en` for the English interface.

In version 0.1.1 and later, **Settings** in either panel shows the installed version. Click **Release notes** to open that release on GitHub in a new tab.

## Tracing a field change {#follow-a-change}

Select **Review** in **Components**. The tree groups models by injection scope. Each **Row** shows `props.file` and an instance number that stays the same until unmount. Press **Ctrl+F** or **Cmd+F** to search by name, instance number, prop, field or method.

1. Hover over `pendingOnly` or focus it with the keyboard. Click **Watch**, then **Show reactive links**. You’ll see the field’s version and who reads it. For computed fields, the inspector uses atoms that xmob already tracks. **Visible dependencies** lists the inputs it can match to fields on screen.
2. Check a file and click **Pending only**. The checked row disappears. In **Activity**, follow the call to `toggleFilter`, the change to `pendingOnly`, the reactions and the row’s unmount. Filter by event type or model. Click a model link to inspect an instance that’s still mounted.
3. Expand `pendingOnly` in **Watches** to see it change from `false` to `true`. The panel keeps up to 30 previews per pinned field, skips consecutive duplicates and keeps your pins when you switch models. A deleted field shows as unavailable.
4. Open **Runtime** to check the shared dependency graph, queued reactions, action nesting depth and `enforceActions`. Short keys next to the labels are the names xmob uses internally. Most synchronous actions finish between refreshes. To see individual events in a batch, use **Activity**.

## Investigate repeated calls in Trace Explorer {#trace-explorer}

To find out why a method such as `setPayload` runs twice, open **Trace Explorer** before reproducing the problem. In the FileList demo, click **Pending only** twice and search for `toggleFilter`.

1. For a development build with the latest `@xmob/core`, enable **Capture arguments** to record inputs and **Capture changes** for field values before and after a write. Both are optional and start off. Reproduce the calls after enabling the options.
2. Select the earlier call and click **Pin operation**. Choose the other call and open **Compare**. Check the time between calls, callers, argument differences, field writes and reactions. A dash means the corresponding entry is missing. Preview limits can hide differences.
3. In **Overview**, click a reaction under a write. Follow its **From** links back to contributing writes, including changes in another operation. A path through a computed field appears when its published version changes. One reaction can depend on several writes. A **notified** observer received an invalidation. Only **effect** confirms that the effect callback started. Neither label confirms a UI render. A **queued** production reaction can be skipped.
4. Use **Changes** to compare field previews. Direct assignments to observable fields and boxes support previews. In-place collection edits and runtimes without preview support still show available write metadata. **Open in Components** opens a mounted model. **Show similar** filters by operation name and **Only this model** filters by instance.
5. Use **Stack** to inspect the synchronous call site. In DevTools, choose **Sources** to open a frame. The panel reads inline maps and matching map resources already available to Chrome, falling back to generated positions. Show internal frames for library calls. In the side panel, use **Copy path** or **Copy stack**. **Copy operation** includes recorded previews.

Search matches methods, models, fields, reaction names, computed paths, recorded values and stack text. Use **Trace filters** to narrow results to a model, operation type, writes or reactions. The newest calls appear first. Click **+N new** to return to the live edge. In a narrow panel, use the back arrow to return to the same list position.

**Unlinked** opens Activity filtered to events without a recorded operation. Common examples include initial subscriptions, standalone writes and events whose parent fell out of the buffer. **Show all** restores the chronological stream. Follow an operation link to return to its details. Older development runtimes may lack field previews or causal links. Rebuild the inspected app with the updated `@xmob/core` to enable them.

Click a field name or **Observable #310** in **Writes**, **Changes** or **Activity**. The inspector lists retained writes for that exact observable. Select a call to return to the operation. In development, you can also see current readers and the owning model or store when known. Expand a live box to inspect its value or use **Add to Watches**. The current value can differ from the recorded value. Production, collected objects and expired references show history only.

## Read a value, edit a field or call a method {#inspect-values-and-methods}

- Expand **State** to browse the model’s own and inherited fields, including `symbol` keys, nested objects, arrays, `Map` and `Set`. The panel loads large branches 100 rows at a time. For deeper nesting, open the object in the console.
- Check **Props** for the current inputs and **Providers** for services registered here or higher in the tree. Inspecting a provider won’t run its factory.
- Click **Read** to evaluate a getter or computed field once, then **Read again** for a fresh value. Automatic refresh skips ordinary getters and method calls.
- Use **Edit** to enter a JSON value for a writable scalar field. Props and global runtime data are read-only.
- Choose **Call** to run a method. Enter JSON arguments separated by commas, such as `2, "USD"`, or leave the input blank for no arguments. Click **Call method**. The inspector calls the method inside `runInAction` with the model’s injector. The panel shows promise results and exceptions.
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

In production, **Runtime and Activity available** means the extension can observe the `@xmob/5` or `@xmob/4` graph without a rebuild. **Activity** shows action entries, writes to values with subscribers and queued reactions. A queued reaction can skip execution. Observable numbers last for one recording session. Field and method names, flows and component lifetimes require a development build. **Runtime only** means the extension can read the graph but cannot record events.

## Tab access and saved data {#access-and-retention}

Clicking the toolbar icon gives the side panel temporary access to the active tab. To follow tab changes automatically, allow HTTP and HTTPS sites in the panel’s **Settings**. You can revoke access there too. Chrome limits access to internal pages. The DevTools tab reads the inspected window directly.

The extension adds its inspector to the page when you open the side panel or select **xmob** in DevTools. Both panels share one recorder. Hiding the last panel stops recording, restores the graph and removes the inspector. If Chrome closes the connection abruptly, cleanup runs after 1.1 seconds without a poll.

A visible panel checks the page every 500 ms, so **Watches** can miss values that change between checks. **Pause** stops polling. **Refresh** takes one sample. The page retains up to 256 events and each panel keeps the latest 300. Trace Explorer can also keep the selected and pinned operations in memory across tab changes. Closing or unpinning releases the corresponding retained operation. **Clear events** resets the panel’s list, selection and pin. Reloading the page discards the shared buffer.

Previews may contain sensitive data. Recording continues while any active panel requests it. Argument previews are shared. Each panel receives change previews only for its own opt-in period. Disable both switches in every recording panel to stop capture. Return values are not recorded. Production graph tracing is metadata-only.

The extension runs bundled scripts locally, sends no external requests and saves only your theme choice. Each panel has its own selection, watch history, values and commands. Loading a new document clears them.

Read the [xmob DevTools privacy policy](../packages/chrome-extension/PRIVACY.md).
