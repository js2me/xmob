# reaction

`reaction(expression, effect, options?)` следит за результатом функции `expression`. Когда результат меняется, xmob выполняет `effect` как действие. Вызов `reaction` возвращает функцию отписки.

```ts
import { observable, reaction } from '@xmob/core';

const doc = observable({ id: 1, title: 'Draft' });
const stop = reaction(
  () => doc.id,
  (id, previous) => console.log(previous, id, doc.title),
);

doc.title = 'Published'; // эффект не запускается
doc.id = 2; // 1 2 Published
stop();
```

Реакция следит за `doc.id`. Поле `doc.title` читает только эффект, поэтому смена заголовка его не запускает. Когда меняется `doc.id`, эффект выводит оба идентификатора и текущий заголовок.

## Какие поля отслеживает reaction и как отписаться {#parameters-and-return-value}

- `expression(reader): T` возвращает значение для сравнения. xmob отслеживает поля, которые эта функция читает синхронно. Для отписки у аргумента `reader` типа `IReactionPublic` есть метод `dispose()`.
- `effect(next, previous, context)` получает новое и предыдущее значения. Чтение полей внутри эффекта не создаёт подписок. В `context` типа `IReactionContext` доступны `dispose()` и [`onCleanup(fn)`](autorun.md#cleanup-example). xmob вызывает функцию очистки перед следующим запуском эффекта и при отписке. Если результаты `expression` равны, xmob пропускает и очистку, и эффект.

В примере `stop()` вызывает функцию отписки типа `IReactionDisposer`. По умолчанию [инжектор](create-injector.md) останавливает реакцию при уничтожении.

## Параметры {#options}

В `IReactionOptions<T, Immediate>` входят [параметры `autorun`](autorun.md#options) (`name`, `signal`, `delay`, `scheduler`, `onError` и `manualCleanup`) и два дополнительных параметра.

- При `fireImmediately: true` эффект срабатывает уже при первом чтении. В первый раз `previous` равен `undefined`, затем содержит предыдущий результат `expression`. По умолчанию `fireImmediately` равен `false`.
- `equals(previous, next)` по умолчанию использует `Object.is`. Если сравнение возвращает `true`, xmob пропускает эффект. Готовые функции сравнения есть в [`comparer`](comparer.md).

Обычно xmob вызывает `expression` сразу при создании подписки. Внутри действия или транзакции xmob откладывает первый вызов до конца внешнего блока. Например, если `runInAction` вызывает `transaction`, а та создаёт подписку, `expression` выполнится при завершении `runInAction`.

В модели компонента первый запуск происходит при монтировании. Параметры `delay` и `scheduler` влияют только на последующие вызовы.

Без `onError` синхронное исключение в `expression` или `effect` останавливает эту подписку `reaction` и передаётся вызывающему коду.

## Отслеживание отдельных полей {#select-individual-fields}

Выражение `() => state.user` отслеживает замену объекта. Чтобы заметить изменения отдельных полей, прочитайте их в выражении. Если возвращаете массив значений, сравнивайте его элементы через `comparer.shallow`.

```ts
import { comparer, observable, reaction } from '@xmob/core';

const state = observable({ user: { first: 'Ada', last: 'Lovelace' } });
const stop = reaction(
  () => [state.user.first, state.user.last],
  (names) => console.log(names.join(' ')),
  { equals: comparer.shallow, fireImmediately: true },
); // Ada Lovelace

state.user = { first: 'Ada', last: 'Lovelace' }; // имя и фамилия не изменились
state.user.last = 'Byron'; // Ada Byron
stop();
```

Чтобы использовать результат в других частях программы, выберите [`computed`](computed.md). Если эффект меняет те же поля, которые читает `expression`, реакция может зациклиться и вызвать [ошибку xmob 2](/ru/errors/2.md). Для ручного управления перерисовкой есть [класс `Reaction`](reaction-class.md).
