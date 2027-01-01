# untracked

`untracked<T>(fn: () => T): T` синхронно виконує `fn` і повертає результат. Код, що викликав функцію, не підписується на значення, які читає `fn`.

Наприклад, потрібно виводити назву файлу з кожною новою версією. Перейменування файлу не має запускати `autorun`.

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

У `untracked(() => file.name)` функція читає `name`, доки відстеження вимкнено. Тому `autorun` виводить нову назву `todo.md` лише після зміни `file.revision`.

У виразі `untracked(() => file).name` функція повертає сам об’єкт. На момент звернення до `.name` xmob уже відстежує залежності, тому `autorun` спрацює й у разі перейменування.

Якщо потрібно ще й згрупувати зміни, використовуйте [`runInAction`](run-in-action.md). Щоб окремо визначити, за якими даними стежити й що робити в разі їх зміни, використовуйте [`reaction`](reaction.md).
