# observer

Функція `observer(view)` з `@xmob/core` приймає функціональний компонент і зберігає його сигнатуру TypeScript. [Плагін `xmob()` для Vite](/uk/vite.md#tracking-jsx) вибирає реалізацію для React або Solid. Без цього перетворення функція з основного пакета спричиняє помилку [xmob 1](/uk/errors/1.md).

```tsx
import { observable, observer } from '@xmob/core';

const unread = observable.box(2);

export const Inbox = observer(() => (
  <button onClick={() => unread.set(0)}>Unread {unread.get()}</button>
));
```

Виведіть два екземпляри `Inbox` і натисніть будь-яку кнопку. Обидва написи зміняться з `Unread 2` на `Unread 0`, бо компоненти використовують спільний контейнер `unread` з модуля. Щоб кожен мав власний стан, скористайтеся [`component`](component.md).

## React

Плагін використовує `observer` з `@xmob/react`. Повернений компонент мемоізований і відстежує читання спостережуваних значень під час рендерингу. Зміна `unread` планує повторний рендеринг, навіть якщо пропси ті самі.

Плагін автоматично розпізнає більшість функцій із JSX. Коли у функції немає JSX, який плагін міг би розпізнати, [викликайте `observer` явно](/uk/react.md#explicit-tracking), як у `observer(() => String(unread.get()))`.

## Solid

Плагін залишає функцію без змін. Solid відстежує `unread.get()` у [виразі JSX](/uk/solid.md#keep-reads-inside-reactive-expressions) всередині кнопки. Якщо прочитати лічильник лише під час ініціалізації, кнопка й далі показуватиме початкове число. Читайте його в JSX або у функції, яку викликає JSX.
