# reaction

`reaction(expression, effect, options?)` відстежує результат `expression`. Коли він змінюється, xmob виконує `effect` у межах дії.

Тут лише `doc.id` визначає, коли виводити дані. Зміна самого заголовка нічого не виведе. Після переходу до документа `2` з’являться обидва ідентифікатори й поточний заголовок.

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

## Де читати значення й де виконувати ефект {#parameters-and-return-value}

- `expression(reader): T` синхронно читає залежності й повертає значення для порівняння. Щоб припинити відстеження, викличте `reader.dispose()` на аргументі типу `IReactionPublic`.
- `effect(next, previous, context)` отримує нове й попереднє значення. Його читання не створюють підписок. Аргумент `IReactionContext` надає `dispose()` і [`onCleanup(fn)`](autorun.md#cleanup-example). Очищення виконується перед наступним ефектом і під час зупинки. За рівних значень поточний ефект залишається активним.
- Для зупинки викличте повернений `IReactionDisposer`. Типово знищення [інжектора](create-injector.md), що створив реакцію, також її зупиняє.

## Параметри {#options}

`IReactionOptions<T, Immediate>` містить [параметри `autorun`](autorun.md#options) (`name`, `signal`, `delay`, `scheduler`, `onError` та `manualCleanup`) і два налаштування, які визначають момент запуску ефекту.

- Типове значення `fireImmediately` — `false`. Передайте `true`, щоб запустити ефект уже під час першого читання. Тоді `previous` дорівнює `undefined`. Наступні виклики отримують попередній результат.
- `equals(previous, next)` за замовчуванням використовує `Object.is`. Поверніть `true`, щоб пропустити ефект. Інші вбудовані порівняння є в [`comparer`](comparer.md).

Після активації власника перше читання відбувається наприкінці поточної групи змін. `delay` та `scheduler` впливають лише на подальші читання.

## Як стежити за іменем навіть після заміни об’єкта користувача {#select-individual-fields}

`() => state.user` відстежує заміну об’єкта користувача. Для реакції на зміну імені читайте `first` і `last`. Кожне читання створює новий масив, тому `comparer.shallow` порівнює ім’я й прізвище. Заміна користувача на інший об’єкт Ada Lovelace нічого не виведе.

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

Якщо результат потрібен іншому коду, використайте [`computed`](computed.md). Якщо ефект постійно змінює власні вхідні дані, дивіться [xmob 2](/uk/errors/2.md). Для рендерера, що сам планує оновлення, є [клас `Reaction`](reaction-class.md).
