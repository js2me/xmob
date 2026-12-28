# untracked

`untracked<T>(fn: () => T): T` синхронно вызывает `fn` и возвращает её результат. Вызывающая функция не подписывается на значения, прочитанные внутри `fn`.

В примере нужна одна запись в журнале на каждую версию файла. Переименование само по себе ничего не выведет. Когда номер версии изменится, в журнал попадёт уже новое имя.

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

## Где читать поле {#tracking-boundaries}

Читайте само поле внутри функции. В `untracked(() => file.name)` чтение `name` пройдёт без подписки. В `untracked(() => file).name` к моменту чтения `name` отслеживание уже снова включено.

`untracked` влияет только на чтение. Если нужно ещё и сгруппировать записи, используйте [`runInAction`](run-in-action.md). Чтобы разделить отслеживаемое выражение и эффект, подойдёт [`reaction`](reaction.md).
