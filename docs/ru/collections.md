# Коллекции и снимки данных {#collections-and-snapshots}

Для доступа по индексу используйте [массив](api/observable-array.md), для поиска по ключу — [Map](api/observable-map.md), для уникальных значений — [Set](api/observable-set.md). Для именованных полей подойдёт обычный объект. Все четыре структуры можно менять без создания копии.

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

`remove` удаляет первое совпадение и возвращает `true`, а при отсутствии элемента — `false`. Метод `replace` заменяет весь список, `clear` очищает его. Оба возвращают массив удалённых элементов.

xmob отслеживает массив целиком. Реакция, которая читает `paths[0]`, может сработать и при изменении другого элемента. Даже если `splice` сдвигает несколько элементов, реакция видит только конечный результат.

## На какие изменения реагируют Map и Set {#maps-and-sets}

В Map можно следить за одним ключом, даже если его пока нет. В Set подписка всегда охватывает всё множество.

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

Сначала `autorun` выводит `undefined`. Добавление ключа `'b'` не запускает реакцию. Когда появляется ключ `'a'`, реакция выводит `2` и подписывается на поле `lines`. После `lines++` в консоли появляется `3`.

| Что читает `autorun`                         | Когда он запускается повторно                                                                                                          |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `map.get(id)`                                | По ключу `id` добавили, заменили или удалили значение                                                                                  |
| `map.has(id)`                                | Ключ `id` появился или исчез                                                                                                           |
| `map.size`, `map.keys()`                     | Изменился набор ключей или их порядок                                                                                                  |
| `map.values()`, `map.entries()`, перебор Map | Изменилась запись или порядок обхода                                                                                                   |
| `set.has(id)`, `set.size`, перебор Set       | В множество добавили элемент, удалили его или заново заполнили множество через [`replace`](api/observable-set.md#methods-and-tracking) |

Метод `map.merge(entries)` добавляет или обновляет только переданные записи. Если у вас полный список, вызовите `map.replace(entries)`. Метод удалит лишние ключи и расположит записи в указанном порядке.

По умолчанию xmob помещает в Set наблюдаемую копию обычного объекта, поэтому `set.has` для исходного объекта вернёт `false`. Чтобы искать по исходной ссылке, укажите `{ deep: false }`. Ещё один вариант — хранить в Set идентификаторы.

## Поля, которых ещё нет {#dynamic-fields}

Если набор полей неизвестен, создайте пустой наблюдаемый объект. Реакция может подписаться на `filters.owner` ещё до первого присваивания.

```ts
import { autorun, keys, observable, remove, set } from '@xmob/core';

const filters = observable<Record<string, string>>({});
const stop = autorun(() => console.log(keys(filters), filters.owner));
filters.owner = 'Ada';
set(filters, { state: 'open', owner: 'Lin' });
remove(filters, 'owner');
stop();
```

`filters.owner` позволяет отслеживать значение поля, `'owner' in filters` — его наличие, `keys(filters)` — список ключей. Чтобы реакция заметила добавление других полей, читайте `keys(filters)`.

[`keys`, `values` и `entries`](api/collection-helpers.md) возвращают массивы. Для чтения значения используйте `get`, для проверки ключа — `has`. Функция `set` обновляет одно или несколько полей либо добавляет элемент в Set. Функция `remove` удаляет поле объекта, запись Map или элемент Set. В массиве она удаляет элемент по индексу и сдвигает следующие элементы.

## Снимок данных с помощью toJS {#convert-to-plain-data}

Чтобы сохранить текущее состояние коллекции, вызовите [`toJS`](api/to-js.md). Даже если добавить `'index.ts'` в `selection.paths`, в снимке останется только `'README.md'`.

```ts
import { observable, toJS } from '@xmob/core';

const selection = observable({ paths: new Set(['README.md']) });
const copy = toJS(selection);
selection.paths.add('index.ts');

console.log(copy.paths.size); // 1
console.log(JSON.stringify({ paths: [...copy.paths] }));
```

`toJS` извлекает значения из `box` и `computed`, копирует наблюдаемые массивы, Map и Set. У объектов функция копирует собственные перечисляемые поля со строковыми ключами. Циклические ссылки сохраняются. Ключи Map и ненаблюдаемые объекты остаются общими для оригинала и копии.

Перед отправкой данных в формате JSON выберите нужные поля, уберите циклические ссылки и преобразуйте Map и Set, например в массивы. Методы прототипа и неперечисляемые геттеры в копию не попадут. Если нужен результат такого геттера, добавьте его явно.
