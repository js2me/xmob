# untracked

`untracked<T>(fn: () => T): T` runs `fn` synchronously and returns its result without subscribing the caller to what `fn` reads.

Log the current filename once per revision, even if someone renames the file several times between revisions.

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

Keep the property access inside the callback. `untracked(() => file.name)` skips the read of `name`. In `untracked(() => file).name`, tracking has already resumed when you read `name`.

`untracked` changes only how reads work. To group writes as well, use [`runInAction`](run-in-action.md). To track an expression separately from the effect it triggers, use [`reaction`](reaction.md).
