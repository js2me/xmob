# Наблюдаемые хранилища {#observable-stores}

Хранилище — это объект с данными приложения. Если сделать его [наблюдаемым](api/observable.md), xmob запомнит, какие поля нужны каждому компоненту или реакции. Для примеров на этой странице достаточно TypeScript.

## Как отследить изменения в объекте {#start-with-a-plain-object}

```ts
import { autorun, observable } from '@xmob/core';

const review = observable({
  owner: { name: 'Ada' },
  files: ['index.ts'],
  done: 0,
});

const stop = autorun(() => {
  console.log(review.owner.name, review.done, review.files.length);
});

review.done++;
review.owner.name = 'Lin';
review.files.push('test.ts');
stop();
```

При запуске `autorun` выведет `Ada 0 1`. В каждой из следующих трёх строк меняется одно из прочитанных значений. Поэтому в консоли по очереди появятся `Ada 1 1`, `Lin 1 1` и `Lin 1 2`. Вызов `stop()` остановит реакцию.

Читайте и меняйте поля у объекта, который вернул `observable`. Если записать значение в исходный объект, xmob этого не заметит. По умолчанию библиотека оборачивает и вложенные объекты, массивы, Map и Set.

Полю `review.done` можно присвоить значение напрямую. Для отдельного числа есть [`observable.box`](api/observable-box.md). Создайте его с помощью `const count = observable.box(0)`, прочитайте значение через `count.get()` и измените через `count.set(1)`.

Внутри `box` объекты и коллекции тоже становятся наблюдаемыми. Если важно лишь то, что пришёл новый ответ, укажите `{ deep: false }`. Тогда `get()` вернёт исходный объект, а xmob отследит его замену.

```ts
import { observable } from '@xmob/core';

const response = { name: 'Ada' };
const user = observable.box(response, { deep: false });
console.log(user.get() === response); // true
user.set({ name: 'Lin' }); // replacing the reference notifies observers
```

## Хранилище с методами и геттерами {#give-a-class-behavior}

Добавим в список метод `mark` для отметки файлов и геттер `remaining` для тех, что осталось проверить. В классе удобно держать данные вместе с методами, которые их меняют. [`makeAutoObservable(this)`](api/make-auto-observable.md) настроит отслеживание на самом экземпляре.

```ts
import { makeAutoObservable } from '@xmob/core';

class Review {
  files = ['index.ts', 'test.ts'];
  reviewed = new Set<string>();

  constructor() {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  get remaining() {
    return this.files.filter((file) => !this.reviewed.has(file));
  }

  mark(file: string) {
    this.reviewed.add(file);
  }
}

const review = new Review();
const mark = review.mark;
mark('index.ts');
console.log(review.remaining); // ['test.ts']
```

Поля `files` и `reviewed` стали наблюдаемыми, а `remaining` — вычисляемым. Для `mark` xmob автоматически выбрал режим действия. Благодаря `autoBind` метод можно вызвать отдельно, как `mark('index.ts')`, и он сохранит `this`. Стрелочная функция в поле тоже сохраняет `this`. Синхронные методы-генераторы xmob оборачивает в `flow`.

Сначала инициализируйте поля, чтобы `makeAutoObservable` их нашёл. Вызовите его до `Object.preventExtensions`, `Object.seal` или `Object.freeze`, пока xmob может добавить неперечислимое свойство с символьным ключом. Если в поле хранится экземпляр другого класса, отслеживание внутри него нужно настроить отдельно.

## Какие изменения отслеживать {#choose-what-to-observe}

В очереди нас интересуют изменения состава массива и замена контроллера запроса. В [`makeObservable`](api/make-observable.md) можно перечислить нужные поля и для каждого задать правило. Если почти все настройки по умолчанию подходят, достаточно передать исключения в `makeAutoObservable`.

```ts
import { action, computed, makeObservable, observable } from '@xmob/core';

class Queue {
  items: string[] = [];
  client: AbortController | null = null;

  constructor() {
    makeObservable(this, {
      items: observable.shallow,
      client: observable.ref,
      empty: computed,
      enqueue: action.bound,
    });
  }

  get empty() {
    return this.items.length === 0;
  }

  enqueue(file: string) {
    this.items.push(file);
  }
}
```

| Аннотация                          | Что отслеживает xmob                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| `observable` или `observable.deep` | Замену поля и изменения тех вложенных значений, которые прочитал код                              |
| `observable.ref`                   | Замену значения поля. Сам объект остаётся прежним.                                                |
| `observable.shallow`               | Замену коллекции и изменение её состава. Поля обычных объектов внутри коллекции не отслеживаются. |
| `observable.struct`                | Присваивание нового снимка, если его содержимое отличается. Уже присвоенный снимок менять нельзя. |
| `false`                            | xmob пропустит это поле или метод                                                                 |

Для глубокого преобразования нужны данные без циклических ссылок. Если такие ссылки есть или вы храните клиент сторонней библиотеки, укажите `observable.ref`.

Если ключи вводит пользователь, подойдёт [наблюдаемый объект или Map](collections.md). Чтобы добавить известное поле существующему экземпляру, вызовите [`extendObservable(target, { enabled: true })`](api/extend-observable.md). Функция вернёт тот же `target`. Попытка повторно объявить наблюдаемое поле вызовет [ошибку xmob 6](errors/6.md).

## Стандартные декораторы {#standard-decorators}

В TypeScript 5.5 и новее можно отключить `experimentalDecorators` и использовать стандартные декораторы. Укажите декоратор прямо над полем или методом. Вызывать `makeObservable` в конструкторе уже не нужно.

```ts
import { actionBound, computed, observable } from '@xmob/core';

class Counter {
  @observable accessor count = 0;

  @computed get doubled() {
    return this.count * 2;
  }

  @actionBound increment() {
    this.count++;
  }
}
```

Декораторы `observableRef`, `observableShallow`, `observableDeep`, `observableStruct`, `computedStruct`, `actionBound` и `flowBound` можно передавать и в объекте аннотаций. [Плагин Vite](vite.md) обрабатывает стандартные декораторы до того, как файл попадёт в плагин React или Solid.
