# Solid

У Solid читайте спостережувані значення прямо в JSX. У разі зміни даних Solid оновить вирази, які від них залежать.

Для Solid 1.9 [установіть](getting-started.md#solid) `@xmob/core`, `@xmob/solid` і `@xmob/vite-plugin`. Додайте `xmob()` поруч із `solid()` у конфігурації Vite. Плагін xmob підключить відстеження до запуску JSX-модулів.

## Читання спостережуваних значень у JSX {#keep-reads-inside-reactive-expressions}

```tsx
import { observable } from '@xmob/core';

export function FileCount() {
  const files = observable.array(['index.ts']);
  return <button onClick={() => files.push('test.ts')}>{files.length} files</button>;
}
```

Кожен екземпляр `FileCount` має власний масив `files`. Коли ви вперше натиснете кнопку, до масиву додасться `test.ts`, а лічильник зросте з 1 до 2.

Solid виконує тіло компонента один раз під час монтування. Якщо записати в ньому `const total = files.length`, у `total` залишиться початкове значення. Читайте `files.length` прямо в JSX або оголосіть `const total = () => files.length` і викликайте `total()` в JSX.

Функція `obs` застаріла. xmob зберігає її для сумісності з `mobx-solid`. Щоб кешувати результат обчислення, використовуйте [`createMemo`](#combine-solid-signals-with-xmob). Якщо ви працюєте без плагіна, викличте `enableObservableTracking()` з `@xmob/solid` до створення реактивних обчислень.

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

Введіть `model` у поле пошуку. Список спорожніє. Натисніть **Add model**, і в списку з’явиться `model.ts`.

Реакції xmob не відстежують сигнали Solid. Тут `createMemo` перераховує `matches` і в разі зміни сигналу `query`, і в разі зміни масиву `files`.

## Коли зберігати модель, а коли створювати нову {#component-lifetime}

[Модель компонента](models.md) зберігає стан під час оновлення пропсів. Коли Solid демонтує компонент, xmob звільнить його модель. Якщо для іншого ідентифікатора потрібна нова модель, обгорніть компонент у `<Show keyed when={id()}>` і передайте дочірній елемент як функцію.

Щоб отримати батьківську модель, один раз викличте [`const model = inject.get(Model)`](models.md#inject-a-parent-model) у тілі дочірнього компонента. Поля моделі читайте в JSX.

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

На сервері викличте `renderPage(project)`. У браузері передайте в `attachPage(container, project)` контейнер з отриманим HTML і ту саму назву проєкту. [Підписки моделі](ssr.md) запустяться після монтування в браузері. Збережіть функцію, яку поверне `attachPage`, і викличте її під час видалення кореневого компонента.

[Інтерактивний приклад](examples.md) · [Точка входу для Solid](../examples/solid/main.tsx)
