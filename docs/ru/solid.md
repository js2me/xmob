# Solid

В Solid читайте наблюдаемые значения прямо в JSX. При изменении данных Solid обновит выражения, которые от них зависят.

Для Solid 1.9 [установите](getting-started.md#solid) `@xmob/core`, `@xmob/solid` и `@xmob/vite-plugin`. Добавьте `xmob()` рядом с `solid()` в конфигурации Vite. Плагин xmob подключит отслеживание до запуска JSX-модулей.

## Чтение наблюдаемых значений в JSX {#keep-reads-inside-reactive-expressions}

```tsx
import { observable } from '@xmob/core';

export function FileCount() {
  const files = observable.array(['index.ts']);
  return <button onClick={() => files.push('test.ts')}>{files.length} files</button>;
}
```

У каждого экземпляра `FileCount` свой массив `files`. При первом нажатии на кнопку в массив добавится `test.ts`, а счётчик увеличится с 1 до 2.

Solid выполняет тело компонента один раз при монтировании. Если в нём записать `const total = files.length`, в `total` останется начальное значение. Читайте `files.length` прямо в JSX или объявите `const total = () => files.length` и вызывайте `total()` в JSX.

Функция `obs` устарела. xmob сохраняет её для совместимости с `mobx-solid`. Чтобы кешировать результат вычисления, используйте [`createMemo`](#combine-solid-signals-with-xmob). Если вы работаете без плагина, вызовите `enableObservableTracking()` из `@xmob/solid` до создания реактивных вычислений.

## Фильтрация массива xmob с помощью сигнала Solid {#combine-solid-signals-with-xmob}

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

Введите `model` в поле поиска. Список опустеет. Нажмите **Add model**, и в списке появится `model.ts`.

Реакции xmob не отслеживают сигналы Solid. Здесь `createMemo` пересчитывает `matches` и при изменении сигнала `query`, и при изменении массива `files`.

## Когда пересоздавать модель {#component-lifetime}

[Модель компонента](models.md) сохраняет состояние при обновлении пропсов. Когда Solid размонтирует компонент, xmob освободит его модель. Если при смене идентификатора нужна новая модель, оберните компонент в `<Show keyed when={id()}>` и передайте дочерний элемент в виде функции.

Чтобы получить модель родителя, один раз вызовите [`const model = inject.get(Model)`](models.md#inject-a-parent-model) в теле дочернего компонента. Поля модели читайте в JSX.

## Гидратация HTML с сервера {#hydrate-server-html}

Для серверной сборки включите SSR в Solid, для клиентской — гидратацию. Передайте одинаковые начальные пропсы на сервере и в браузере. Если ваш фреймворк сам запускает гидратацию, оставьте его обычный код запуска.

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

На сервере вызовите `renderPage(project)`. В браузере передайте в `attachPage(container, project)` контейнер с полученным HTML и то же название проекта. [Подписки модели](ssr.md) запустятся после монтирования в браузере. Сохраните функцию, которую вернёт `attachPage`, и вызовите её при удалении корневого компонента.

[Интерактивный пример](examples.md) · [Точка входа для Solid](../examples/solid/main.tsx)
