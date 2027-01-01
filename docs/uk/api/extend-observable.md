# extendObservable

`extendObservable(target, props, annotations?, options?)` додає поля й методи до наявного об’єкта та повертає його з типом TypeScript `T & P`, де `P` описує `props`.

```ts
import { extendObservable, isObservableProp } from '@xmob/core';

const user = { id: 42 };
const profile = extendObservable(user, { name: 'Ada' });

console.log(profile === user); // true
console.log(isObservableProp(profile, 'id')); // false
console.log(isObservableProp(profile, 'name')); // true
profile.name = 'Lin';
```

`user` і `profile` посилаються на один об’єкт. xmob відстежує зміни нового поля `name`. Поле `id` залишається звичайним.

## Параметри {#parameters}

- Об’єкт `target` має дозволяти додавання властивостей. Щоб TypeScript бачив типи нових полів, звертайтеся до них через `profile`.
- Додайте нові поля, гетери й методи в `props`. За замовчуванням xmob [визначає їхні анотації автоматично](make-auto-observable.md#inference).
- Задайте анотації для нових членів об’єкта через `annotations` ([`AnnotationsMap<P>`](make-observable.md#annotations)). У параметрі `options` передайте об’єкт типу [`CreateObservableOptions`](observable.md#options).

## Якщо поле вже існує {#updating-an-existing-key}

Наявні поля оновлюйте присвоєнням, наприклад `profile.name = 'Lin'`. Повторне додавання спостережуваного поля через `extendObservable` спричинить помилку [xmob 6](/uk/errors/6.md). Щоб підписатися на ключ ще до його появи, скористайтеся [`observable.object`](observable.md#observable-object) або [`observable.map`](observable-map.md).
