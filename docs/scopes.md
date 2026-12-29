# Where to keep state {#choosing-a-lifetime}

Decide **who needs the data** and **when it can reset**. If several components use the same data, find the nearest common parent that stays mounted for as long as they need it.

| Goal                                | Where to keep the data        |
| ----------------------------------- | ----------------------------- |
| Filter each file list independently | A field on the list model     |
| Keep checkmarks when filtering rows | A service on the list         |
| Keep checkmarks when switching tabs | A service on the project page |

## State for one component {#views-and-models}

Two file lists can have different filters. Keep the filter on the list model if it should reset when the list is removed.

Check `src/router.ts` and click **Pending only**. The row disappears. Turn the filter off and the row comes back checked. Click **Reset** and the checkmark disappears.

<script setup>
import Examples from './components/Examples.vue'
</script>

<Examples review-only />

::: details How the filter button uses the list model

<<< ../examples/file-list.tsx

:::

## A service shared by the list and its rows {#dependency-injection}

Filtering removes the row from the component tree. When you turn the filter off, xmob creates a new `Row` model. A checkmark stored on the old `Row` would be lost.

Keep checkmarks on the list model if they belong only to this list. If several lists might need them, give the marks a service of their own. You can then move that service to a common parent without changing the rows.

::: details The list model, row model and service

<<< ../examples/review.ts

:::

## When to keep state on the page {#project-state}

Suppose a project page has two tabs, Files and History. If switching to History unmounts the list, you lose the checkmarks. If it only hides the list with CSS, the checkmarks stay.

To keep the checkmarks after the list unmounts, move the registration for `ReviewedFiles` to the project page’s model, `Project`. The page stays mounted across both tabs.

```diff
 class Project {
+  reviewed = inject.scoped(ReviewedFiles);
 }

 export class Review {
-  private reviewed = inject.scoped(ReviewedFiles);
+  private reviewed = inject.get(ReviewedFiles);
   pendingOnly = false;
```

Leave the rows alone. If the list still used `scoped`, its service would hide the page’s service from every row.

When you return to Files, the checkmarks remain and the filter resets.

<div id="subscriptions"></div>
<div id="server-rendering-and-client-work"></div>
<div id="microfrontends"></div>
<div id="application-modules"></div>
