# Where to keep state {#choosing-a-lifetime}

Decide **who needs the data** and **when it can reset**. If several components use the same data, find the nearest common parent that stays mounted for as long as they need it.

| Goal                                | Where to keep the data        |
| ----------------------------------- | ----------------------------- |
| Filter each file list independently | A field on the list model     |
| Keep checkmarks when filtering rows | A service on the list         |
| Keep checkmarks when switching tabs | A service on the project page |

## State for one component {#views-and-models}

The file list keeps its filter setting in the `pendingOnly` field of its model, `Review`. Each time a list mounts, xmob creates a new `Review` instance. That’s why two lists on the same page can have different filters.

Check `src/router.ts` and click **Pending only**. The row disappears. Turn the filter off and the row comes back checked. Click **Reset** and the checkmark disappears.

<script setup>
import Examples from './components/Examples.vue'
</script>

<Examples review-only />

::: details How the filter button uses the list model

The call to `component(Review, view)` creates the `FileList` component. xmob passes the list model to `view`. Clicking the button calls `review.toggleFilter()` to change `pendingOnly`. That field determines which files the `review.visible` getter returns.

<<< ../examples/file-list.tsx

:::

## A service shared by the list and its rows {#dependency-injection}

Filtering removes the row from the component tree. When you turn the filter off, xmob creates a new `Row` model. A checkmark stored on the old `Row` would be lost.

The list stays mounted. You could keep the checkmarks on `Review` and call `inject(Review)` in each row to get the list model. This example uses a separate service, `ReviewedFiles`, so you can easily move the checkmarks up to the page.

The list model declares `static providers = [ReviewedFiles]`. Each list gets its own service. The list and its rows all get the same instance when they call `inject(ReviewedFiles)`.

When you check a file, the row adds its path to `reviewed.paths`. The filter hides files in that set. When the row comes back, its `checked` getter finds the path in the same set and returns `true`.

Clicking **Reset** or switching between React and Solid restarts the example. The new list gets a service with an empty set of paths, so all the files are unchecked.

::: details The list model, row model and service

<<< ../examples/review.ts

:::

## When to keep state on the page {#project-state}

Suppose a project page has two tabs, Files and History. If switching to History unmounts the list, you lose the checkmarks. If it only hides the list with CSS, the checkmarks stay.

To keep the checkmarks after the list unmounts, move the registration for `ReviewedFiles` to the project page’s model, `Project`. The page stays mounted across both tabs.

```diff
 class Project {
+  static providers = [ReviewedFiles];
 }

 export class Review {
-  static providers = [ReviewedFiles];

   private reviewed = inject(ReviewedFiles);
   pendingOnly = false;
```

Keep the calls to `inject(ReviewedFiles)` as they are. The search starts at the current model and goes up the tree. If you leave a registration on `Review` as well, the list will find its own service before reaching `Project`.

Now when you return to Files, the checkmarks are still there. All lists under the same `Project` share them. Each list still owns `pendingOnly`, so its filter resets when the list mounts again.

<div id="subscriptions"></div>
<div id="server-rendering-and-client-work"></div>
<div id="microfrontends"></div>
<div id="application-modules"></div>
