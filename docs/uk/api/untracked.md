# untracked

`untracked<T>(fn: () => T): T` синхронно виконує `fn` і повертає результат. Код, що викликав функцію, не підписується на значення, які читає `fn`.

Тут потрібен один запис у журналі на кожну версію. Саме перейменування файлу нічого не виводить. Коли версія зміниться, наступний рядок міститиме актуальну назву.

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

## Де читати поле {#tracking-boundaries}

Звертайтеся до властивості всередині переданої функції. `untracked(() => file.name)` пропускає читання `name`. У `untracked(() => file).name` на момент читання `name` відстеження вже відновилося.

`untracked` впливає лише на читання. Щоб також згрупувати записи, використайте [`runInAction`](run-in-action.md). Для відстеження виразу окремо від його ефекту використайте [`reaction`](reaction.md).
