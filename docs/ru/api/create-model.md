# createModel

`createModel(Model, initialProps, options?)` из `@xmob/core/model` создаёт модель без JSX для теста или собственного рендерера. Функция возвращает объект `ModelScope`.

Чтобы проверить, что увидит подписчик при изменении пропсов до монтирования, укажите `deferred: true`.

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

При первом запуске `autorun` выводит `Review`, поскольку модель получила новый заголовок до вызова `activate()`. После следующего обновления в консоли появится `Published`.

## Аргументы {#parameters}

Передайте класс модели, как в [`component`](component.md#parameters-and-result), и начальные пропсы. В третьем аргументе `ModelOptions` можно настроить зависимости и время запуска подписок.

- `injector` задаёт родительский инжектор.
- `providers` регистрирует локальные зависимости до инициализации полей и вызова конструктора модели. Так можно подменить сервис в тесте.
- `deferred: true` откладывает запуск подписок и вызов [`onMount`](component.md#lifetime) до `scope.injector.activate()`. По умолчанию они запускаются сразу. Конструктор всегда выполняется при создании модели.

## ModelScope

| Свойство или метод | Назначение                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| `model`            | Экземпляр модели. При обновлении пропсов он сохраняется.                                        |
| `injector`         | Собственный [инжектор](create-injector.md) модели.                                              |
| `update(props)`    | Обновляет все пропсы в одном действии и удаляет ключи, которых нет в новом объекте.             |
| `destroy()`        | Отправляет сигнал отмены, останавливает подписки и освобождает сервисы. Можно вызвать повторно. |

При работе через [`component`](component.md) xmob сам закрывает инжектор модели при размонтировании. В примере выше мы создали модель напрямую, поэтому в конце вызываем `scope.destroy()`. Это нужно и в [тесте отменённого рендеринга](/ru/testing.md#test-preparation-and-activation), где модель так и не активировали.
