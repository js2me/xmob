# Наблюдаемые хранилища {#observable-stores}

Хранилище — это объект с данными приложения. Если сделать его [наблюдаемым](api/observable.md), xmob запомнит, какие поля читают компоненты и реакции. При изменении поля xmob уведомит его подписчиков. Для примеров достаточно TypeScript.

## Как отследить изменения в объекте {#start-with-a-plain-object}

Передайте объект в `observable`. Чтобы выводить в консоль изменения, прочитайте нужные поля внутри `autorun`.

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

Сначала `autorun` выводит `Ada 0 1`. После каждого изменения появляется новая строка — `Ada 1 1`, затем `Lin 1 1` и `Lin 1 2`. Вызов `stop()` останавливает реакцию.

Меняйте поля объекта, который вернул `observable`. Изменения исходного объекта xmob не отслеживает. По умолчанию xmob делает наблюдаемыми и вложенные обычные объекты, массивы, Map и Set.

Для отдельного значения используйте [`observable.box`](api/observable-box.md). После `const count = observable.box(0)` метод `count.get()` возвращает `0`. Чтобы изменить значение, вызовите `count.set(1)`.

В `box` объекты и коллекции тоже становятся наблюдаемыми. Чтобы отслеживать только замену объекта и сохранить исходную ссылку, укажите `{ deep: false }`.

```ts
import { observable } from '@xmob/core';

const response = { name: 'Ada' };
const user = observable.box(response, { deep: false });
console.log(user.get() === response); // true
user.set({ name: 'Lin' }); // xmob уведомляет подписчиков о замене объекта
```

## Хранилище с методами и геттерами {#give-a-class-behavior}

[`makeAutoObservable`](api/make-auto-observable.md) превращает геттеры в вычисляемые значения. Геттер `remaining` возвращает непроверенные файлы. Обновлять отдельный список вручную не нужно.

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

При `autoBind: true` вызовы `mark('index.ts')` и `review.mark('index.ts')` равнозначны. В обоих случаях `this` указывает на `review`. Стрелочная функция в поле класса тоже сохраняет `this`. Подробнее о [выборе аннотаций для методов, геттеров и генераторов](api/make-auto-observable.md#inference).

Вызывайте `makeAutoObservable` после инициализации полей, но до `Object.preventExtensions`, `Object.seal` или `Object.freeze`. Объект должен допускать добавление неперечисляемого свойства с символьным ключом.

Если в поле хранится экземпляр другого класса, настройте отслеживание его полей отдельно.

## Какие изменения отслеживать {#choose-what-to-observe}

В [`makeObservable`](api/make-observable.md) укажите аннотации для нужных полей и методов. Если подходят почти все настройки по умолчанию, передайте в `makeAutoObservable` только исключения.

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

Здесь xmob отслеживает изменения списка `items` и замену `client`. Геттер `empty` определяет, пуста ли очередь. Благодаря `action.bound` метод `enqueue` сохраняет `this`.

| Аннотация                          | Как xmob обрабатывает поле                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `observable` или `observable.deep` | Отслеживает замену значения и изменения тех вложенных полей, которые читает реакция.                          |
| `observable.ref`                   | Отслеживает замену значения и сохраняет исходную ссылку на объект.                                            |
| `observable.shallow`               | Отслеживает замену коллекции и изменения её состава. Обычные объекты внутри коллекции остаются без изменений. |
| `observable.struct`                | Сравнивает новое значение с текущим по содержимому. Если они равны, сохраняет прежнее значение.               |
| `false`                            | Пропускает поле или метод.                                                                                    |

Для `observable.struct` создавайте новый снимок при каждом обновлении. Если изменить сам объект, xmob не сможет сравнить его с предыдущей версией.

Если у объекта есть циклические ссылки или это клиент сторонней библиотеки, укажите `observable.ref`. Так xmob сохранит исходную ссылку без рекурсивного преобразования.

Если набор ключей меняется, используйте [наблюдаемый объект или Map](collections.md). Функция [`extendObservable`](api/extend-observable.md) добавляет поля к существующему объекту и возвращает его. Повторное добавление наблюдаемого поля вызовет [ошибку xmob 6](errors/6.md).

## Стандартные декораторы {#standard-decorators}

В TypeScript 5.5 и новее для стандартных декораторов отключите `experimentalDecorators`. Укажите декораторы прямо над полями и методами. Вызывать `makeObservable` в конструкторе уже не нужно.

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
