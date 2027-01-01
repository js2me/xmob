# Колекції та знімки даних {#collections-and-snapshots}

Для доступу за індексом використовуйте [масив](api/observable-array.md), для пошуку за ключем — [Map](api/observable-map.md), для унікальних значень — [Set](api/observable-set.md). Для іменованих полів підійде звичайний об’єкт. Усі чотири структури можна змінювати на місці.

## Як змінювати масив на місці {#arrays}

```ts
import { observable } from '@xmob/core';

const paths = observable.array(['one.ts', 'two.ts']);
paths.push('three.ts');
paths[0] = 'renamed.ts';
paths.splice(1, 1);
paths.remove('three.ts'); // true
const removed = paths.replace(['new.ts']); // ['renamed.ts']
console.log(removed, paths.length);
paths.clear();
```

`remove` видаляє перший збіг і повертає `true`, а за відсутності елемента — `false`. Метод `replace` замінює весь список, `clear` очищає його. Обидва повертають масив видалених елементів.

xmob відстежує масив як ціле. Реакція, що читає `paths[0]`, може запуститися знову, коли зміниться елемент за іншим індексом. Методи на кшталт `splice` групують записи, тому реакція бачить лише кінцевий стан масиву.

## Про які зміни повідомляють Map і Set {#maps-and-sets}

```ts
import { autorun, observable } from '@xmob/core';

const files = observable.map<string, { lines: number }>();
const selected = observable.set<string>();
const stop = autorun(() => console.log(files.get('a')?.lines));

files.set('b', { lines: 4 });
files.set('a', { lines: 2 });
files.get('a')!.lines++;
selected.add('a');
files.merge({ c: { lines: 5 } });
selected.replace(['b', 'c']);
stop();
```

Через `map.get(id)` можна підписатися на ключ ще до його появи. Зміни інших ключів не вплинуть на цю підписку.

Спочатку `autorun` виводить `undefined`. Додавання ключа `'b'` не запускає реакцію. Коли з’являється ключ `'a'`, реакція виводить `2` і підписується на поле `lines`. Після `lines++` у консолі з’являється `3`.

| Що читає `autorun`                       | Коли він запускається повторно                                                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `map.get(id)`                            | Додавання, зміна або видалення значення за ключем `id`                                                                              |
| `map.has(id)`                            | Ключ з’явився або зник                                                                                                              |
| `map.size`, `map.keys()`                 | Змінилися ключі або їхній порядок                                                                                                   |
| `map.values()`, `map.entries()`, перебір | Змінився запис або його позиція                                                                                                     |
| `set.has(id)`, `set.size`, перебір Set   | До множини додали елемент, видалили його або заново заповнили множину через [`replace`](api/observable-set.md#methods-and-tracking) |

Щоб оновити лише передані ключі, викличте `map.merge(entries)`. Якщо передаєте всю Map, використайте `map.replace(entries)`. Метод видалить відсутні ключі й відтворить новий порядок.

За замовчуванням xmob додає до Set спостережувану копію звичайного об’єкта, тому `set.has` для початкового об’єкта поверне `false`. Щоб шукати за початковим посиланням, укажіть `{ deep: false }`. Інший варіант — зберігати в Set ідентифікатори.

## Поля, що з’являються пізніше {#dynamic-fields}

```ts
import { autorun, keys, observable, remove, set } from '@xmob/core';

const filters = observable<Record<string, string>>({});
const stop = autorun(() => console.log(keys(filters), filters.owner));
filters.owner = 'Ada';
set(filters, { state: 'open', owner: 'Lin' });
remove(filters, 'owner');
stop();
```

`filters.owner` відстежує значення, `'owner' in filters` — наявність ключа, `keys(filters)` — набір ключів. На додавання іншого ключа відреагує лише останній вираз.

[`keys`, `values` та `entries`](api/collection-helpers.md) повертають масиви. `get` читає значення, а `has` перевіряє наявність ключа. `set` може записати одне поле, оновити кілька або додати значення до Set. `remove` видаляє поле, запис Map або елемент Set. У масиві він видаляє елемент за індексом і зсуває наступні.

## Як зробити знімок за допомогою toJS {#convert-to-plain-data}

Щоб зберегти поточний стан колекції, викличте [`toJS`](api/to-js.md). Навіть якщо додати `'index.ts'` до `selection.paths`, на знімку залишиться лише `'README.md'`.

```ts
import { observable, toJS } from '@xmob/core';

const selection = observable({ paths: new Set(['README.md']) });
const copy = toJS(selection);
selection.paths.add('index.ts');

console.log(copy.paths.size); // 1
console.log(JSON.stringify({ paths: [...copy.paths] }));
```

`toJS` отримує значення з `box` і `computed`, копіює спостережувані масиви, Map і Set. В об’єктів функція копіює власні перелічувані поля з рядковими ключами. Циклічні посилання зберігаються. Ключі Map і неспостережувані об’єкти залишаються спільними для оригіналу й копії.

Для JSON виберіть потрібні поля, розірвіть цикли й перетворіть Map і Set у формат, зрозумілий отримувачу. Якщо потрібні результати гетерів, додайте їх явно. Методи прототипу й неперелічувані аксесори не потраплять до результату.
