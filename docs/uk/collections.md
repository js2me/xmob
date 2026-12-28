# Колекції та знімки даних {#collections-and-snapshots}

У списку файлів [масив](api/observable-array.md) може задавати порядок відображення, [Map](api/observable-map.md) — знаходити файл за ідентифікатором, а [Set](api/observable-set.md) — зберігати вибрані ідентифікатори. Для іменованих фільтрів на зразок `owner` зручний звичайний об’єкт. Усі чотири структури можна змінювати на місці.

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

`remove` видаляє перший відповідний елемент і повідомляє, чи знайшов його. Тут `replace` замінює останній шлях `renamed.ts` на `new.ts`. І `replace`, і `clear` повертають видалені елементи.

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

Перше читання `files.get('a')` поверне `undefined` і підпише реакцію на цей ключ. Додавання `b` нічого не виведе. Після додавання `a` з’явиться `2`, а після зміни поля `lines` — `3`.

| Що читає код                             | Що запускає оновлення                                  |
| ---------------------------------------- | ------------------------------------------------------ |
| `map.get(id)`                            | Додавання, зміна або видалення значення за ключем `id` |
| `map.has(id)`                            | Ключ з’явився або зник                                 |
| `map.size`, `map.keys()`                 | Змінилися ключі або їхній порядок                      |
| `map.values()`, `map.entries()`, перебір | Змінився запис або його позиція                        |
| `set.has(id)`, `set.size`, перебір       | Додавання елементів до множини або видалення з неї     |

Щоб оновити лише передані ключі, викличте `map.merge(entries)`. Якщо передаєте всю Map, використайте `map.replace(entries)`. Метод видалить відсутні ключі й відтворить новий порядок. Зміна порядку не сповіщає підписників `get(id)` чи `has(id)`. Заміна значення за наявним ключем впливає на `get(id)`, а `has(id)` і далі повертає true.

Під час додавання звичайного об’єкта Set може обгорнути його. Тоді за початковим посиланням об’єкт можна не знайти. Зберігайте ідентифікатори або передайте `{ deep: false }`, щоб зберегти початкові об’єкти.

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

Цей `autorun` читає і `keys(filters)`, і `filters.owner`. Додавання `state` змінює список ключів. Реакція, що прочитала лише `filters.owner`, проігнорувала б цю зміну. Щоб відстежити тільки наявність `owner`, прочитайте `'owner' in filters`. Якщо змінити `'Ada'` на `'Lin'`, результат перевірки залишиться true.

[`keys`, `values` та `entries`](api/collection-helpers.md) повертають масиви. `get` читає значення, а `has` перевіряє наявність ключа. `set` може записати одне поле, оновити кілька або додати значення до Set. `remove` видаляє поле, запис Map або елемент Set. У масиві він видаляє елемент за індексом і зсуває наступні.

## Як зробити знімок за допомогою toJS {#convert-to-plain-data}

```ts
import { observable, toJS } from '@xmob/core';

const selection = observable({ paths: new Set(['README.md']) });
const copy = toJS(selection);
selection.paths.add('index.ts');

console.log(copy.paths.size); // 1
console.log(JSON.stringify({ paths: [...copy.paths] }));
```

Коли до початкової множини додати `index.ts`, у знімку й далі буде один шлях. [`toJS`](api/to-js.md) розпаковує box та обчислювані значення, копіює спостережувані масиви, Map і Set, а в спостережуваних об’єктів — власні перелічувані властивості з рядковими ключами. Ключі Map і неспостережувані об’єкти зберігаються за посиланням, цикли між спостережуваними об’єктами теж зберігаються.

Для JSON виберіть потрібні поля, розірвіть цикли й перетворіть Map і Set у формат, зрозумілий отримувачу. Тут ми перетворюємо `paths` на масив. Якщо потрібні результати гетерів, додайте їх явно. Методи прототипу й неперелічувані аксесори не потраплять до результату.
