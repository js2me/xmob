# untracked

`untracked<T>(fn: () => T): T` calls `fn` synchronously and returns its result. Observable reads in the callback do not subscribe the surrounding reader.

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

## Tracking boundaries

Only reads inside `fn` are excluded. Reading a field **after** returning its containing object still tracks that field. The original tracking context resumes as soon as `fn` exits.

`untracked` leaves writes and batching alone. To group writes in an untracked callback, use [`runInAction`](run-in-action.md). To track a selector separately from its effect, use [`reaction`](reaction.md).
