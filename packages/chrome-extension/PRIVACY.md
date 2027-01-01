# xmob DevTools privacy policy

This policy covers the xmob DevTools browser extension. Its only purpose is to help developers inspect and debug xmob applications. Inspection runs locally in your browser. The extension sends no inspected data to the publisher or to third parties. It has no analytics or advertising.

## What the extension reads

When you open the xmob tab in Chrome DevTools, the inspector connects to the page you are debugging. Clicking the toolbar icon gives the side panel temporary access to the active tab. You can optionally allow access to HTTP and HTTPS sites so the open side panel can follow tab changes. You can revoke this permission in the side panel settings or in Chrome.

The side panel uses tab and document identifiers and checks the active tab's URL to determine whether it can inspect the page. It does not build a browsing history. It checks the main frame for an xmob runtime. When available, it reads component models, fields, props, stores, providers, reactive dependencies and runtime events to show how your app works. These values may include personal or sensitive information if your app holds it. Only inspect applications you are authorized to debug.

## What stays on your device

The extension stores your theme preference in local storage. Chrome manages any site permissions you grant. The extension keeps inspected values, search terms, watch history, event previews, source frames and command results in memory, without writing them to disk.

In supported development builds, **Capture arguments** and **Capture changes** are independent and off by default. Both add bounded previews to the in-memory page buffer. The former records action arguments, the latter records values before and after field assignments. These can include sensitive application data. The page recorder stays active while any live panel requests capture. Argument previews are shared. The extension filters change previews for each panel according to when it enabled capture.

In development, opening an observable or watching it requests its current value when readable. This works independently of historical change capture. The page keeps up to 4,096 weak references for observable lookup. These references do not keep application objects alive.

A selected or pinned trace can stay in memory after its events leave the rolling buffer. **Clear events** clears the current panel, including selections and pins. Reloading the inspected document discards the shared recording. Removing the extension clears its saved preference. Source mapping uses inline data and resources already available to Chrome DevTools. The extension makes no requests to source map servers.

## Actions you control

- Copying a value, operation, stack or path writes it to your system clipboard. Clipboard history and synchronization follow your device settings. Clear the clipboard separately if needed.
- Saving a reference in the page console makes it available to scripts on that page until you delete the reference or reload the page.
- Editing a field, evaluating a getter or calling a method runs code in the inspected application. The app may save data, make requests or navigate according to its own behavior.
- Opening release notes or support links takes you to GitHub, which applies its own privacy policy. The extension does not attach inspection data to these links.

## Sharing and limited use

The publisher does not receive, sell or share inspection data. The extension uses the information it accesses solely for debugging the selected application. It does not use this information for advertising, tracking, credit decisions or lending.

The use of information received from Google APIs by xmob DevTools adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/limited-use), including the Limited Use requirements.

## Contact

For questions, open an issue on the [xmob issue tracker](https://github.com/js2me/xmob/issues). Issues are public. Omit sensitive information, credentials and private application data.
