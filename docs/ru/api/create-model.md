# createModel

`createModel(Model, initialProps, options?)` из `@xmob/core/model` позволяет запустить модель в тесте или подключить свой рендерер.

С `deferred: true` можно проверить, что увидит подписчик, если пропсы изменились ещё до монтирования.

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

Передайте тот же класс модели, что и в [`component`](component.md#parameters-and-result), а вторым аргументом — начальные пропсы. В `ModelOptions` можно подменить зависимости одного экземпляра. Параметр `injector` имеет приоритет над `static injector`. Если один токен указан в обоих списках, провайдер из `providers` имеет приоритет над `static providers`.

По умолчанию подписки и `onMount` запускаются при создании модели. С `deferred: true` конструктор по-прежнему выполнится сразу, а подписки и `onMount` дождутся вызова `scope.injector.activate()`. В конце вызовите `destroy()`, даже если модель так и не активировали.

## ModelScope

| Свойство или метод | Назначение                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| `model`            | Экземпляр модели. При обновлении пропсов он сохраняется.                                        |
| `injector`         | Собственный [инжектор](create-injector.md) модели.                                              |
| `update(props)`    | Обновляет все пропсы за одно действие. Ключи, которых нет в новых пропсах, удаляются.           |
| `destroy()`        | Отправляет сигнал отмены, останавливает подписки и освобождает сервисы. Можно вызвать повторно. |

В [тесте отменённого рендеринга](/ru/testing.md#test-preparation-and-activation) показано, какие вызовы проверить до и после активации.
