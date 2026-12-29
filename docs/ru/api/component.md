# component

`component(Model, view)` создаёт компонент React или Solid. Объявите его один раз на уровне модуля. При каждом монтировании компонент получит собственную модель и [инжектор](create-injector.md).

```tsx
import { component, observable } from '@xmob/core';

class Counter {
  count = observable.box(0);

  constructor(readonly props: { label: string }) {}
}

export const Button = component(Counter, ({ props, count }) => (
  <button onClick={() => count.set(count.get() + 1)}>
    {props.label} {count.get()}
  </button>
));
```

Подключите [`xmob()` в Vite](/ru/vite.md). При изменении пропсов экземпляр модели сохраняется. При повторном монтировании создаётся новый.

## Как данные попадают в модель и компонент {#parameters-and-result}

- `Model: ModelType<P, M>` — класс. Конструктор получает объект пропсов, в котором xmob обновляет поля на месте. Читайте проп в JSX или в [вычисляемом геттере](computed.md), чтобы отслеживать его замену на верхнем уровне.
- `view(model)` получает экземпляр `M`. Компонент принимает те же пропсы `P`, что и конструктор, и выводит результат `view`.
- Третий аргумент `ComponentOptions<P>` принимает только `fallback`. Зависимости модели задайте в [`@inject.model`](/ru/models.md#component-options).

## Заглушка до монтирования в браузере {#fallback}

Без `fallback` конструктор модели выполняется и на сервере. Если он обращается к `window`, передайте `{ fallback: Loader }`. React и Solid покажут `Loader` на сервере и при гидратации, а модель создадут после монтирования в браузере.

<<< ../../../examples/models/viewport.tsx

При `<Viewport id={42} />` компонент `Loader` получает `id={42}`. Тип пропсов определяется по конструктору `ViewportModel`. Когда появляется основное содержимое, фреймворк размонтирует заглушку.

В обоих фреймворках можно передать `fallback: () => <Loader id={0} />`, строку или `null` для пустой заглушки. React также принимает готовый JSX, например `fallback: <Loader id={0} />`.

## Монтирование и размонтирование {#lifetime}

Дочерний компонент может [получить родительскую модель по классу](/ru/models.md#inject-a-parent-model). После монтирования xmob вызывает необязательный метод `onMount(signal)` из `OnMount`. Верните из него функцию очистки или промис с такой функцией. При размонтировании xmob отправит сигнал отмены и уничтожит инжектор модели. Подробнее о запуске кода при [серверном рендеринге](/ru/ssr.md#choose-when-code-runs).

## Другие способы запустить модель или компонент {#related-apis}

Без преобразования Vite вызов `component` приведёт к ошибке [xmob 1](/ru/errors/1.md). Для запуска модели без JSX есть [`createModel`](create-model.md). Подключить отслеживание в готовом компоненте React поможет [`observer`](observer.md).
