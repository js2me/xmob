# Reaction

Создайте `new Reaction(name, invalidate, onError?)`, чтобы самостоятельно планировать перерисовку. Метод `track` подписывает реакцию на данные, которые вы читаете при отрисовке. При их изменении xmob вызывает `invalidate`. Для автоматического запуска функции используйте [`reaction`](reaction.md) или [`autorun`](autorun.md).

```ts
import { observable, Reaction } from '@xmob/core';

const label = observable.box('Draft');
const view = new Reaction('Title', () => queueMicrotask(render));

function render() {
  view.track(() => console.log(label.get()));
}

render(); // Draft
label.set('Saved');
await Promise.resolve(); // Saved
view.dispose();
```

Сначала `render()` выводит `Draft`. После `label.set('Saved')` функция `invalidate` ставит `render` в очередь микрозадач. К моменту завершения `await Promise.resolve()` в консоли уже видно `Saved`.

## Конструктор {#constructor}

- `name: string` — имя реакции для отладки.
- `invalidate: () => void` вызывается при изменении зависимости. Запланируйте здесь следующий вызов `track`, чтобы обновить данные на экране и список зависимостей.
- `onError(error, reaction)` получает синхронные ошибки из `track`. Без обработчика xmob передаёт ошибку вызывающему коду.

## Методы {#methods}

| Метод                   | Поведение                                                                                                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `track<T>(fn: () => T)` | Вызывает `fn`, обновляет список зависимостей по прочитанным полям и возвращает результат `fn`. После `dispose()` или при обработке ошибки через `onError` возвращает `undefined`. |
| `detach()`              | Снимает текущие подписки. Следующий вызов `track` позволяет подписаться заново.                                                                                                   |
| `dispose()`             | Окончательно останавливает реакцию. Последующие вызовы `track` больше не запускают `fn`.                                                                                          |

Для остановки реакции также можно вызвать `view[Symbol.dispose]()`. Для подключения внешнего источника данных используйте [`createAtom`](create-atom.md).
