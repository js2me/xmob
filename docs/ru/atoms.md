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

После монтирования элемента вызовите `const stop = watchWidth(element)`. При первом вызове `read()` внутри реакции запустится `ResizeObserver`. Как только браузер сообщит об изменении размера, `reportChanged()` даст `autorun` команду перечитать ширину.

Чтобы закончить наблюдение, вызовите `stop()`. Когда уйдёт последний подписчик, `ResizeObserver` отключится. Вне отслеживаемого кода `reportObserved()` возвращает `false`.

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

Вызов `stop()` убирает единственного подписчика, и в консоли появляется `last reader left`. Функции `offStart` и `offEnd` снимают сами обработчики.

## Как запланировать перерисовку вручную {#drive-tracking-manually}

Если вы пишете собственный рендерер, с помощью `Reaction` можно выбрать момент перерисовки. Здесь обработчик ставит `render` в очередь микрозадач. При каждом рендеринге нужно снова вызвать `track`, чтобы xmob запомнил, какие значения использовались в этот раз.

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
