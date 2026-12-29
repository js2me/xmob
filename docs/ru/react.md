# React

Для React 18 и 19 [установите](getting-started.md#react) `@xmob/core` и `@xmob/react`, затем подключите `@xmob/vite-plugin` в Vite. В вашем коде достаточно импортов из `@xmob/core`. Импорты из React-адаптера добавит плагин при сборке JSX.

## Как показать следующий файл {#read-a-store-during-render}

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

При рендеринге `NextFile` читает длину списка и первый элемент. Плагин отслеживает оба чтения. Нажмите кнопку, чтобы убрать `index.ts`. Надпись сменится на `test.ts`. После второго нажатия кнопка станет недоступна, а на ней появится **All done**.

Хранилище объявлено на уровне модуля. Две такие кнопки в браузере будут менять один и тот же список. На сервере для данных конкретного пользователя [создавайте хранилище на каждый запрос](ssr.md#per-request-state).

## Когда сбрасывать черновик {#keep-local-state}

Если создавать хранилище в теле функции React, при каждом рендеринге вы получите новый экземпляр. Чтобы при вводе текста черновик сохранялся, объявите [модель компонента](models.md) за пределами функции.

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

С `key={file}` при смене файла смонтируется новый редактор с пустым черновиком. Уберите `key`, если текст нужно сохранить. React обновит поля в существующем объекте пропсов до того, как браузер покажет следующий кадр. При повторном монтировании или Fast Refresh модель может смениться.

Дочерний компонент, например счётчик символов, может получить модель текущего редактора через [`inject(Draft)`](models.md#inject-a-parent-model). Прочитайте `draft.text.get()` в его JSX, и React обновит счётчик по мере ввода.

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

[Попробуйте список файлов](examples.md) или посмотрите [код запуска на React](../examples/react/main.tsx).

[Сравните MobX 7 и xmob на 10 000 редактируемых строк](examples.md#react-table).
