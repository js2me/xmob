# React

Для React 18 і 19 [установіть пакети й налаштуйте Vite](getting-started.md#react). Імпортуйте функції xmob із `@xmob/core`. Плагін `@xmob/vite-plugin` підключить адаптер `@xmob/react` під час збірки JSX.

## Як оновити компонент у разі зміни сховища {#read-a-store-during-render}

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

Спочатку кнопка показує `index.ts`. Після натискання `shift()` видаляє цей файл зі списку, і підпис змінюється на `test.ts`. Після другого натискання кнопка показує `All done` і стає недоступною.

Компонент `NextFile` читає `review.files[0]` і `review.files.length` під час рендерингу. Тому він оновлюється в разі зміни масиву, навіть якщо пропси залишилися тими самими. Якщо читати значення лише в обробнику події, компонент на нього не підпишеться.

У браузері всі екземпляри `NextFile` використовують одне сховище, оголошене на рівні модуля. Для SSR [створюйте окреме сховище на кожен запит](ssr.md#per-request-state).

## Як зберегти або скинути стан редактора {#keep-local-state}

Якщо створювати сховище під час кожного рендерингу, редактор втрачатиме введений текст. Щоб зберегти чернетку, оголосіть [модель компонента](models.md) на рівні модуля й передайте її в `component`.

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

Доки `key` залишається тим самим, під час оновлення пропсів `Editor` зберігає екземпляр `Draft` і введений текст. Адаптер xmob оновлює поля в тому самому об’єкті `draft.props` до того, як браузер покаже наступний кадр.

У прикладі `key` збігається з назвою файлу. Коли ви вибираєте інший файл, React заново монтує `Editor` і створює порожню чернетку. Під час розробки Fast Refresh теж може замінити модель.

Дочірній компонент може отримати найближчий екземпляр `Draft` через [`inject.get(Draft)`](models.md#inject-a-parent-model). Читання `draft.text.get()` у JSX підпише цей компонент на зміни.

## Коли обгортати функцію в observer {#explicit-tracking}

Плагін Vite розпізнає більшість синхронних JSX-компонентів, зокрема з `memo` і `forwardRef`. Якщо функція повертає лише рядок, як `FileCount` у прикладі, обгорніть її в [`observer`](api/observer.md).

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

Тепер у разі зміни `count` React знову викликає `FileCount`. Якщо сторонній віджет викликає вашу функцію вже після рендерингу, винесіть читання спостережуваних значень в окремий JSX-компонент і повертайте його з цієї функції.

## Strict Mode і серверний рендеринг {#strict-mode-and-server-rendering}

React може відкинути результат рендерингу й під час наступної спроби знову викликати конструктор моделі. Підписки моделі запускаються лише після монтування компонента в браузері. Для роботи з браузерними API використовуйте [`onMount`](api/component.md#lifetime). Деякі [виклики в конструкторі](ssr.md#automatic-requests-and-timers) плагін Vite сам відкладає до монтування.

[Інтерактивний приклад](examples.md) · [Точка входу для React](../examples/react/main.tsx)

[Порівняйте MobX 7 та xmob на 10 000 рядків із можливістю редагування](examples.md#react-table).
