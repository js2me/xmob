# extendObservable

`extendObservable(target, props, annotations?, options?)` додає поля й методи до наявного об’єкта та повертає його з типом TypeScript `T & P`, де `P` описує `props`.

Тут `profile` і `user` посилаються на той самий об’єкт. Спостережуваним стає лише нове поле `name`.

```ts
import { extendObservable, isObservableProp } from '@xmob/core';

const user = { id: 42 };
const profile = extendObservable(user, { name: 'Ada' });

console.log(profile === user); // true
console.log(isObservableProp(profile, 'id')); // false
console.log(isObservableProp(profile, 'name')); // true
profile.name = 'Lin';
```

## Параметри {#parameters}

- Об’єкт `target` має дозволяти додавання властивостей. Працюйте з результатом виклику, щоб TypeScript бачив нові поля.
- Додайте нові поля, гетери й методи в `props`. За замовчуванням xmob [визначає їхні анотації автоматично](make-auto-observable.md#inference).
- Задайте анотації для нових членів об’єкта через `annotations` ([`AnnotationsMap<P>`](make-observable.md#annotations)). У параметрі `options` передайте об’єкт типу [`CreateObservableOptions`](observable.md#options).

## Якщо поле вже існує {#updating-an-existing-key}

Щоб змінити ім’я користувача, запишіть його прямо в `profile.name`. Повторний виклик `extendObservable` для вже спостережуваного ключа спричинить помилку [xmob 6](/uk/errors/6.md). Щоб підписатися ще до появи ключа, скористайтеся [`observable.object`](observable.md#observable-object) або [`observable.map`](observable-map.md).
