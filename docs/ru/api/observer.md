# observer

`observer(view)` принимает функциональный компонент и сохраняет его сигнатуру в TypeScript. В React функция возвращает компонент с отслеживанием изменений, в Solid — исходную функцию `view`.

Импортируйте `observer` из `@xmob/core`. [Плагин `xmob()` для Vite](/ru/vite.md#tracking-jsx) подключит нужный адаптер. Если плагин не обработал импорт, при вызове `observer` возникнет ошибка [xmob 1](/ru/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

Все экземпляры `Inbox` используют общее значение `unread` из модуля. При нажатии на одну кнопку надпись на всех кнопках меняется с `Unread 2` на `Unread 0`. Для отдельных счётчиков используйте [`component`](component.md).

## React

`observer` из `@xmob/react` оборачивает компонент в `memo` и подписывает его на изменения значений, которые он читает при рендеринге. При изменении `unread` React снова отрисует `Inbox`, даже если пропсы остались прежними.

Большинство JSX-функций плагин распознаёт сам. Если внутри нет JSX, можно [вызвать `observer` явно](/ru/react.md#explicit-tracking), например `observer(() => String(unread.get()))`.

## Solid

Читайте данные прямо в [реактивных выражениях JSX](/ru/solid.md#keep-reads-inside-reactive-expressions) или через вызов функции в JSX. Если при инициализации компонента написать `const count = unread.get()`, в `count` останется число `2` даже после нажатия на кнопку.
