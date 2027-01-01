# Робота з колекціями {#collection-helpers}

Функції з `@xmob/core` дають змогу однаково читати й змінювати об’єкти, масиви, Map і Set. Якщо колекція спостережувана, xmob [відстежує читання](/uk/collections.md).

```ts
import { entries, get, has, keys, observable, remove, set, values } from '@xmob/core';

const scores = observable.map<string, number>();
set(scores, { ada: 4, lin: 2 });
set(scores, 'ada', 5);
console.log(get(scores, 'ada'), has(scores, 'lin')); // 5 true

remove(scores, 'lin');
console.log(keys(scores), values(scores), entries(scores)); // ['ada'] [5] [['ada', 5]]
```

## keys, values та entries {#keys-values-and-entries}

`keys(target)`, `values(target)` і `entries(target)` щоразу повертають новий масив. Посилання на об’єкти в ньому залишаються ті самі. Щоб рекурсивно скопіювати спостережувані дані, скористайтеся [`toJS`](to-js.md).

Вміст пар, які повертає `entries`, залежить від типу колекції.

| Колекція | Пари                                                                          |
| -------- | ----------------------------------------------------------------------------- |
| Об’єкт   | `[key, value]` для кожної власної перелічуваної властивості з рядковим ключем |
| Масив    | `[index, value]` із числовим індексом                                         |
| Map      | `[key, value]` з початковим ключем                                            |
| Set      | `[value, value]`                                                              |

## get і has {#get-and-has}

- `get(target, key)` читає поле об’єкта, елемент масиву або значення за ключем у Map. Якщо ключа в Map немає, функція повертає `undefined`.
- `has(target, key)` перевіряє наявність ключа, навіть якщо його значення дорівнює `undefined`. Для об’єктів і масивів функція використовує оператор `in`, а для Map і Set — метод `has`.

## set

- `set(target, key, value)` записує одне поле, елемент масиву чи запис Map.
- `set(target, record)` за одну [дію](action.md) копіює в `target` усі власні перелічувані поля `record` з рядковими ключами. Наприклад, `set(scores, { ada: 4, lin: 2 })` додає в Map два записи.
- `set(setObject, value)` додає `value` до множини.

В усіх трьох випадках тип повернення — `void`. Щоб додати спостережуване поле до екземпляра класу, скористайтеся [`extendObservable`](extend-observable.md).

## remove

`remove(target, key)` видаляє властивість, запис Map або елемент множини. Тип повернення — `void`. Для масиву другий аргумент задає індекс. Функція видаляє один елемент за цим індексом через `splice(index, 1)`. Щоб видалити перший елемент із певним значенням, скористайтеся [`array.remove(value)`](observable-array.md#additional-methods).
