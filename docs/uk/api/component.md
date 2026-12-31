# component

`component(Model, view)` визначає компонент React або Solid. Викличте функцію один раз на рівні модуля. Кожен змонтований екземпляр отримує власну модель і [інжектор](create-injector.md).

```tsx
import { component, observable } from '@xmob/core';

class Counter {
  count = observable.box(0);

  constructor(readonly props: { label: string }) {}
}

export const Button = component(Counter, ({ props, count }) => (
  <button onClick={() => count.set(count.get() + 1)}>
    {props.label} {count.get()}
  </button>
));
```

Підключіть [`xmob()` у Vite](/uk/vite.md). Зміна пропсів зберігає екземпляр моделі. Повторне монтування створює новий.

## Як модель і представлення отримують дані {#parameters-and-result}

- `Model: ModelType<P, M>` — це клас. Його конструктор отримує об’єкт пропсів, який xmob оновлює на місці. Щоб відстежувати зміни властивості верхнього рівня, читайте відповідний проп у JSX або в [гетері обчислюваного значення](computed.md).
- `view(model)` отримує екземпляр `M`. Компонент приймає ті самі пропси `P`, що й конструктор, і відображає результат `view`.
- Третій аргумент `ComponentOptions<P>` приймає `injector` (батьківський інжектор), `providers` (локальні провайдери, що реєструються до ініціалізації моделі) і `fallback` (заглушка до монтування). Докладніше про [налаштування області моделі](/uk/models.md#component-options).

## Заглушка до монтування в браузері {#fallback}

За замовчуванням конструктор моделі виконується й на сервері. Якщо він звертається до `window`, передайте `{ fallback: Loader }`. React і Solid покажуть `Loader` на сервері й під час гідратації, а модель створять після монтування в браузері.

<<< ../../../examples/models/viewport.tsx

Для `<Viewport id={42} />` компонент `Loader` отримає `id={42}`. TypeScript виведе тип пропсів із конструктора `ViewportModel`. Коли з’явиться основний вміст, фреймворк демонтує заглушку.

В обох фреймворках можна передати `fallback: () => <Loader id={0} />`, рядок або `null` для порожньої заглушки. React також приймає готовий JSX, наприклад `fallback: <Loader id={0} />`.

## Монтування й демонтування {#lifetime}

Дочірній компонент може [отримати батьківську модель за її класом](/uk/models.md#inject-a-parent-model). Після монтування xmob викликає необов’язковий хук `onMount(signal)` (`OnMount`). Поверніть функцію очищення або проміс, що поверне таку функцію. Під час демонтування xmob надсилає сигнал скасування та знищує інжектор моделі. Див. [коли виконується код під час SSR](/uk/ssr.md#choose-when-code-runs).

## Пов’язані API {#related-apis}

Без перетворення Vite виклик `component` спричиняє помилку [xmob 1](/uk/errors/1.md). Щоб запустити модель без JSX, викличте [`createModel`](create-model.md). Щоб відстежувати читання в наявному компоненті React, використовуйте [`observer`](observer.md).
