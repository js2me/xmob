# Solid

Для Solid 1.9 [установіть](getting-started.md#solid) `@xmob/core`, `@xmob/solid` та `@xmob/vite-plugin`. Залиште `vite-plugin-solid` у конфігурації Vite. Плагін xmob налаштує відстеження до запуску JSX-модулів.

## Де читати кількість файлів {#keep-reads-inside-reactive-expressions}

```tsx
import { observable } from '@xmob/core';

export function FileCount() {
  const files = observable.array(['index.ts']);
  return <button onClick={() => files.push('test.ts')}>{files.length} files</button>;
}
```

Solid виконує тіло `FileCount` один раз для кожного екземпляра компонента. Кожна кнопка має свій масив. Коли ви додаєте файл, вираз `files.length` у JSX обчислюється знову.

Якщо перед return написати `const total = files.length`, на кнопці залишиться одиниця. Оголосіть `const total = () => files.length` і викликайте `total()` усередині JSX, щоб отримувати поточну довжину.

Функція `obs` застаріла й залишається для сумісності з `mobx-solid`. З плагіном `xmob()` читайте спостережувані поля прямо в JSX. Щоб кешувати результат обчислення, використовуйте [`createMemo`](#combine-solid-signals-with-xmob). Якщо ви працюєте без плагіна, викличте `enableObservableTracking()` з `@xmob/solid` до створення реактивних обчислень.

## Як фільтрувати масив xmob за сигналом Solid {#combine-solid-signals-with-xmob}

```tsx
import { observable } from '@xmob/core';
import { createMemo, createSignal } from 'solid-js';

export function FileSearch() {
  const files = observable.array(['index.ts', 'test.ts']);
  const [query, setQuery] = createSignal('');
  const matches = createMemo(() => files.filter((file) => file.includes(query())));

  return (
    <section>
      <input aria-label="Filter" onInput={(event) => setQuery(event.currentTarget.value)} />
      <button onClick={() => files.push('model.ts')}>Add model</button>
      <output>{matches().join(', ')}</output>
    </section>
  );
}
```

Введіть `model` у фільтр і натисніть **Add model**. Новий файл з’явиться, бо `createMemo` відстежує і `query()`, і масив xmob. Обчислення, які читають сигнали Solid, виконуйте в реактивному контексті Solid. Сама реакція xmob не підпишеться на ці сигнали.

## Коли зберігати модель, а коли створювати нову {#component-lifetime}

[Модель компонента](models.md) існує, доки існує її власник у Solid. Оновлення пропсів зберігає той самий екземпляр. Щоб починати заново після зміни ідентифікатора, обгорніть компонент у `<Show keyed when={id()}>` і передайте функцію як дочірній елемент.

Вкладена функція може один раз виконати [`const model = inject.get(Model)`](models.md#inject-a-parent-model), а потім читати поля моделі в JSX.

## Як підключити Solid до HTML із сервера {#hydrate-server-html}

Зберіть серверну точку входу з Solid SSR й увімкніть гідратацію в клієнтській збірці. Передайте обом сторонам однакові початкові пропси. Якщо фреймворк уже відповідає за гідратацію, використовуйте звичайний код запуску.

```tsx
import { component } from '@xmob/core';
import { hydrate, renderToString } from 'solid-js/web';

class Header {
  constructor(readonly props: { project: string }) {}
}

const Page = component(Header, (header) => <h1>{header.props.project}</h1>);

export function renderPage(project: string) {
  return renderToString(() => <Page project={project} />);
}

export function attachPage(container: HTMLElement, project: string) {
  return hydrate(() => <Page project={project} />, container);
}
```

На сервері викличте `renderPage`. У браузері викличте `attachPage` для контейнера з цим HTML. Збережіть повернену функцію й викличте її під час видалення кореня. [Підписки моделі](ssr.md) почнуть діяти після монтування компонента на клієнті.

[Спробуйте список файлів](examples.md) або відкрийте [код запуску Solid](../examples/solid/main.tsx).
