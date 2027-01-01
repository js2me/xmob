# Данные из внешних источников {#custom-observables}

Чтобы следить за шириной элемента, подключите `ResizeObserver` к xmob через [`createAtom`](api/create-atom.md). Атом хранит список подписчиков. Ширину можно читать прямо из `element.clientWidth`.

## Как следить за шириной элемента {#connect-an-external-source}

Когда элемент появится на странице, сохраните функцию отписки в `const stop = watchWidth(element)`. В консоли появится текущая ширина, а при каждом изменении размера — обновлённая.

```ts
import { autorun, createAtom } from '@xmob/core';

export function watchWidth(element: HTMLElement) {
  const resize = new ResizeObserver(() => width.reportChanged());
  const width = createAtom(
    'element width',
    () => resize.observe(element),
    () => resize.disconnect(),
  );

  function read() {
    width.reportObserved();
    return element.clientWidth;
  }

  return autorun(() => console.log(read()));
}
```

Вызов `width.reportObserved()` в `read` подписывает `autorun` на изменения. При первой подписке xmob вызывает `resize.observe(element)`. Когда браузер сообщает об изменении размера, `width.reportChanged()` запускает реакцию повторно.

Перед удалением элемента вызовите `stop()`. Когда отпишется последний подписчик, xmob вызовет `resize.disconnect()`. Если вызвать `read()` без реакции, `reportObserved()` вернёт `false` и наблюдение не начнётся.

## Первый и последний подписчики {#listen-to-an-existing-observable}

У наблюдаемого поля уже есть атом. Чтобы узнать, когда на поле подписались впервые и когда от него отписались все, зарегистрируйте два обработчика.

```ts
import { autorun, observable, onBecomeObserved, onBecomeUnobserved } from '@xmob/core';

const state = observable({ count: 0 });
const offStart = onBecomeObserved(state, 'count', () => console.log('first reader'));
const offEnd = onBecomeUnobserved(state, 'count', () => console.log('last reader left'));
const stop = autorun(() => console.log(state.count));
stop();
offStart();
offEnd();
```

При первом чтении `state.count` в консоли появляются `first reader` и `0`. После `stop()` вы увидите `last reader left`. Обработчики останутся активными, пока вы не вызовете `offStart()` и `offEnd()`.

Атом поля возвращает `getAtom(target, key)`, атом `box` или `computed` — `getAtom(target)`. Если атома нет, возникнет [ошибка xmob 5](errors/5.md). Для проверки без исключений используйте [`isObservable`, `isObservableProp` и `isComputedProp`](api/is-observable.md).

## Как запланировать перерисовку вручную {#drive-tracking-manually}

С помощью [`Reaction`](api/reaction-class.md) вы сами выбираете момент обновления интерфейса. Вызывайте `track` при каждой отрисовке, чтобы xmob заново определял зависимости.

```ts
import { observable, Reaction } from '@xmob/core';

const count = observable.box(0);
const view = new Reaction('label', () => queueMicrotask(render));

function render() {
  view.track(() => console.log(count.get()));
}

render();
count.set(1);
await Promise.resolve();
view.dispose();
```

Сначала `render()` выводит `0`. После `count.set(1)` реакция ставит `render` в очередь микрозадач. При следующем вызове `render()` выводит `1`. Метод `dispose()` останавливает реакцию.

В приложении обычно достаточно [`autorun` или `reaction`](reactions.md). Они сами запускают вашу функцию при изменении данных и возвращают функцию отписки.
