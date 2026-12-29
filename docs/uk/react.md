# React

Для React 18 або 19 [установіть](getting-started.md#react) у застосунку `@xmob/core` і `@xmob/react` та додайте `@xmob/vite-plugin` до Vite. У коді імпортуйте з `@xmob/core`. Плагін додасть імпорти адаптера React під час збірки JSX.

## Відстеження читань під час рендерингу {#read-a-store-during-render}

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

Зміна спостережуваного значення, прочитаного під час рендерингу, може оновити компонент навіть за незмінних пропсів. Читання в обробнику події не створює підписки.

У браузері всі екземпляри `NextFile` використовують одне сховище, оголошене на рівні модуля. Для SSR [створюйте окреме сховище на кожен запит](ssr.md#per-request-state).

## Час життя моделі та ключ компонента {#keep-local-state}

Сховище в тілі функції компонента створюється заново під час кожного рендерингу. Щоб зберегти локальний стан, оголосіть [модель компонента](models.md) на рівні модуля.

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

Зі зміною `key` React монтує `Editor` заново з новим екземпляром `Draft`. Якщо змінилися лише пропси, React оновить наявний об’єкт пропсів до відображення кадру. Fast Refresh теж може замінити модель.

Дочірній компонент може отримати найближчий екземпляр `Draft` через [`inject.get(Draft)`](models.md#inject-a-parent-model). Читання `draft.text.get()` у JSX підпише цей компонент на зміни.

## Коли обгортати функцію в observer {#explicit-tracking}

Плагін Vite розпізнає компоненти за JSX. Функція `FileCount` повертає рядок, тож явно позначте її за допомогою [`observer`](api/observer.md).

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

Плагін розпізнає звичайні синхронні JSX-компоненти, зокрема й обгорнуті в `memo` або `forwardRef`. Якщо віджет викликає вашу функцію рендерингу пізніше, винесіть реактивну частину в окремий компонент із відстеженням.

## Strict Mode і серверний рендеринг {#strict-mode-and-server-rendering}

React може почати рендеринг, відкинути результат і спробувати знову. Конструктор моделі може виконатися під час кожної спроби. Підписки запустяться лише після того, як React застосує результат. Роботу з браузером залиште для [`onMount` або викликів у конструкторі, якими керує плагін](ssr.md#choose-when-code-runs).

[Інтерактивний приклад](examples.md) · [Точка входу для React](../examples/react/main.tsx)

[Порівняйте MobX 7 та xmob на 10 000 рядків із можливістю редагування](examples.md#react-table).
