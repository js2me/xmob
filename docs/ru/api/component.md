# component

`component(Model, view, options?)` возвращает компонент React или Solid. При каждом монтировании xmob создаёт для компонента отдельную модель и [инжектор](create-injector.md). При размонтировании xmob [автоматически останавливает подписки и освобождает локальные сервисы](/ru/di.md#release-services).

Подключите [`xmob()` в Vite](/ru/vite.md) и объявите компонент один раз на уровне модуля.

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

У каждой кнопки `Button` свой счётчик. При изменении `label` надпись обновится, а значение `count` сохранится. При повторном монтировании счётчик сбросится до нуля.

## Как данные попадают в модель и компонент {#parameters-and-result}

- `Model` — класс типа `ModelType<P, M>`. Его конструктор получает объект пропсов типа `P`. Когда родитель передаёт новые пропсы, xmob обновляет поля этого же объекта.
- `view(model)` получает экземпляр модели типа `M` и возвращает содержимое компонента. Компонент принимает те же пропсы `P`, что и конструктор.
- В третьем аргументе `ComponentOptions<P>` можно [указать родительский инжектор и локальные провайдеры](/ru/models.md#component-options) через `injector` и `providers`. В `fallback` передайте заглушку, которую нужно показать до монтирования.

Читайте пропсы в JSX или в [вычисляемом геттере](computed.md). xmob отслеживает замену каждого пропса. Чтобы отслеживать изменения внутри переданного объекта, сделайте его наблюдаемым.

Дочерний компонент может [получить родительскую модель по классу](/ru/models.md#inject-a-parent-model).

## Заглушка до монтирования в браузере {#fallback}

По умолчанию xmob создаёт модель и на сервере. Если для этого нужен `window`, передайте `{ fallback: Loader }`. React и Solid покажут `Loader` на сервере и при гидратации, а модель создадут после монтирования в браузере.

<<< ../../../examples/models/viewport.tsx

В `<Viewport id={42} />` заглушка `Loader` получает тот же `id` и выводит `#42…`. После монтирования `Viewport` заменяет заглушку на номер и ширину окна в пикселях. Тип пропсов TypeScript определяет по конструктору `ViewportModel`.

В обоих фреймворках в `fallback` можно передать строку или функцию, например `fallback: () => <Loader id={0} />`. Чтобы оставить место пустым, укажите `fallback: null`. React также принимает готовый JSX, например `fallback: <Loader id={0} />`.

## Метод модели onMount {#lifetime}

Добавьте в модель метод `onMount`, если нужно запустить таймер, открыть соединение или подписаться на событие в браузере. xmob вызовет метод один раз при монтировании компонента. При изменении пропсов он не запустится повторно. На сервере и при отменённом рендеринге xmob его не вызывает.

В примере `onMount` запускает таймер, который каждую секунду увеличивает счётчик. При размонтировании xmob вызывает функцию, которую вернул `onMount`, и она останавливает таймер.

```tsx
import { component, observable, type OnMount } from '@xmob/core';

class Timer implements OnMount {
  ticks = observable.box(0);

  onMount() {
    const id = setInterval(() => this.ticks.set(this.ticks.get() + 1), 1000);
    return () => clearInterval(id);
  }
}

export const TickCount = component(Timer, (timer) => <output>{timer.ticks.get()}</output>);
```

Интерфейс `OnMount` из `@xmob/core` помогает проверить сигнатуру метода в TypeScript. Указывать `implements OnMount` необязательно.

```ts
interface OnMount {
  onMount(signal: AbortSignal): void | (() => void) | Promise<void | (() => void)>;
}
```

- **Аргумент.** xmob передаёт в метод сигнал отмены инжектора модели. При размонтировании xmob сначала отправляет сигнал отмены, затем вызывает функцию очистки. Передайте `signal` в `fetch` или [`addEventListener`](/ru/ssr.md#custom-startup-with-onmount). Если сигнал не нужен, объявите `onMount()`, как в примере с таймером.
- **Результат.** Верните функцию очистки или ничего не возвращайте. Асинхронный метод может вернуть промис с тем же результатом. Если компонент уже размонтирован, xmob вызовет полученную функцию сразу.
- **Зависимости.** Получите сервисы через [`inject.get`](inject.md#injection-context) до первого `await`. После `await` проверьте `signal.aborted`, прежде чем обновлять модель.

Если вы создаёте модель без компонента через [`createModel`](create-model.md#parameters), по умолчанию xmob вызывает `onMount` сразу. С параметром `deferred: true` xmob откладывает вызов до [активации модели](/ru/testing.md#test-preparation-and-activation).

## Другие способы запустить модель или компонент {#related-apis}

Если плагин Vite не обработал импорт, вызов `component` завершится ошибкой [xmob 1](/ru/errors/1.md). Для запуска модели без JSX используйте [`createModel`](create-model.md). Чтобы отслеживать изменения в готовом компоненте React, оберните его в [`observer`](observer.md).
