# React

Для React 18 и 19 [установите пакеты и настройте Vite](getting-started.md#react). Импортируйте функции xmob из `@xmob/core`. Плагин `@xmob/vite-plugin` подключит адаптер `@xmob/react` при сборке JSX.

## Как обновить компонент при изменении хранилища {#read-a-store-during-render}

```tsx
import { observable } from '@xmob/core';

const review = observable({ files: ['index.ts', 'test.ts'] });

export function NextFile() {
  return (
    <button disabled={!review.files.length} onClick={() => review.files.shift()}>
      {review.files[0] ?? 'All done'}
    </button>
  );
}
```

Сначала кнопка показывает `index.ts`. При нажатии `shift()` удаляет этот файл из списка, и надпись меняется на `test.ts`. После второго нажатия кнопка показывает `All done` и становится недоступной.

Компонент `NextFile` читает `review.files[0]` и `review.files.length` при рендеринге. Поэтому он обновляется при изменении массива, даже если пропсы остались прежними. Если читать значение только в обработчике события, компонент на него не подпишется.

В браузере все экземпляры `NextFile` используют одно хранилище, объявленное на уровне модуля. При SSR [создавайте отдельное хранилище на каждый запрос](ssr.md#per-request-state).

## Как сохранить или сбросить состояние редактора {#keep-local-state}

Если создавать хранилище при каждом рендеринге, редактор будет терять введённый текст. Чтобы сохранить черновик, объявите [модель компонента](models.md) на уровне модуля и передайте её в `component`.

```tsx
import { component, observable } from '@xmob/core';

class Draft {
  text = observable.box('');
  constructor(readonly props: { file: string }) {}
}

const Editor = component(Draft, (draft) => (
  <label>
    {draft.props.file}
    <input value={draft.text.get()} onChange={(e) => draft.text.set(e.currentTarget.value)} />
  </label>
));

export function Review({ file }: { file: string }) {
  return <Editor key={file} file={file} />;
}
```

Пока `key` остаётся прежним, при обновлении пропсов `Editor` сохраняет экземпляр `Draft` и введённый текст. Адаптер xmob обновляет поля в том же объекте `draft.props` до того, как браузер покажет следующий кадр.

В примере `key` совпадает с именем файла. Когда вы выбираете другой файл, React заново монтирует `Editor` и создаёт пустой черновик. Во время разработки Fast Refresh тоже может заменить модель.

Дочерний компонент может получить ближайший экземпляр `Draft` через [`inject.get(Draft)`](models.md#inject-a-parent-model). Чтение `draft.text.get()` в JSX подпишет этот компонент на изменения.

## Когда нужен observer {#explicit-tracking}

Плагин Vite распознаёт большинство синхронных JSX-компонентов, в том числе с `memo` и `forwardRef`. Если функция возвращает только строку, как `FileCount` в примере, оберните её в [`observer`](api/observer.md).

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

Теперь при изменении `count` React снова вызывает `FileCount`. Если сторонний виджет вызывает вашу функцию уже после рендеринга, вынесите чтение наблюдаемых значений в отдельный JSX-компонент и возвращайте его из этой функции.

## Strict Mode и серверный рендеринг {#strict-mode-and-server-rendering}

React может отбросить результат рендеринга и при следующей попытке снова вызвать конструктор модели. Подписки модели запускаются только после монтирования компонента в браузере. Для работы с браузерными API используйте [`onMount`](api/component.md#lifetime). Некоторые [вызовы в конструкторе](ssr.md#automatic-requests-and-timers) плагин Vite сам откладывает до монтирования.

[Интерактивный пример](examples.md) · [Точка входа для React](../examples/react/main.tsx)

[Сравните MobX 7 и xmob на 10 000 редактируемых строк](examples.md#react-table).
