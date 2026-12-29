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
- Батьківський компонент передає `title`. Поле `draft` належить редактору, тож під час введення змінюється поле моделі.

## Як отримати батьківську модель через inject.get {#inject-a-parent-model}

Якщо на сторінці дві панелі, в якій із них кнопка **Clear selection** має скинути вибір? Кожна `Panel` реєструє свою модель за класом `Selection`. Коли [`xmob()` увімкнено у Vite](vite.md#tracking-jsx), вкладена функція `Clear` може викликати `inject.get(Selection)` й отримати модель найближчої панелі.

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

`Clear` використовує інжектор панелі, його провайдери й токени. Якщо приховати кнопку, вибір збережеться. Отримайте модель під час рендерингу, читайте її поля в JSX і використовуйте той самий об’єкт в обробнику натискання.

Якщо дочірньому компоненту потрібен власний стан чи очищення, створіть його через `component`. У його моделі можна написати `selection = inject.get(Selection)` просто в ініціалізаторі поля. У [прикладі перевірки файлів](examples.md#file-review) лічильник читає батьківську модель, а кожен рядок використовує сервіс списку.

## Чи потрібна компонентам спільна фабрика {#choose-a-factory-lifetime}

URL аватара залежить від ідентифікатора облікового запису й розміру зображення. Клас `Images` формує URL. Фабрика `ImagesFactory` створює екземпляр `Images` для вказаного розміру. Модель завжди отримує фабрику через `inject.get(ImagesFactory)`. Від місця реєстрації залежить, чи матимуть два аватари спільну фабрику.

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

Додайте `ImagesFactory` до `Avatar.providers`. Кожен `Photo` отримає інжектор із цією реєстрацією ще до ініціалізації полів моделі. Перший виклик `inject.get(ImagesFactory)` створить фабрику.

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

Зміна `id` змінює URL. Після зміни `compact` наступне читання створить новий екземпляр `Images`. До того читання в дії або [за наявності підписників гетера](computed.md#when-the-cache-is-shared) використовують кешований екземпляр. Параметр [`@computed({ keepAlive: true })`](computed.md#keep-a-result-between-independent-reads) збереже його між окремими читаннями й залишить активними підписки на залежності.

Фабрикою керує інжектор. За час її роботи можуть змінитися кілька об’єктів `Images`. React може викликати `create()` під час гідратації й повторно при підписці на гетер. Нехай `create()` повертає об’єкти, що не потребують явного очищення. Запускайте запити [там, де їх можна скасувати](reactions.md#restart-work-when-inputs-change).

### Спільна фабрика {#one-factory-per-root}

Видаліть `static providers` із `Avatar` і додайте `@Injectable({ providedIn: 'root' })` до фабрики. Поля, гетери та JSX залиште без змін.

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
