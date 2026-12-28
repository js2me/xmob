# runInAction

`runInAction<T>(fn: () => T): T` одразу викликає `fn` один раз як [дію](action.md) і повертає результат `fn`.

Заголовок надходить після `await`. Коли сторінка переходить у стан `ready`, новий заголовок уже на місці. Виклик повертає його довжину.

```ts
import { autorun, observable, runInAction } from '@xmob/core';

const page = observable({ status: 'loading', title: '' });
const stop = autorun(() => console.log(page.status, page.title));

const title = await Promise.resolve('Changes');
const length = runInAction(() => {
  page.title = title;
  page.status = 'ready';
  return page.title.length;
}); // one update, "ready Changes"

stop();
console.log(length); // 7
```

## Коли зміни стають видимими {#timing}

Усередині `fn` нове значення можна прочитати одразу після запису. Ці читання [не відстежуються](untracked.md). Реакції чекають на завершення зовнішньої групи. Виняток не скасовує попередніх записів.

Досягнувши `await`, асинхронна функція повертає проміс і дія завершується. Спочатку дочекайтеся результату, потім обгорніть записи в `runInAction`. Дивіться [як обробляти завантаження й помилки](/uk/actions.md#update-after-an-await).

## Інші способи групування записів {#related-calls}

- [`action(fn)`](action.md) повертає функцію, яку можна викликати пізніше. Кожен виклик групує записи й пропускає відстеження читань у `fn`.
- [`transaction(fn)`](transaction.md) виконується одразу й зберігає відстеження читань для коду, який її викликав.
