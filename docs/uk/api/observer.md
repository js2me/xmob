# observer

Функція `observer(view)` з `@xmob/core` приймає функціональний компонент і зберігає його сигнатуру TypeScript. [Плагін `xmob()` для Vite](/uk/vite.md#tracking-jsx) вибирає реалізацію для React або Solid. Без цього перетворення функція з основного пакета спричиняє помилку [xmob 1](/uk/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

Усі екземпляри `Inbox` використовують спільне значення `unread` з модуля. Для локального стану кожного екземпляра використовуйте [`component`](component.md).

## React

Плагін використовує `observer` з `@xmob/react`. Повернений компонент мемоізований і відстежує читання спостережуваних значень під час рендерингу. Зміна `unread` планує повторний рендеринг, навіть якщо пропси ті самі.

Плагін автоматично розпізнає більшість функцій із JSX. Коли у функції немає JSX, який плагін міг би розпізнати, [викликайте `observer` явно](/uk/react.md#explicit-tracking), як у `observer(() => String(unread.get()))`.

## Solid

Для Solid плагін залишає функцію без змін. Читайте дані в [реактивних JSX-виразах](/uk/solid.md#keep-reads-inside-reactive-expressions) або у функціях, які вони викликають. Примітив, прочитаний під час ініціалізації, збереже початкове значення.
