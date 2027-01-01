# untracked

`untracked<T>(fn: () => T): T` runs `fn` synchronously and returns its result without subscribing the caller to what `fn` reads.

```ts
import { autorun, observable, untracked } from '@xmob/core';

const file = observable({ name: 'notes.md', revision: 1 });
const stop = autorun(() => {
  const name = untracked(() => file.name);
  console.log(name, file.revision); // notes.md 1
});

file.name = 'todo.md'; // no output
file.revision++; // todo.md 2
stop();
```

## Where to read the field {#tracking-boundaries}

In `untracked(() => file.name)`, the function reads the name while tracking is off. The `autorun` callback prints the new name `todo.md` only after `file.revision` changes.

In `untracked(() => file).name`, tracking has already resumed by the time you read `.name`. Renaming the file would also trigger the reaction.

`untracked` changes only how reads work. To group writes as well, use [`runInAction`](run-in-action.md). To track an expression separately from the effect it triggers, use [`reaction`](reaction.md).
