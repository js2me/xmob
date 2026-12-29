# Коллекции и снимки данных {#collections-and-snapshots}

Для списка файлов пригодятся сразу три коллекции. В [массиве](api/observable-array.md) удобно задать порядок строк, в [Map](api/observable-map.md) — найти файл по идентификатору, а в [Set](api/observable-set.md) — хранить идентификаторы выделенных файлов. Для фильтров вроде `owner` подойдёт обычный объект. Все эти структуры можно менять на месте.

## Изменения в массиве {#arrays}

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

`remove` удаляет первое совпадение и возвращает `true`, если оно нашлось. И `replace`, и `clear` возвращают массив удалённых элементов.

xmob отслеживает массив целиком. Реакция, которая читает `paths[0]`, может сработать при изменении другого элемента. Метод `splice` объединяет свои записи, поэтому реакция увидит уже готовый массив.

## На какие изменения реагируют Map и Set {#maps-and-sets}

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

Строка может подписаться на свой файл по идентификатору ещё до загрузки списка. Изменения в других файлах эту подписку не затронут.

| Что читает код                               | Когда он выполнится снова                             |
| -------------------------------------------- | ----------------------------------------------------- |
| `map.get(id)`                                | По ключу `id` добавили, заменили или удалили значение |
| `map.has(id)`                                | Ключ появился или исчез                               |
| `map.size`, `map.keys()`                     | Изменился набор ключей или их порядок                 |
| `map.values()`, `map.entries()`, перебор Map | Изменилась запись или порядок обхода                  |
| `set.has(id)`, `set.size`, перебор Set       | В множество добавили элемент или удалили его          |

`map.merge(entries)` обновляет только переданные ключи. Если у вас полный список записей, вызовите `map.replace(entries)`. Метод удалит отсутствующие ключи и восстановит порядок из нового списка.

При добавлении обычного объекта в Set xmob может его обернуть. Тогда поиск по исходной ссылке не найдёт элемент. Храните в множестве идентификаторы или укажите `{ deep: false }`, чтобы сохранить исходные объекты.

## Поля, которых ещё нет {#dynamic-fields}

```ts
import { autorun, keys, observable, remove, set } from '@xmob/core';

const filters = observable<Record<string, string>>({});
const stop = autorun(() => console.log(keys(filters), filters.owner));
filters.owner = 'Ada';
set(filters, { state: 'open', owner: 'Lin' });
remove(filters, 'owner');
stop();
```

Чтобы следить за значением, читайте `filters.owner`. Для проверки наличия поля достаточно `'owner' in filters`. Если набор фильтров может меняться, `keys(filters)` позволит заметить и появление новых ключей.

[`keys`, `values` и `entries`](api/collection-helpers.md) возвращают массивы. `get` читает значение, а `has` проверяет наличие ключа. Через `set` можно записать одно поле, обновить несколько полей за раз или добавить элемент в Set. `remove` удаляет поле объекта, запись Map или элемент Set. В массиве он удаляет элемент по индексу и сдвигает следующие элементы.

## Снимок данных с помощью toJS {#convert-to-plain-data}

```ts
import { observable, toJS } from '@xmob/core';

const selection = observable({ paths: new Set(['README.md']) });
const copy = toJS(selection);
selection.paths.add('index.ts');

console.log(copy.paths.size); // 1
console.log(JSON.stringify({ paths: [...copy.paths] }));
```

[`toJS`](api/to-js.md) извлекает значения из `box` и `computed`, копирует наблюдаемые массивы, Map и Set. У наблюдаемого объекта копируются собственные перечислимые поля со строковыми ключами. Ключи Map и ненаблюдаемые объекты передаются по ссылке. Циклические ссылки между наблюдаемыми объектами сохраняются.

Перед отправкой JSON выберите нужные поля, уберите циклические ссылки и преобразуйте Map и Set в формат, который понимает получатель. Результаты геттеров при необходимости добавьте явно. Методы прототипа и неперечислимые аксессоры в JSON не попадут.
