# Відстеження зовнішніх даних {#custom-observables}

Щоб стежити за шириною елемента, підключіть `ResizeObserver` до xmob через [`createAtom`](api/create-atom.md). Атом зберігає список підписників. Ширину можна читати прямо з `element.clientWidth`.

## Як стежити за шириною елемента {#connect-an-external-source}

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

Після монтування викличте `const stop = watchWidth(element)`. Виклик `width.reportObserved()` у `read` підписує `autorun` на зміни. Під час першої підписки xmob викликає `resize.observe(element)`. Коли браузер повідомляє про зміну розміру, `width.reportChanged()` знову запускає реакцію.

Перед видаленням елемента викличте `stop()`. Коли відпишеться останній підписник, xmob викличе `resize.disconnect()`. Якщо викликати `read()` без реакції, `reportObserved()` поверне `false` і спостереження не почнеться.

## Як дізнатися про першого й останнього підписника {#listen-to-an-existing-observable}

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

Під час першого читання `state.count` у консолі з’являються `first reader` і `0`. Після `stop()` ви побачите `last reader left`. Обробники залишаться активними, доки ви не викличете `offStart()` й `offEnd()`.

Атом поля повертає `getAtom(target, key)`, атом `box` або `computed` — `getAtom(target)`. Якщо атома немає, виникне [помилка xmob 5](errors/5.md). Для перевірки без винятків використовуйте [`isObservable`, `isObservableProp` і `isComputedProp`](api/is-observable.md).

## Як самостійно планувати рендеринг {#drive-tracking-manually}

За допомогою [`Reaction`](api/reaction-class.md) ви самі вибираєте момент оновлення інтерфейсу. Викликайте `track` під час кожного рендерингу, щоб xmob заново визначав залежності.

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

Спочатку `render()` виводить `0`. Після `count.set(1)` реакція ставить `render` у чергу мікрозавдань. Під час наступного виклику `render()` виводить `1`. Метод `dispose()` зупиняє реакцію.

Для звичайних підписок [`autorun` і `reaction`](reactions.md) самі планують наступний запуск і повертають функцію зупинки.
