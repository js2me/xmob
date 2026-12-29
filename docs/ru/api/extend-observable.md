# extendObservable

`extendObservable(target, props, annotations?, options?)` добавляет поля и методы к существующему объекту. Возвращает тот же объект с типом `T & P`, где `P` описывает `props`.

```ts
import { extendObservable, isObservableProp } from '@xmob/core';

const user = { id: 42 };
const profile = extendObservable(user, { name: 'Ada' });

console.log(profile === user); // true
console.log(isObservableProp(profile, 'id')); // false
console.log(isObservableProp(profile, 'name')); // true
profile.name = 'Lin';
```

## Аргументы {#parameters}

- Объект `target` должен допускать добавление свойств. Обращайтесь к новым полям через результат вызова, чтобы TypeScript видел их типы.
- В `props` перечислите новые поля, геттеры и методы. По умолчанию xmob [сам подберёт аннотации](make-auto-observable.md#inference).
- Для явных аннотаций есть `annotations` типа [`AnnotationsMap<P>`](make-observable.md#annotations). Параметр `options` принимает [`CreateObservableOptions`](observable.md#options).

## Если поле уже есть {#updating-an-existing-key}

Существующие поля вроде `profile.name` обновляйте прямым присваиванием. Повторное добавление наблюдаемого поля через `extendObservable` вызовет ошибку [xmob 6](/ru/errors/6.md). Для подписки на ключ ещё до его появления подойдёт [`observable.object`](observable.md#observable-object) или [`observable.map`](observable-map.md).
