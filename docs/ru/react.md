# React

Для React 18 и 19 [установите](getting-started.md#react) `@xmob/core` и `@xmob/react`, затем подключите `@xmob/vite-plugin` в Vite. В вашем коде достаточно импортов из `@xmob/core`. Импорты из React-адаптера добавит плагин при сборке JSX.

## Отслеживание чтений при рендеринге {#read-a-store-during-render}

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

Изменение наблюдаемого значения, прочитанного при рендеринге, может обновить компонент даже при тех же пропсах. Чтение в обработчике события не создаёт подписку.

В браузере все экземпляры `NextFile` используют одно хранилище, объявленное на уровне модуля. При SSR [создавайте отдельное хранилище на каждый запрос](ssr.md#per-request-state).

## Время жизни модели и ключ компонента {#keep-local-state}

Если создать хранилище в теле функции компонента, при каждом рендеринге появится новый экземпляр. Чтобы сохранить локальное состояние, объявите [модель компонента](models.md) на уровне модуля.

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

При изменении `key` React заново монтирует `Editor` с новым экземпляром `Draft`. Если изменились только пропсы, React обновит существующий объект пропсов до отрисовки кадра. Fast Refresh тоже может заменить модель.

Дочерний компонент может получить ближайший экземпляр `Draft` через [`inject.get(Draft)`](models.md#inject-a-parent-model). Чтение `draft.text.get()` в JSX подпишет этот компонент на изменения.

## Когда нужен observer {#explicit-tracking}

Плагин Vite распознаёт компоненты по JSX. Функция `FileCount` возвращает строку, поэтому обернём её в [`observer`](api/observer.md) вручную.

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

Плагин сам распознаёт обычные синхронные JSX-компоненты, в том числе с `memo` и `forwardRef`. Если сторонний виджет вызывает ваш колбэк уже после рендеринга, вынесите ту часть интерфейса, которая читает данные, в отдельный отслеживаемый компонент.

## Strict Mode и серверный рендеринг {#strict-mode-and-server-rendering}

React может начать рендеринг, отбросить результат и попробовать снова. Конструктор модели может выполниться при каждой попытке. Подписки запустятся только после того, как React применит результат. Для работы с браузером используйте [`onMount` или вызовы в конструкторе, которые обрабатывает плагин](ssr.md#choose-when-code-runs).

[Интерактивный пример](examples.md) · [Точка входа для React](../examples/react/main.tsx)

[Сравните MobX 7 и xmob на 10 000 редактируемых строк](examples.md#react-table).
