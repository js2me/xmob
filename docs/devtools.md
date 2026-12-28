# Chrome DevTools

Use **xmob** to inspect [component models](models.md), standalone stores and [DI services](di.md) in a browser development build. The extension can attach after mount. React and Solid can share the same inspector on a page.

![Inspecting Review and the fields that react to pendingOnly](/devtools.png)

## Open the inspector

1. Download `xmob-chrome-extension-<version>.zip` from **Assets** on the latest [Chrome extension release](https://github.com/js2me/xmob/releases?q=chrome-extension) and extract it. You can also build the [extension](../packages/chrome-extension/README.md) locally with `pnpm build:extension`.
2. In Chrome 116 or later, open `chrome://extensions`, enable **Developer mode** and click **Load unpacked**. Choose `packages/chrome-extension/dist` or the folder containing the extracted `manifest.json`.
3. Start the app with the development server. Select **xmob** in DevTools or click the pinned xmob toolbar icon for a side panel.

To try [File review](examples.md#file-review), run `pnpm dev:react` or `pnpm dev:solid` and open the URL it prints. The embedded demos on this site are production builds inside frames. The extension inspects the main document.

From version 0.1.1, open **Settings** in either panel to see the installed version. **Release notes** opens its GitHub release in a new tab.

## Follow a change

Select **Review** in **Components**. The tree follows model injection scopes. Each **Row** has a stable instance number and a filename from its props. Search by name, instance number, prop, field or method. Use **Ctrl+F** or **Cmd+F** to focus search.

1. Hover or focus `pendingOnly` and click **Watch**. Open **Show reactive links** to see the readers and version. Links to computed fields use the atoms already observed by xmob. **Visible dependencies** lists the inputs the inspector can identify among the displayed fields.
2. Check a file in the app and click **Pending only**. **Activity** shows the action, observable writes, reaction runs and unmounts. Select a model link to inspect a live instance. Filter by event type or the selected model.
3. In **Watches**, expand the recent values for `pendingOnly`. Each pin retains up to 30 different consecutive previews across model selections. A removed field becomes unavailable.
4. Open **Runtime** for the shared graph, pending reaction queue, current action depth and `enforceActions`. Short internal keys appear beside descriptive names. Synchronous actions usually finish between samples. Use **Activity** to see events within a batch.

## Inspect values and methods

- **State** includes own and inherited fields, symbol keys, nested objects, arrays, maps and sets. Expand a branch to inspect it. Large branches load 100 rows at a time. Use the console for deeper objects.
- **Props** shows the current inputs. **Providers** shows local and inherited service bindings. Unresolved factories stay lazy.
- **Read** evaluates a getter or computed value once. Use **Read again** to update the result. Periodic inspection skips ordinary accessors and never invokes methods.
- **Edit** accepts JSON for writable scalar fields. Props and the global runtime are read-only. **Call** accepts comma-separated JSON arguments such as `2, "USD"`. Leave the input empty for a method with no arguments. Calls run inside the owning model's injector and action. Promise results and exceptions appear in the panel.
- **Copy** takes a bounded snapshot without invoking ordinary getters. Use the terminal button to keep a live reference in the page console as `$xmob1`, `$xmob2` and so on. This reference keeps the object alive until you delete it with `delete globalThis.$xmob1` or reload the page.

**Edits, explicit getter reads and method calls run in the application.** They can start requests, change persisted data or trigger navigation. The extension does not undo their effects.

## What the inspector can see

**Components** lists active `component()` and `createModel()` instances. Ordinary JSX functions without a model have no instance to inspect. Abandoned renders and server-side work stay out of the tree. JavaScript `#private` fields and closed-over local variables are inaccessible.

**Runtime** includes standalone objects initialized by `makeObservable` or `makeAutoObservable` outside a DI context. Give a store a name to distinguish its instances.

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

The browser development registry holds weak references. Destroying a scope removes its model immediately. Production builds and older versions of core can expose a read-only graph without component information. If **Runtime only** appears, check the app's core version, restart the development server and reload the page.

## Access and retention

Clicking the toolbar icon grants temporary access to the active tab. For automatic switching, allow HTTP and HTTPS sites in the side panel's **Settings**. The same menu removes this permission. Chrome restricts extensions on internal pages. The DevTools tab uses the inspected window directly.

While visible, each panel samples the page every 500 ms. **Pause** stops automatic refresh. **Refresh** reads the page once. Watches sample previews and can miss intermediate values. The page keeps up to 256 recent event records during inspection and each panel shows up to 300. Events contain labels, instance IDs and counts. Arguments and return values stay out of the event log.

Inspection runs locally. The extension loads its own bundled scripts, makes no external network requests and saves only the theme preference. Field values, pinned histories and commands stay in the current panel session. Loading a new document discards the session. The two panels have independent selections and watches.
