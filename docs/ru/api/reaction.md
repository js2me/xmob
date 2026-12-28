# reaction

`reaction(expression, effect, options?)` следит за результатом `expression`. Когда результат меняется, xmob запускает `effect` внутри действия.

В примере запуск зависит только от `doc.id`. При смене заголовка в консоли ничего не появится. При переходе к документу `2` вы увидите оба идентификатора и новый заголовок.

```ts
import { observable, reaction } from '@xmob/core';

const doc = observable({ id: 1, title: 'Draft' });
const stop = reaction(
  () => doc.id,
  (id, previous) => console.log(previous, id, doc.title),
);

doc.title = 'Published'; // only the effect reads the title
doc.id = 2; // 1 2 Published
stop();
```

## Какие чтения создают подписку {#parameters-and-return-value}

- `expression(reader): T` синхронно читает зависимости и возвращает значение для сравнения. У аргумента `reader` типа `IReactionPublic` есть метод `dispose()` для отписки.
- `effect(next, previous, context)` получает новое и предыдущее значения. Чтение внутри эффекта не создаёт подписок. В `context` типа `IReactionContext` есть `dispose()` и [`onCleanup(fn)`](autorun.md#cleanup-example). Очистка срабатывает перед следующим вызовом эффекта и при отписке. Если значения равны, текущий эффект продолжает работать.
- Для отписки вызовите функцию типа `IReactionDisposer`, которую вернула `reaction`. По умолчанию реакция также остановится при уничтожении её [инжектора](create-injector.md).

## Параметры {#options}

`IReactionOptions<T, Immediate>` принимает [параметры `autorun`](autorun.md#options) (`name`, `signal`, `delay`, `scheduler`, `onError` и `manualCleanup`). Ещё два параметра определяют, когда запускать эффект.

- При `fireImmediately: true` эффект сработает уже при первом чтении. На этом вызове `previous` будет `undefined`, на следующих — предыдущим результатом. По умолчанию `fireImmediately` равен `false`.
- `equals(previous, next)` по умолчанию использует `Object.is`. Если сравнение вернёт `true`, xmob пропустит эффект. Готовые функции сравнения есть в [`comparer`](comparer.md).

Первое чтение происходит после активации модели, когда завершается текущая группа изменений. `delay` и `scheduler` влияют только на последующие чтения.

## Как следить за именем при замене объекта пользователя {#select-individual-fields}

`() => state.user` следит за заменой объекта пользователя. Чтобы заметить правки имени и фамилии, прочитайте `first` и `last`. При каждом чтении создаётся новый массив, поэтому `comparer.shallow` сравнивает его элементы. Замена объекта с тем же именем и фамилией ничего не выведет.

```ts
import { comparer, observable, reaction } from '@xmob/core';

const state = observable({ user: { first: 'Ada', last: 'Lovelace' } });
const stop = reaction(
  () => [state.user.first, state.user.last],
  (names) => console.log(names.join(' ')),
  { equals: comparer.shallow, fireImmediately: true },
); // Ada Lovelace

state.user = { first: 'Ada', last: 'Lovelace' }; // no output
state.user.last = 'Byron'; // Ada Byron
stop();
```

Если результат нужен в других частях программы, подойдёт [`computed`](computed.md). Если эффект постоянно меняет то, за чем сам следит, см. [xmob 2](/ru/errors/2.md). Для рендерера, который сам планирует обновления, есть [класс `Reaction`](reaction-class.md).
