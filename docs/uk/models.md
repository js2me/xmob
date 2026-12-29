# Моделі компонентів {#component-models}

У застосунку для нотаток можна відкрити кілька редакторів одночасно. Кожному потрібна власна чернетка, а профіль користувача може бути спільним. Зберігайте чернетку в моделі компонента. Для спільного профілю можна [читати сховище прямо в JSX](react.md). І React, і Solid завантажують адаптери через [плагін Vite](vite.md).

## Окрема чернетка для кожного редактора {#one-instance-per-mount}

Оголосіть `component(Model, view, options?)` один раз на рівні модуля. Конструктор моделі визначає, які пропси приймає компонент. Функція, що повертає JSX, отримує екземпляр моделі.

```tsx
import { component, makeAutoObservable } from '@xmob/core';

class Editor {
  draft = '';

  constructor(readonly props: { title: string }) {
    makeAutoObservable(this);
  }
}

export const Note = component(Editor, (editor) => (
  <label>
    {editor.props.title}
    <input
      value={editor.draft}
      onInput={(event) => {
        editor.draft = event.currentTarget.value;
      }}
    />
  </label>
));
```

Виведіть `<Note title="Review" />` двічі. Введіть текст у першому редакторі. Другий залишиться порожнім. Якщо батьківський компонент змінить заголовок першого редактора, підпис зміниться, а чернетка збережеться.

- Щоб бачити подальші зміни, читайте `editor.props.title` в JSX, гетері або функції, переданій в `autorun`. Рядок, скопійований у конструкторі, збереже початкове значення.
- xmob відстежує пропси на першому рівні й помічає заміну пропса. Щоб зміна всередині вкладеного об’єкта спричинила оновлення, сам об’єкт має бути спостережуваним.

## Як отримати батьківську модель через inject.get {#inject-a-parent-model}

Якщо на сторінці дві панелі, кнопка «Зняти виділення» має діяти лише у своїй панелі. З [плагіном `xmob()` для Vite](vite.md#tracking-jsx) кнопку можна вкласти на будь-яку глибину, не передаючи модель через проміжні компоненти.

```tsx
import { component, inject, observable } from '@xmob/core';

class Selection {
  files = observable.set<string>();
}

function Clear() {
  const selection = inject.get(Selection);
  return (
    <button disabled={!selection.files.size} onClick={() => selection.files.clear()}>
      Clear selection
    </button>
  );
}

export const Panel = component(Selection, (selection) => (
  <section>
    <button onClick={() => selection.files.add('index.ts')}>Select index.ts</button>
    <output>{selection.files.size} selected</output>
    <Clear />
  </section>
));
```

Якщо приховати кнопку, виділення збережеться. Отримайте модель під час рендерингу, щоб скористатися нею в обробнику натискання, коли контекст інжектора вже недоступний.

Якщо дочірньому компоненту потрібен власний стан чи очищення, створіть його через `component`. У його моделі можна написати `selection = inject.get(Selection)` просто в ініціалізаторі поля. У [прикладі перевірки файлів](examples.md#file-review) лічильник читає батьківську модель, а кожен рядок використовує сервіс списку.

## Чи потрібна компонентам спільна фабрика {#choose-a-factory-lifetime}

Аватари можуть мати різний розмір навіть зі спільною фабрикою. Місце реєстрації залежить від того, чи зберігає фабрика дані окремого аватара.

```ts
// images.ts
export class Images {
  constructor(
    private api: string,
    private size: number,
  ) {}

  avatar(id: string) {
    return `${this.api}/avatar/${encodeURIComponent(id)}?size=${this.size}`;
  }
}
```

### Окрема фабрика для кожного аватара {#one-factory-per-mount}

Локальний провайдер стане в пригоді, якщо кожному аватару потрібні власні налаштування чи кеш. Він доступний уже під час ініціалізації полів моделі.

```tsx
import { component, computed, inject } from '@xmob/core';
import { Images } from './images';

class ImagesFactory {
  create(size: number) {
    return new Images('/api', size);
  }
}

type Props = { id: string; compact: boolean };

class Avatar {
  static providers = [ImagesFactory];

  private factory = inject.get(ImagesFactory);

  constructor(readonly props: Props) {}

  @computed
  get images() {
    return this.factory.create(this.props.compact ? 64 : 128);
  }

  get url() {
    return this.images.avatar(this.props.id);
  }
}

export const Photo = component(Avatar, (avatar) => <img alt="Account" src={avatar.url} />);
```

Дочірній компонент може створювати зображення будь-якого розміру через `inject.get(ImagesFactory)`. Щоб використати поточний розмір аватара, отримайте модель через `const avatar = inject.get(Avatar)` і прочитайте `avatar.images` в JSX.

Відокремте розмір зображення від ідентифікатора облікового запису, щоб після зміни користувача можна було зберегти налаштування. Гетер [кешує результат](computed.md#when-the-cache-is-shared) у межах дії або доки має підписників. З [`keepAlive`](computed.md#keep-a-result-between-independent-reads) між незалежними читаннями зберігаються і результат, і підписки на вхідні дані.

Під час гідратації React може викликати гетер кілька разів. Не створюйте в ньому об’єкти, які потрібно явно звільняти. Запити запускайте [там, де їх можна скасувати](reactions.md#restart-work-when-inputs-change).

### Спільна фабрика {#one-factory-per-root}

Фабрику без власного стану можна використовувати в усьому застосунку. Приберіть `static providers` з `Avatar`, інакше локальний провайдер приховає спільний.

```ts
import { Injectable } from '@xmob/core';
import { Images } from './images';

@Injectable({ providedIn: 'root' })
class ImagesFactory {
  create(size: number) {
    return new Images('/api', size);
  }
}
```

Моделі зі спільним кореневим інжектором використовують одну фабрику. Два компоненти верхнього рівня зазвичай мають окремі корені. Щоб зробити корінь спільним, передайте обом той самий `injector` або розмістіть їх під спільною моделлю. Локальний провайдер має пріоритет у своїй гілці дерева. На сервері [створюйте корінь для кожного запиту](ssr.md#per-request-state).

## Параметри компонента {#component-options}

| Параметр    | Що передати                                                                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `providers` | Додаткові [провайдери](di.md#register-providers). Якщо токен збігається, вони замінюють статичну реєстрацію моделі.                                       |
| `injector`  | Наявний батьківський інжектор, наприклад для запиту чи модуля. Знищити його має той, хто створив.                                                         |
| `fallback`  | У React вміст, який треба показати до створення на клієнті моделі, що потребує браузера. Пропустіть параметр, щоб відрендерити весь компонент на сервері. |

## Коли починати й припиняти підписки {#startup-and-cleanup}

React і Solid можуть створювати моделі під час рендерингу. Передбачте, що конструктор може безпечно виконатися кілька разів. Підписки з нього починають діяти, коли компонент монтується в браузері. Для інших API браузера реалізуйте `onMount(signal)` і поверніть функцію очищення.

Зміна пропса зберігає модель. Якщо ресурс залежить від цього пропса, використайте [`autorun` з очищенням](reactions.md#restart-work-when-inputs-change), щоб перезапустити лише пов’язану з ним операцію.

У [посібнику з SSR](ssr.md) описано таймери й виклики `fetch`, якими керує xmob. Також можна [перевірити модель](testing.md) без рендерингу JSX.
