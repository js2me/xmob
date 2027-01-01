# extendObservable

`extendObservable(target, props, annotations?, options?)` добавляет поля и методы к существующему объекту и возвращает его. Тип результата `T & P` объединяет типы `target` и `props`.

```ts
import { extendObservable, isObservableProp } from '@xmob/core';

const user = { id: 42 };
const profile = extendObservable(user, { name: 'Ada' });

console.log(profile === user); // true
console.log(isObservableProp(profile, 'id')); // false
console.log(isObservableProp(profile, 'name')); // true
profile.name = 'Lin';
```

`user` и `profile` указывают на один объект. xmob отслеживает изменения нового поля `name`. Поле `id` остаётся обычным.

## Аргументы {#parameters}

- Объект `target` должен допускать добавление свойств. Чтобы TypeScript видел типы новых полей, обращайтесь к ним через `profile`.
- В `props` перечислите новые поля, геттеры и методы. По умолчанию xmob [сам подбирает аннотации](make-auto-observable.md#inference).
- Чтобы выбрать аннотации вручную, передайте в `annotations` объект типа [`AnnotationsMap<P>`](make-observable.md#annotations).
- В `options` укажите общие настройки типа [`CreateObservableOptions`](observable.md#options).

## Если поле уже есть {#updating-an-existing-key}

Существующие поля обновляйте присваиванием, например `profile.name = 'Lin'`. Повторное добавление наблюдаемого поля через `extendObservable` вызовет [ошибку xmob 6](/ru/errors/6.md). Для подписки на ключ до его появления подойдёт [`observable.object`](observable.md#observable-object) или [`observable.map`](observable-map.md).
