# createModel

Функція `createModel(Model, initialProps, options?)` з `@xmob/core/model` дає змогу запустити модель у тесті або під’єднати власний засіб рендерингу.

З `deferred: true` можна перевірити, що побачить підписник, якщо пропси змінилися ще до монтування.

```ts
import { autorun } from '@xmob/core';
import { createModel } from '@xmob/core/model';

class DocumentTitle {
  constructor(readonly props: { title: string }) {
    autorun(() => console.log(props.title));
  }
}

const scope = createModel(DocumentTitle, { title: 'Draft' }, { deferred: true });
scope.update({ title: 'Review' });
scope.injector.activate(); // Review
scope.update({ title: 'Published' }); // Published
scope.destroy();
```

## Параметри {#parameters}

Передайте той самий клас моделі, що й у [`component`](component.md#parameters-and-result), а потім початкові пропси. У `ModelOptions` можна замінити залежності одного екземпляра. Параметр `injector` має пріоритет над `static injector`. Якщо той самий токен указано в обох списках, провайдер із `providers` має пріоритет над `static providers`.

За замовчуванням підписки й `onMount` запускаються під час створення моделі. Навіть із `deferred: true` конструктор виконується відразу. Викличте `scope.injector.activate()`, щоб запустити підписки й `onMount`. Після завершення роботи завжди викликайте `destroy()`, навіть якщо модель так і не активували.

## ModelScope

| Член об’єкта    | Поведінка                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------- |
| `model`         | Той самий екземпляр після кожного оновлення пропсів.                                                |
| `injector`      | Власний [інжектор](create-injector.md) моделі.                                                      |
| `update(props)` | Оновлює всі пропси однією дією. Пропущені ключі видаляються.                                        |
| `destroy()`     | Надсилає сигнал скасування, зупиняє підписки й звільняє провайдери. Метод можна викликати повторно. |

Перегляньте [тест відкинутого рендерингу](/uk/testing.md#test-preparation-and-activation), щоб перевірити, які функції викликаються до й після активації.
