# component

`component(Model, view, options?)` повертає компонент React або Solid. Під час кожного монтування xmob створює для компонента окрему модель та [інжектор](create-injector.md). Під час демонтування xmob [автоматично зупиняє підписки та звільняє локальні сервіси](/uk/di.md#release-services).

Підключіть [`xmob()` у Vite](/uk/vite.md) й оголосіть компонент один раз на рівні модуля.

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

Кожна кнопка `Button` має власний лічильник. Якщо змінити `label`, підпис оновиться, а значення `count` збережеться. Після повторного монтування лічильник знову покаже нуль.

## Як модель і представлення отримують дані {#parameters-and-result}

- `Model` — клас типу `ModelType<P, M>`. Його конструктор отримує об’єкт пропсів типу `P`. Коли батьківський компонент передає нові пропси, xmob оновлює поля того самого об’єкта.
- `view(model)` отримує екземпляр моделі типу `M` й повертає вміст компонента. Компонент приймає ті самі пропси `P`, що й конструктор.
- У третьому аргументі `ComponentOptions<P>` можна [задати батьківський інжектор і локальні провайдери](/uk/models.md#component-options) через `injector` і `providers`. У `fallback` передайте заглушку, яку потрібно показати до монтування.

Читайте пропси в JSX або в [обчислюваному гетері](computed.md). xmob відстежує заміну кожного пропса. Щоб відстежувати зміни всередині переданого об’єкта, зробіть його спостережуваним.

Дочірній компонент може [отримати батьківську модель за класом](/uk/models.md#inject-a-parent-model).

## Заглушка до монтування в браузері {#fallback}

За замовчуванням xmob створює модель і на сервері. Якщо для цього потрібен `window`, передайте `{ fallback: Loader }`. React і Solid покажуть `Loader` на сервері й під час гідратації, а модель створять після монтування в браузері.

<<< ../../../examples/models/viewport.tsx

У `<Viewport id={42} />` заглушка `Loader` отримує той самий `id` і виводить `#42…`. Після монтування `Viewport` замінює заглушку на номер і ширину вікна в пікселях. Тип пропсів TypeScript визначає за конструктором `ViewportModel`.

В обох фреймворках у `fallback` можна передати рядок або функцію, наприклад `fallback: () => <Loader id={0} />`. Щоб залишити місце порожнім, укажіть `fallback: null`. React також приймає готовий JSX, наприклад `fallback: <Loader id={0} />`.

## Метод моделі onMount {#lifetime}

Додайте до моделі метод `onMount`, якщо потрібно запустити таймер, відкрити з’єднання або підписатися на подію в браузері. xmob викличе метод один раз під час монтування компонента. Зміна пропсів не запустить його повторно. На сервері й у разі скасування рендерингу xmob його не викликає.

У прикладі `onMount` запускає таймер, який щосекунди збільшує лічильник. Під час демонтування xmob викликає функцію, яку повернув `onMount`, і вона зупиняє таймер.

```tsx
import { component, observable, type OnMount } from '@xmob/core';

class Timer implements OnMount {
  ticks = observable.box(0);

  onMount() {
    const id = setInterval(() => this.ticks.set(this.ticks.get() + 1), 1000);
    return () => clearInterval(id);
  }
}

export const TickCount = component(Timer, (timer) => <output>{timer.ticks.get()}</output>);
```

Інтерфейс `OnMount` із `@xmob/core` допомагає перевірити сигнатуру методу в TypeScript. Указувати `implements OnMount` необов’язково.

```ts
interface OnMount {
  onMount(signal: AbortSignal): void | (() => void) | Promise<void | (() => void)>;
}
```

- **Аргумент.** xmob передає в метод сигнал скасування інжектора моделі. Під час демонтування xmob спочатку надсилає сигнал скасування, а потім викликає функцію очищення. Передайте `signal` у `fetch` або [`addEventListener`](/uk/ssr.md#custom-startup-with-onmount). Якщо сигнал не потрібен, оголосіть `onMount()`, як у прикладі з таймером.
- **Результат.** Поверніть функцію очищення або нічого не повертайте. Асинхронний метод може повернути проміс із тим самим результатом. Якщо компонент уже демонтовано, xmob одразу викличе отриману функцію.
- **Залежності.** Отримайте сервіси через [`inject.get`](inject.md#injection-context) до першого `await`. Після `await` перевірте `signal.aborted`, перш ніж оновлювати модель.

Якщо ви створюєте модель без компонента через [`createModel`](create-model.md#parameters), за замовчуванням xmob викликає `onMount` одразу. З параметром `deferred: true` xmob відкладає виклик до [активації моделі](/uk/testing.md#test-preparation-and-activation).

## Пов’язані API {#related-apis}

Якщо плагін Vite не обробив імпорт, виклик `component` завершиться помилкою [xmob 1](/uk/errors/1.md). Для запуску моделі без JSX використовуйте [`createModel`](create-model.md). Щоб відстежувати зміни в готовому компоненті React, обгорніть його в [`observer`](observer.md).
