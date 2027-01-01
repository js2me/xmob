# observer

Функція `observer(view)` з `@xmob/core` приймає функціональний компонент і зберігає його сигнатуру TypeScript. [Плагін `xmob()` для Vite](/uk/vite.md#tracking-jsx) вибирає реалізацію для React або Solid. Без цього перетворення функція з основного пакета спричиняє помилку [xmob 1](/uk/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

Усі екземпляри `Inbox` використовують спільне значення `unread` з модуля. Якщо натиснути одну кнопку, напис на всіх кнопках зміниться з `Unread 2` на `Unread 0`. Для окремих лічильників використовуйте [`component`](component.md).

## React

`observer` з `@xmob/react` обгортає компонент у `memo` і підписує його на зміни значень, які він читає під час рендерингу. Коли `unread` зміниться, React знову відобразить `Inbox`, навіть якщо пропси залишилися тими самими.

Плагін автоматично розпізнає більшість функцій із JSX. Коли у функції немає JSX, який плагін міг би розпізнати, [викликайте `observer` явно](/uk/react.md#explicit-tracking), як у `observer(() => String(unread.get()))`.

## Solid

Для Solid плагін повертає початкову функцію `view`. Читайте дані прямо в [реактивних JSX-виразах](/uk/solid.md#keep-reads-inside-reactive-expressions) або через виклик функції в JSX. Якщо під час ініціалізації компонента написати `const count = unread.get()`, у `count` залишиться число `2` навіть після натискання кнопки.
