# runInAction

`runInAction<T>(fn: () => T): T` сразу выполняет `fn` как [действие](action.md) и возвращает её результат.

В примере заголовок приходит после `await`. Когда подписчик увидит статус `ready`, на странице уже будет новый заголовок. Сам вызов `runInAction` вернёт длину строки.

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

## Когда видны изменения {#timing}

Внутри `fn` новое значение доступно сразу после записи. Такие чтения [не создают подписок](untracked.md). Реакции сработают после завершения внешней группы изменений. Исключение не отменит уже сделанные записи.

На первом `await` асинхронная функция вернёт промис, и действие завершится. Сначала дождитесь результата, затем оберните запись в `runInAction`. В [примере с загрузкой](/ru/actions.md#update-after-an-await) показано, как обработать и ошибку запроса.

## Другие способы объединить изменения {#related-calls}

- [`action(fn)`](action.md) возвращает функцию для последующих вызовов. Каждый вызов группирует записи и отключает отслеживание чтений внутри `fn`.
- [`transaction(fn)`](transaction.md) сразу выполняет `fn` и сохраняет отслеживание чтений.
