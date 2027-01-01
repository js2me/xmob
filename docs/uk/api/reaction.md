# reaction

`reaction(expression, effect, options?)` стежить за результатом функції `expression`. Коли результат змінюється, xmob виконує `effect` як дію. Виклик `reaction` повертає функцію скасування підписки.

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

Реакція стежить за `doc.id`. Поле `doc.title` читає лише ефект, тому зміна заголовка його не запускає. Коли змінюється `doc.id`, ефект виводить обидва ідентифікатори й поточний заголовок.

## Де читати значення й де виконувати ефект {#parameters-and-return-value}

- `expression(reader): T` повертає значення для порівняння. xmob відстежує поля, які ця функція читає синхронно. Щоб відписатися, викличте метод `dispose()` аргументу `reader` типу `IReactionPublic`.
- `effect(next, previous, context)` отримує нове й попереднє значення. Читання полів усередині ефекту не створює підписок. У `context` типу `IReactionContext` доступні `dispose()` і [`onCleanup(fn)`](autorun.md#cleanup-example). xmob викликає функцію очищення перед наступним запуском ефекту й під час відписки. Якщо результати `expression` рівні, xmob пропускає й очищення, і ефект.

У прикладі `stop()` викликає функцію скасування підписки типу `IReactionDisposer`. За замовчуванням [інжектор](create-injector.md) зупиняє реакцію під час закриття.

## Параметри {#options}

`IReactionOptions<T, Immediate>` містить [параметри `autorun`](autorun.md#options) (`name`, `signal`, `delay`, `scheduler`, `onError` та `manualCleanup`) і два налаштування, які визначають момент запуску ефекту.

- З `fireImmediately: true` ефект спрацьовує вже під час першого читання. Тоді `previous` дорівнює `undefined`, а надалі містить попередній результат `expression`. За замовчуванням `fireImmediately` дорівнює `false`.
- `equals(previous, next)` за замовчуванням використовує `Object.is`. Поверніть `true`, щоб пропустити ефект. Інші вбудовані порівняння є в [`comparer`](comparer.md).

Зазвичай xmob викликає `expression` одразу під час створення підписки. Усередині дії або транзакції xmob відкладає перший виклик до кінця зовнішнього блоку. Наприклад, якщо `runInAction` викликає `transaction`, а та створює підписку, `expression` виконається наприкінці `runInAction`. Параметри `delay` і `scheduler` впливають лише на подальші читання.

Без `onError` синхронний виняток в `expression` або `effect` зупиняє цю підписку `reaction` і передається коду, що її викликав.

## Відстеження окремих полів {#select-individual-fields}

Вираз `() => state.user` відстежує заміну об’єкта. Щоб помітити зміни окремих полів, прочитайте їх у виразі. Якщо повертаєте масив значень, порівнюйте його елементи через `comparer.shallow`.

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
