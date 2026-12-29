# React

Для React 18 або 19 [установіть](getting-started.md#react) у застосунку `@xmob/core` і `@xmob/react` та додайте `@xmob/vite-plugin` до Vite. У коді імпортуйте з `@xmob/core`. Плагін додасть імпорти адаптера React під час збірки JSX.

## Кнопка, яка показує наступний файл {#read-a-store-during-render}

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

Під час рендерингу `NextFile` читає довжину списку й перший елемент. Плагін відстежує обидва читання. Натисніть кнопку, щоб видалити `index.ts`. Напис зміниться на `test.ts`. Після другого натискання кнопка стане неактивною з написом **All done**.

Сховище оголошене на рівні модуля. У браузері дві копії кнопки мають спільний список. На сервері для даних окремого користувача [створюйте сховище на кожен запит](ssr.md#per-request-state).

## Коли скидати чернетку {#keep-local-state}

Сховище, створене прямо у функції React, скидається під час кожного рендерингу. Щоб зберегти чернетку між рендерингами редактора, визначте [модель компонента](models.md) поза функцією.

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

З `key={file}` під час відкриття іншого файлу монтується новий редактор із порожньою чернеткою. Приберіть `key`, щоб зберігати текст, коли змінюється `file`. React оновить наявний об’єкт пропсів моделі до того, як браузер намалює сторінку. Повторне монтування або Fast Refresh усе ще може замінити модель.

Дочірній компонент, наприклад лічильник символів, може отримати поточний редактор через [`inject(Draft)`](models.md#inject-a-parent-model). Прочитайте `draft.text.get()` у його JSX, і React оновлюватиме лічильник під час введення.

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

[Спробуйте список файлів](examples.md) або перегляньте [код запуску React](../examples/react/main.tsx).

[Порівняйте MobX 7 та xmob на 10 000 рядків із можливістю редагування](examples.md#react-table).
