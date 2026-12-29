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

Після монтування викличте `const stop = watchWidth(element)`, а під час видалення елемента — `stop()`. Один `ResizeObserver` може обслуговувати всіх підписників і від’єднається, коли піде останній. Поза відстеженням `reportObserved()` поверне `false` і спостереження не почнеться.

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

Після відписки останнього читача обробники залишаться. Зніміть їх окремо, якщо вам більше не потрібно знати про появу нових підписників.

## Як самостійно планувати рендеринг {#drive-tracking-manually}

З `Reaction` рендерер сам вибирає момент перемальовування. Викликайте `track` під час кожного рендерингу, адже наступному кадру можуть знадобитися інші дані.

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
