# Відстеження зовнішніх даних {#custom-observables}

Браузер уже знає ширину елемента. Щоб використати її в реакції, підключіть `ResizeObserver` до xmob через `createAtom`. Атом повідомляє xmob, коли хтось читає ширину й коли вона могла змінитися. Саме значення зберігає браузер.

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

Після монтування елемента виконайте `const stop = watchWidth(element)`. Перший відстежуваний виклик `read()` запускає `ResizeObserver`. Коли браузер повідомить про зміну розміру, `reportChanged()` спонукає `autorun` знову прочитати ширину. Коли завершите, викличте `stop()`. Спостерігач відключається після відписки останнього підписника. Поза відстежуваним читанням `reportObserved()` повертає `false`.

Якщо значення вже спостережуване, для поля викличте `getAtom(target, key)`, а для box чи обчислюваного значення — `getAtom(target)`. За відсутності атома виникне [xmob 5](errors/5.md). Якщо потрібна лише відповідь «так» або «ні», використайте `isObservable`, `isObservableProp` чи `isComputedProp`.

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

`stop()` прибирає підписника, тож другий обробник виводить `last reader left`. Дві функції `off` видаляють самі обробники.

## Як самостійно планувати рендеринг {#drive-tracking-manually}

Якщо ви пишете власний рендерер, `Reaction` дає змогу вирішувати, коли перемалювати інтерфейс. Тут обробник ставить `render` у чергу мікрозавдань. На кожному рендерингу викликайте `track`, щоб xmob знав, які значення використано в останньому кадрі.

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

Для звичайних підписок [`autorun` і `reaction`](reactions.md) самі планують наступний запуск і повертають функцію зупинки.
