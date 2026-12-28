# @xmob/chrome-extension

## 0.1.1

### Patch Changes

- 057e408: Show the installed xmob DevTools version in **Settings** and link directly to its GitHub release notes from both the Chrome side panel and the DevTools tab.

## 0.1.0

### Minor Changes

- 96d7711: Inspect live xmob applications from the Chrome side panel or the **xmob** tab in DevTools. Browse React and Solid component models, props, methods, DI providers and the shared runtime. Search across instances and open reactive links to see which fields a computation reads.

  Pin values to watch their history. Follow actions, observable writes, reactions and model lifetimes in **Activity**. Edit fields, call methods with JSON arguments or save a live reference to the page console.

  Full component inspection requires a browser development build of `@xmob/core` with the model registry. Older versions and production builds can show the runtime graph alone.
