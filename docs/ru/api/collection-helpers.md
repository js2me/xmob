# Функции для работы с коллекциями {#collection-helpers}

Функции из `@xmob/core` подходят для объектов, массивов, Map и Set. Внутри реакции чтение наблюдаемой коллекции [создаёт подписку](/ru/collections.md).

```ts
import { entries, get, has, keys, observable, remove, set, values } from '@xmob/core';

const scores = observable.map<string, number>();
set(scores, { ada: 4, lin: 2 });
set(scores, 'ada', 5);
console.log(get(scores, 'ada'), has(scores, 'lin')); // 5 true

remove(scores, 'lin');
console.log(keys(scores), values(scores), entries(scores)); // ['ada'] [5] [['ada', 5]]
```

## keys, values и entries {#keys-values-and-entries}

`keys(target)` возвращает массив ключей, `values(target)` — значений, `entries(target)` — пар. Все три функции сохраняют ссылки на вложенные объекты. Для копирования вложенных наблюдаемых данных используйте [`toJS`](to-js.md).

Содержимое каждой пары в `entries` зависит от типа коллекции.

| Контейнер | Результат `entries`                                                     |
| --------- | ----------------------------------------------------------------------- |
| Объект    | `[key, value]` для каждого собственного перечисляемого строкового ключа |
| Массив    | `[index, value]` с числовым индексом                                    |
| Map       | `[key, value]` с исходным ключом                                        |
| Set       | `[value, value]`                                                        |

## get и has {#get-and-has}

- `get(target, key)` возвращает значение поля объекта, элемент массива или значение по ключу в Map. Если ключа в Map нет, результат — `undefined`.
- `has(target, key)` проверяет, есть ли ключ, даже если его значение равно `undefined`. Для объектов и массивов функция использует оператор `in`, для Map и Set — метод `has`.

## set

- `set(target, key, value)` присваивает значение полю объекта, элементу массива или записи Map.
- `set(target, record)` за одно [действие](action.md) копирует в `target` все собственные перечисляемые поля `record` со строковыми ключами. Например, `set(scores, { ada: 4, lin: 2 })` добавляет в Map две записи.
- `set(setObject, value)` добавляет `value` в множество.

Все три варианта возвращают `void`. Для добавления наблюдаемого поля к экземпляру класса используйте [`extendObservable`](extend-observable.md).

## remove

`remove(target, key)` удаляет поле объекта, запись Map или элемент Set и возвращает `void`. Для массива передайте индекс. Функция вызовет `splice(index, 1)`. Чтобы удалить первое совпадение по значению, используйте [`array.remove(value)`](observable-array.md#additional-methods).
