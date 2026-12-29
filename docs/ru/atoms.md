# Данные из внешних источников {#custom-observables}

Ширину элемента можно прочитать прямо у браузера. Чтобы реакция узнала об изменении ширины, свяжем `ResizeObserver` с xmob через `createAtom`. Атом сообщает xmob о чтении и изменении данных. Хранить копию ширины отдельно не придётся.

## Как следить за шириной элемента {#connect-an-external-source}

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

После монтирования вызовите `const stop = watchWidth(element)`, а при удалении элемента — `stop()`. Один `ResizeObserver` может обслуживать всех подписчиков и отключится, когда уйдёт последний. Вне отслеживаемого кода `reportObserved()` вернёт `false` и наблюдение не начнётся.

У наблюдаемого значения атом уже есть. Для поля его вернёт `getAtom(target, key)`, для `box` и `computed` — `getAtom(target)`. Если атома нет, возникнет [ошибка xmob 5](errors/5.md). Для простой проверки подойдут `isObservable`, `isObservableProp` и `isComputedProp`.

## Первый и последний подписчики {#listen-to-an-existing-observable}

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

При отписке последнего читателя обработчики останутся на месте. Снимите их отдельно, если больше не нужно знать о появлении новых подписчиков.

## Как запланировать перерисовку вручную {#drive-tracking-manually}

С `Reaction` рендерер сам выбирает момент перерисовки. Вызывайте `track` при каждом рендеринге, поскольку следующему кадру могут понадобиться другие данные.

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

В коде приложения обычно хватает [`autorun` и `reaction`](reactions.md). Они сами организуют следующий запуск и возвращают функцию отписки.
