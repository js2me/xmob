# Solid

Для Solid 1.9 [установите](getting-started.md#solid) `@xmob/core`, `@xmob/solid` и `@xmob/vite-plugin`. Оставьте `vite-plugin-solid` в конфигурации Vite. Плагин xmob подключит отслеживание до запуска JSX-модулей.

## Где читать число файлов {#keep-reads-inside-reactive-expressions}

```tsx
import { observable } from '@xmob/core';

export function FileCount() {
  const files = observable.array(['index.ts']);
  return <button onClick={() => files.push('test.ts')}>{files.length} files</button>;
}
```

Solid выполняет тело `FileCount` один раз для каждого экземпляра компонента. У каждой кнопки свой массив. Когда вы добавляете файл, Solid заново вычисляет выражение `files.length` в JSX.

Если вынести `const total = files.length` перед `return` и вывести `total`, на кнопке останется единица. Чтобы вынести вычисление и сохранить обновления, напишите `const total = () => files.length` и вызовите `total()` в JSX.

Функция `obs` устарела и осталась для совместимости с `mobx-solid`. С плагином `xmob()` читайте поля прямо в JSX. Чтобы кешировать результат вычисления, используйте [`createMemo`](#combine-solid-signals-with-xmob). Если работаете без плагина, вызовите `enableObservableTracking()` из `@xmob/solid` до создания реактивных вычислений.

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

Введите `model` в поле фильтра и нажмите **Add model**. Файл появится в результатах, потому что `createMemo` отслеживает и `query()`, и массив xmob. Вычисления, которые зависят от сигналов Solid, оставляйте в Solid. Сама по себе реакция xmob на эти сигналы не подпишется.

## Когда пересоздавать модель {#component-lifetime}

[Модель компонента](models.md) существует, пока Solid не освободит её владельца. При обновлении пропсов экземпляр сохраняется. Чтобы при смене идентификатора создавалась новая модель, оберните компонент в `<Show keyed when={id()}>` и передайте дочерний элемент в виде функции.

Во вложенной функции достаточно один раз вызвать [`const model = inject.get(Model)`](models.md#inject-a-parent-model), а поля модели читать в JSX.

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

На сервере вызовите `renderPage`. В браузере передайте в `attachPage` контейнер с полученным HTML. Сохраните функцию, которую вернёт `attachPage`, и вызовите её при удалении корневого компонента. [Подписки модели](ssr.md) запустятся после монтирования в браузере.

[Попробуйте список файлов](examples.md) или откройте [код запуска на Solid](../examples/solid/main.tsx).
