# Функции для работы с коллекциями {#collection-helpers}

Функции из `@xmob/core` позволяют одинаково обращаться к объектам, массивам, Map и Set. Если коллекция наблюдаемая, xmob [отслеживает чтение](/ru/collections.md). В примере первый вызов `set` сразу добавляет два результата, а второй обновляет результат Ады.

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

`keys(target)`, `values(target)` и `entries(target)` возвращают новые массивы. Объекты внутри остаются прежними. Для рекурсивного копирования наблюдаемых данных есть [`toJS`](to-js.md).

Вид пар в результате `entries` зависит от коллекции.

| Контейнер | Результат `entries`                                                     |
| --------- | ----------------------------------------------------------------------- |
| Объект    | `[key, value]` для каждого собственного перечисляемого строкового ключа |
| Массив    | `[index, value]` с числовым индексом                                    |
| Map       | `[key, value]` с исходным ключом                                        |
| Set       | `[value, value]`                                                        |

## get и has {#get-and-has}

- `get(target, key)` читает поле объекта, элемент массива или запись Map. Если в Map нет такого ключа, результатом будет `undefined`.
- `has(target, key)` проверяет наличие ключа, даже если по нему записано `undefined`. Для объектов и массивов функция использует `in`, для Map и Set — `.has(key)`.

## set

- `set(target, key, value)` записывает одно поле объекта, элемент массива или значение по ключу Map.
- `set(target, record)` за одно [действие](action.md) записывает все перечисляемые поля `record` со строковыми ключами.
- `set(setObject, value)` добавляет `value` в множество.

Все три варианта возвращают `void`. Для добавления наблюдаемого поля к экземпляру класса используйте [`extendObservable`](extend-observable.md).

## remove

`remove(target, key)` удаляет поле объекта, запись Map или элемент Set и возвращает `void`. Для массива второй аргумент — индекс. Функция вызовет `splice(index, 1)`. Чтобы удалить первое совпадение по значению, используйте [`array.remove(value)`](observable-array.md#additional-methods).
