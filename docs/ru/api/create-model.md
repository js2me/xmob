# createModel

`createModel(Model, initialProps, options?)` из `@xmob/core/model` позволяет запустить модель в тесте или подключить свой рендерер.

В примере `deferred: true` откладывает первый запуск `autorun`. К этому моменту заголовок уже сменился с `Draft` на `Review`. В консоли появятся только `Review` и `Published`.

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

## Аргументы {#parameters}

Передайте тот же класс модели, что и в [`component`](component.md#parameters-and-result), а вторым аргументом — начальные пропсы. В третьем аргументе можно указать локальные `providers` и родительский `injector`.

По умолчанию подписки и `onMount` запускаются при создании модели. С `deferred: true` конструктор по-прежнему выполнится сразу, а подписки и `onMount` дождутся вызова `scope.injector.activate()`. В конце вызовите `destroy()`, даже если модель так и не активировали.

## ModelScope

| Свойство или метод | Назначение                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| `model`            | Экземпляр модели. При обновлении пропсов он сохраняется.                                        |
| `injector`         | Собственный [инжектор](create-injector.md) модели.                                              |
| `update(props)`    | Обновляет все пропсы за одно действие. Ключи, которых нет в новых пропсах, удаляются.           |
| `destroy()`        | Отправляет сигнал отмены, останавливает подписки и освобождает сервисы. Можно вызвать повторно. |

В [тесте отменённого рендеринга](/ru/testing.md#test-preparation-and-activation) показано, какие вызовы проверить до и после активации.
