# observer

`observer(view)` из `@xmob/core` принимает функциональный компонент и сохраняет его сигнатуру в TypeScript. [Плагин `xmob()` для Vite](/ru/vite.md#tracking-jsx) выбирает реализацию для React или Solid. Без этого шага вызов из `@xmob/core` приведёт к ошибке [xmob 1](/ru/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

Все экземпляры `Inbox` используют общее значение `unread` из модуля. Для локального состояния каждого экземпляра используйте [`component`](component.md).

## React

Плагин подключает `observer` из `@xmob/react`. Получившийся компонент обёрнут в `memo` и следит за значениями, которые читает при рендеринге. Изменение `unread` запустит новый рендеринг, даже если пропсы остались прежними.

Большинство JSX-функций плагин распознаёт сам. Если внутри нет JSX, можно [вызвать `observer` явно](/ru/react.md#explicit-tracking), например `observer(() => String(unread.get()))`.

## Solid

Для Solid плагин оставляет функцию без изменений. Читайте данные в [реактивных JSX-выражениях](/ru/solid.md#keep-reads-inside-reactive-expressions) или в вызываемых ими функциях. Примитив, прочитанный при инициализации, сохранит начальное значение.
