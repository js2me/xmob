# observer

`observer(view)` из `@xmob/core` принимает функциональный компонент и сохраняет его сигнатуру в TypeScript. [Плагин `xmob()` для Vite](/ru/vite.md#tracking-jsx) выбирает реализацию для React или Solid. Без этого шага вызов из `@xmob/core` приведёт к ошибке [xmob 1](/ru/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

Счётчик на уровне модуля общий для всех экземпляров `Inbox`. Если у каждого почтового ящика должен быть свой счётчик, используйте [`component`](component.md).

## React

Плагин подключает `observer` из `@xmob/react`. Получившийся компонент обёрнут в `memo` и следит за значениями, которые читает при рендеринге. Изменение `unread` запустит новый рендеринг, даже если пропсы остались прежними.

Большинство JSX-функций плагин распознаёт сам. Если внутри нет JSX, можно [вызвать `observer` явно](/ru/react.md#explicit-tracking), например `observer(() => String(unread.get()))`.

## Solid

Плагин оставляет функцию как есть. Solid следит за `unread.get()` внутри [JSX-выражения](/ru/solid.md#keep-reads-inside-reactive-expressions) кнопки. Если прочитать счётчик один раз при создании компонента, на кнопке останется начальное число. Читайте его в JSX или в функции, которую вызывает JSX.
