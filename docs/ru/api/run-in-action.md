# runInAction

`runInAction<T>(fn: () => T): T` сразу выполняет `fn` как [действие](action.md) и возвращает её результат. Это удобно после `await`, когда нужно одновременно обновить данные и статус загрузки.

```ts
import { autorun, observable, runInAction } from '@xmob/core';

const page = observable({ status: 'loading', title: '' });
const stop = autorun(() => console.log(page.status, page.title));

const title = await Promise.resolve('Changes');
const length = runInAction(() => {
  page.title = title;
  page.status = 'ready';
  return page.title.length;
}); // ready Changes

stop();
console.log(length); // 7
```

## Когда видны изменения {#timing}

Внутри `fn` можно сразу прочитать новый заголовок. Поэтому `runInAction` возвращает длину строки `Changes`, то есть `7`. А `autorun` выводит заголовок только вместе с новым статусом `ready`.

Если вы вызываете `runInAction` из реакции, поля, которые вы читаете внутри `fn`, [не становятся зависимостями реакции](untracked.md). Если одно действие вызывает другое, реакции запускаются после завершения внешнего действия. При исключении xmob сохраняет уже внесённые изменения.

Если передать в `runInAction` асинхронную функцию, действие завершится на первом `await`. Поэтому сначала дождитесь результата, затем обновите состояние через `runInAction`. В [примере с загрузкой](/ru/actions.md#update-after-an-await) показано, как обновить статус и при ошибке запроса.

## Другие способы объединить изменения {#related-calls}

- [`action(fn)`](action.md) возвращает функцию, которую можно вызывать многократно. Каждый вызов выполняет `fn` как отдельное действие.
- [`transaction(fn)`](transaction.md) сразу выполняет `fn` и сохраняет отслеживание зависимостей.
