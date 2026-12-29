# Where to keep state {#choosing-a-lifetime}

Decide **who needs the data** and **when it can reset**. If several components use the same data, find the nearest common parent that stays mounted for as long as they need it.

| Goal                                     | Where to keep the data                          |
| ---------------------------------------- | ----------------------------------------------- |
| Isolate state for each mounted component | A field on its model                            |
| Share state with descendants             | A service registered on the component           |
| Preserve state across remounts           | A service on a common parent that stays mounted |

## State for one component {#views-and-models}

Each `Review` instance has its own `pendingOnly` field. Remounting the component resets the field to its initial value.

Check `src/router.ts` and click **Pending only**. The row disappears. Turn the filter off and the row comes back checked. Click **Reset** and the checkmark disappears.

<script setup>
import Examples from './components/Examples.vue'
</script>

<Examples review-only />

::: details JSX for `FileList`

<<< ../examples/file-list.tsx

:::

## A service shared with descendants {#dependency-injection}

Filtering unmounts some `FileRow` components. When they mount again, xmob creates new models. Any state stored on the old instances is lost.

Register `ReviewedFiles` in `Review` to keep the same service instance across `Row` mounts. Other `Review` instances have their own service.

::: details `Review`, `Row` and `ReviewedFiles`

<<< ../examples/review.ts

:::

## Registering a service on a common parent {#project-state}

Unmounting `Review` releases its local `ReviewedFiles`. Hiding the component with CSS keeps both instances alive.

To keep `ReviewedFiles` across `Review` mounts, register it in a parent model such as `Project` that stays mounted.

```diff
 class Project {
+  reviewed = inject.scoped(ReviewedFiles);
 }

 export class Review {
-  private reviewed = inject.scoped(ReviewedFiles);
+  private reviewed = inject.get(ReviewedFiles);
   pendingOnly = false;
```

Keeping `inject.scoped` in `Review` would hide the parent’s service from `Row`. With `inject.get`, both models use the instance from `Project`.

<div id="subscriptions"></div>
<div id="server-rendering-and-client-work"></div>
<div id="microfrontends"></div>
<div id="application-modules"></div>
