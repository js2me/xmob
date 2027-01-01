# untracked

`untracked<T>(fn: () => T): T` сразу вызывает `fn` и возвращает её результат. Так можно прочитать поле в реакции без подписки на его изменения.

Например, нужно выводить имя файла при каждой новой версии. Переименование файла не должно запускать `autorun`.

```ts
import { autorun, observable, untracked } from '@xmob/core';

const file = observable({ name: 'notes.md', revision: 1 });
const stop = autorun(() => {
  const name = untracked(() => file.name);
  console.log(name, file.revision); // notes.md 1
});

file.name = 'todo.md'; // В консоли ничего не появится
file.revision++; // todo.md 2
stop();
```

## Где читать поле {#tracking-boundaries}

В `untracked(() => file.name)` функция читает `name`, пока отслеживание отключено. Поэтому `autorun` выводит новое имя `todo.md` только после изменения `file.revision`.

В выражении `untracked(() => file).name` функция возвращает сам объект. К моменту обращения к `.name` xmob уже отслеживает зависимости, поэтому `autorun` сработает и при переименовании.

Если нужно ещё и сгруппировать изменения, используйте [`runInAction`](run-in-action.md). Чтобы отдельно указать, за какими данными следить и что делать при их изменении, используйте [`reaction`](reaction.md).
