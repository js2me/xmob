# makeAutoObservable

`makeAutoObservable(target, overrides?, options?)` вмикає відстеження для наявного об’єкта й повертає той самий об’єкт. Викликайте функцію після ініціалізації полів.

У цьому кошику xmob відстежує `items`, обчислює на цій основі `count` і прив’язує `add` до кошика. Завдяки `client: false` об’єкт `AbortController` залишається без змін.

```ts
import { makeAutoObservable } from '@xmob/core';

class Cart {
  items: string[] = [];
  client = new AbortController();

  constructor() {
    makeAutoObservable(this, { client: false }, { autoBind: true });
  }

  get count() {
    return this.items.length;
  }

  add(name: string) {
    this.items.push(name);
  }
}

const cart = new Cart();
const add = cart.add;
add('Tea');
console.log(cart.count); // 1
```

## Як xmob обробляє члени об’єкта {#inference}

xmob спочатку перевіряє власні властивості об’єкта, а потім проходить ланцюжком прототипів.

| Член об’єкта              | Що робить xmob                                                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Поле даних                | Робить поле [спостережуваним](observable.md). За замовчуванням це стосується й вкладених даних.                                        |
| Гетер                     | Створює [обчислюване значення](computed.md). Якщо є відповідний сетер, виконує його як дію.                                            |
| Метод або поле з функцією | Продовжує відстежувати читання, якщо виклик надійшов із функції, яку вже відстежує xmob. В інших випадках виконує як [дію](action.md). |
| Синхронний генератор      | Загортає у [flow](flow.md), який повертає проміс із можливістю скасування.                                                             |

Якщо гетер обчислюваного значення викликає метод, який xmob розпізнав автоматично, він також залежить від прочитаних у методі полів. Щоб виключити ці читання, явно позначте метод анотацією `action`.

## Як змінити типову поведінку {#overrides-and-options}

- У `overrides` передайте лише винятки у вигляді [`AnnotationsMap<T>`](make-observable.md#annotations). Вкажіть `false`, щоб пропустити член об’єкта, або `observable.ref`, щоб відстежувати заміну значення й зберігати початкове посилання.
- У `options` ([`CreateObservableOptions`](observable.md#options)) задайте `autoBind: true`, щоб зберегти `this` у функціях зворотного виклику. З `deep: false` поля, які xmob розпізнав автоматично, зберігають присвоєні значення без перетворення.

Викличте `makeAutoObservable`, поки об’єкт ще можна розширювати, до `Object.seal` або `Object.freeze`. Щоб вибрати кожну анотацію самостійно, скористайтеся [`makeObservable`](make-observable.md). Якщо плануєте додавати й видаляти ключі, одразу використовуйте [`observable.object`](observable.md#observable-object).
