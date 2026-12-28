# Where to keep state {#choosing-a-lifetime}

If only one component needs a value, keep it in that component’s [model](models.md). For shared data, [register a service](di.md#register-providers) on the nearest common parent that stays mounted for as long as you need the data.

## Each list has its own filter {#views-and-models}

In the [file review example](examples.md), the **Pending only** button toggles the `pendingOnly` field on the list model, `Review`. Put two lists on the same page and each gets its own `Review` instance. You can filter one list while the other still shows every file.

## Why a checkmark survives filtering {#dependency-injection}

Check `src/router.ts` and turn on **Pending only**. The row disappears. Turn the filter off and the row comes back checked.

Filtering unmounts the row component. If we kept the checkmark on its `Row` model, the new row would have no way to know you’d already reviewed the file.

The example stores reviewed file paths in a service called `ReviewedFiles`. The list model registers it with `static providers = [ReviewedFiles]`. The list and its rows all get the same instance when they call `inject(ReviewedFiles)`.

- When you check a file, `row.toggle()` adds its path to `reviewed.paths`. Unchecking it removes the path.
- The `row.checked` getter looks up the path in that set. That’s how a new row knows you’ve already reviewed the file.
- The `review.pending` getter returns the files missing from the set. The [counter](../examples/file-list.tsx) gets the list model with `inject(Review)` and displays `review.pending.length`.

::: details List and row models from the example

<<< ../examples/review.ts

:::

## Keep checkmarks when switching tabs {#project-state}

Suppose a project page has two tabs, Files and History. Switching to History unmounts the file list and releases its service. When you return to Files, you have to check the same files again.

To keep the checkmarks, move the registration for `ReviewedFiles` from `Review` to the project page’s model. The page stays mounted while you switch tabs.

```diff
 class Project {
+  static providers = [ReviewedFiles];
 }

 export class Review {
-  static providers = [ReviewedFiles];

   private reviewed = inject(ReviewedFiles);
   pendingOnly = false;
```

Now the new list gets the same `ReviewedFiles` instance from the project. The checkmarks are still there. The filter resets because `pendingOnly` still belongs to the list.

**Related examples**

- <span id="subscriptions"></span>[Cancel a request when the user picks a different file](reactions.md#restart-work-when-inputs-change)
- <span id="server-rendering-and-client-work"></span>[Use a separate injector for each HTTP request](ssr.md#per-request-state)
- <span id="microfrontends"></span><span id="application-modules"></span>[Give a panel its own counter](examples.md#connect-a-module)
