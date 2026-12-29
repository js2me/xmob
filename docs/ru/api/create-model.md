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

Передайте класс модели, как в [`component`](component.md#parameters-and-result), и начальные пропсы. Через `ModelOptions` можно переопределить настройки [`@inject.model`](inject.md#model) для одного экземпляра. `injector` заменит родительский инжектор. В `providers` достаточно указать только те зависимости, которые нужно добавить или заменить.

По умолчанию подписки и `onMount` запускаются при создании модели. С `deferred: true` конструктор по-прежнему выполнится сразу, а подписки и `onMount` дождутся вызова `scope.injector.activate()`. В конце вызовите `destroy()`, даже если модель так и не активировали.

## ModelScope

| Свойство или метод | Назначение                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| `model`            | Экземпляр модели. При обновлении пропсов он сохраняется.                                        |
| `injector`         | Собственный [инжектор](create-injector.md) модели.                                              |
| `update(props)`    | Обновляет все пропсы за одно действие. Ключи, которых нет в новых пропсах, удаляются.           |
| `destroy()`        | Отправляет сигнал отмены, останавливает подписки и освобождает сервисы. Можно вызвать повторно. |

В [тесте отменённого рендеринга](/ru/testing.md#test-preparation-and-activation) показано, какие вызовы проверить до и после активации.
