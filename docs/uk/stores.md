# Спостережувані сховища {#observable-stores}

У сховищі містяться дані, з якими працює застосунок. Зробіть його [спостережуваним](api/observable.md), і xmob зможе визначити, які компоненти та реакції залежать від кожного поля. Усі приклади на цій сторінці можна запустити на звичайному TypeScript.

## Як відстежувати зміни об’єкта {#start-with-a-plain-object}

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

Спочатку `autorun` виведе `Ada 0 1`. Кожен із наступних трьох рядків змінює щось із прочитаного, тому ви побачите `Ada 1 1`, `Lin 1 1` і нарешті `Lin 1 2`. Після `stop()` виведення припиниться.

Працюйте з об’єктом, який повертає `observable`. xmob не відстежує записів через посилання на початковий об’єкт. За замовчуванням xmob також робить спостережуваними вкладені звичайні об’єкти, масиви, Map і Set.

У `review.done` можна записувати напряму. Для окремого числа створіть [контейнер box](api/observable-box.md) через `const count = observable.box(0)`. Читайте значення за допомогою `count.get()` і змінюйте через `count.set(1)`.

Зазвичай box робить спостережуваними й об’єкти та колекції всередині. Якщо важливо лише те, що надійшла нова відповідь, задайте `{ deep: false }`. Тоді xmob залишить об’єкт відповіді без змін і відстежуватиме лише його заміну.

```ts
import { observable } from '@xmob/core';

const response = { name: 'Ada' };
const user = observable.box(response, { deep: false });
console.log(user.get() === response); // true
user.set({ name: 'Lin' }); // replacing the reference notifies observers
```

## Сховище з методами й гетерами {#give-a-class-behavior}

Припустімо, ви хочете позначати перевірені файли й бачити, які ще залишилися. Зберіть дані, метод `mark` і гетер `remaining` в одному класі. Виклик [`makeAutoObservable(this)`](api/make-auto-observable.md) налаштує відстеження для цього екземпляра.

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

`files` і `reviewed` стають спостережуваними, `remaining` — обчислюваним значенням, а `mark` — автоматичною дією. З `autoBind` метод можна викликати як `mark('index.ts')`, не втрачаючи `this`. Поле зі стрілковою функцією також зберігає `this`. Синхронні методи-генератори стають flow.

Ініціалізуйте поля перед викликом `makeAutoObservable`. Викличте його до `Object.preventExtensions`, `Object.seal` або `Object.freeze`, бо xmob додає неперелічувану властивість із ключем-символом. Вкладений екземпляр іншого класу залишається без змін і може сам налаштувати відстеження.

## Які зміни відстежувати {#choose-what-to-observe}

У цій черзі треба відстежувати додавання й видалення елементів масиву та заміну контролера запиту. За допомогою [`makeObservable`](api/make-observable.md) можна перелічити поля й указати для кожного, які зміни відстежувати. Якщо типові налаштування здебільшого підходять, передайте в `makeAutoObservable` лише винятки.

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

| Анотація                           | Що відстежує xmob                                                            |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| `observable` або `observable.deep` | Заміну поля та зміни прочитаних вкладених значень                            |
| `observable.ref`                   | Заміну поля. Посилання на об’єкт зберігається.                               |
| `observable.shallow`               | Заміну колекції або зміни її вмісту. Звичайні елементи залишаються без змін. |
| `observable.struct`                | Присвоєння знімка з іншим вмістом. Не змінюйте попередній знімок.            |
| `false`                            | Для цього члена класу нічого не відстежується                                |

Для глибокого перетворення потрібні дані без циклів. Для клієнта зі сторонньої бібліотеки або даних із циклічними посиланнями використовуйте `observable.ref`.

Якщо ключі вводить користувач, спробуйте [спостережуваний об’єкт або Map](collections.md). Щоб додати відоме поле до наявного екземпляра, викличте [`extendObservable(target, { enabled: true })`](api/extend-observable.md). Функція поверне `target`. Якщо ключ уже спостережуваний, виникне помилка [xmob 6](errors/6.md).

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
