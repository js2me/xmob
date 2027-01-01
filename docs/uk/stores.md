# Спостережувані сховища {#observable-stores}

У сховищі містяться дані, з якими працює застосунок. Зробіть його [спостережуваним](api/observable.md), і xmob зможе визначити, які компоненти та реакції залежать від кожного поля. Усі приклади на цій сторінці можна запустити на звичайному TypeScript.

## Як відстежувати зміни об’єкта {#start-with-a-plain-object}

Передайте об’єкт у `observable`. Щоб виводити зміни в консоль, прочитайте потрібні поля всередині `autorun`.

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

Спочатку `autorun` виводить `Ada 0 1`. Після кожної зміни з’являється новий рядок — `Ada 1 1`, потім `Lin 1 1` і `Lin 1 2`. Виклик `stop()` зупиняє реакцію.

Працюйте з об’єктом, який повертає `observable`. xmob не відстежує записів через посилання на початковий об’єкт. За замовчуванням xmob також робить спостережуваними вкладені звичайні об’єкти, масиви, Map і Set.

Для окремого значення використовуйте [`observable.box`](api/observable-box.md). Після `const count = observable.box(0)` метод `count.get()` повертає `0`. Щоб змінити значення, викличте `count.set(1)`.

У `box` об’єкти й колекції теж стають спостережуваними. Щоб відстежувати лише заміну об’єкта й зберегти початкове посилання, укажіть `{ deep: false }`.

```ts
import { observable } from '@xmob/core';

const response = { name: 'Ada' };
const user = observable.box(response, { deep: false });
console.log(user.get() === response); // true
user.set({ name: 'Lin' }); // replacing the reference notifies observers
```

## Сховище з методами й гетерами {#give-a-class-behavior}

[`makeAutoObservable`](api/make-auto-observable.md) перетворює гетери на обчислювані значення. Гетер `remaining` повертає неперевірені файли. Оновлювати окремий список вручну не потрібно.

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

З `autoBind: true` виклики `mark('index.ts')` і `review.mark('index.ts')` рівнозначні. В обох випадках `this` вказує на `review`. Стрілкова функція в полі класу також зберігає `this`. Докладніше про [вибір анотацій для методів, гетерів і генераторів](api/make-auto-observable.md#inference).

Ініціалізуйте поля перед викликом `makeAutoObservable`. Викличте його до `Object.preventExtensions`, `Object.seal` або `Object.freeze`, бо xmob додає неперелічувану властивість із ключем-символом. Вкладений екземпляр іншого класу залишається без змін і може сам налаштувати відстеження.

## Які зміни відстежувати {#choose-what-to-observe}

У [`makeObservable`](api/make-observable.md) вкажіть, які поля відстежувати й на яку глибину. Якщо підходять майже всі типові налаштування, передайте в `makeAutoObservable` лише винятки.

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

Тут xmob відстежує зміни списку `items` і заміну `client`. Гетер `empty` визначає, чи порожня черга. Завдяки `action.bound` метод `enqueue` зберігає `this`.

| Анотація                           | Що відстежує xmob                                                            |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| `observable` або `observable.deep` | Заміну поля та зміни прочитаних вкладених значень                            |
| `observable.ref`                   | Заміну поля. Посилання на об’єкт зберігається.                               |
| `observable.shallow`               | Заміну колекції або зміни її вмісту. Звичайні елементи залишаються без змін. |
| `observable.struct`                | Присвоєння знімка з іншим вмістом. Не змінюйте попередній знімок.            |
| `false`                            | Для цього члена класу нічого не відстежується                                |

Для глибокого перетворення потрібні дані без циклів. Для клієнта зі сторонньої бібліотеки або даних із циклічними посиланнями використовуйте `observable.ref`.

Для динамічних ключів підійде [спостережуваний об’єкт або Map](collections.md). [`extendObservable`](api/extend-observable.md) додає поля до наявного об’єкта та повертає його. Повторне додавання спостережуваного поля спричинить [помилку xmob 6](errors/6.md).

## Стандартні декоратори {#standard-decorators}

У TypeScript 5.5 і новіших версіях вимкніть `experimentalDecorators` для стандартних декораторів. Тоді поля й методи можна позначати в місці оголошення, а виклик у конструкторі пропустити.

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

У мапі анотацій також можна використовувати `observableRef`, `observableShallow`, `observableDeep`, `observableStruct`, `computedStruct`, `actionBound` і `flowBound`. [Плагін Vite](vite.md) обробляє стандартні декоратори до того, як файл потрапить до React чи Solid.
