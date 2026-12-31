# Моделі компонентів {#component-models}

Локальний стан зберігайте в моделі компонента. Кілька компонентів можуть [читати спільне сховище прямо в JSX](react.md). Адаптер React або Solid підключає [плагін Vite](vite.md).

## Один екземпляр на кожне монтування {#one-instance-per-mount}

Оголосіть `component(Model, view)` один раз на рівні модуля. Конструктор моделі визначає, які пропси приймає компонент. Функція, що повертає JSX, отримує екземпляр моделі.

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

Кожен змонтований `Note` має власний екземпляр `Editor`. Після оновлення пропсів екземпляр і значення його полів зберігаються.

- Щоб бачити подальші зміни, читайте `editor.props.title` в JSX, гетері або функції, переданій в `autorun`. Рядок, скопійований у конструкторі, збереже початкове значення.
- xmob відстежує пропси на першому рівні й помічає заміну пропса. Щоб зміна всередині вкладеного об’єкта спричинила оновлення, сам об’єкт має бути спостережуваним.

## Як отримати батьківську модель через inject.get {#inject-a-parent-model}

З [плагіном `xmob()` для Vite](vite.md#tracking-jsx) виклик `inject.get(Selection)` у `Clear` поверне модель найближчого `Panel`. Передавати її через пропси проміжних компонентів не потрібно.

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

Після демонтування `Clear` екземпляр `Selection` зберігається. Отримуйте модель під час рендерингу. В обробнику події контекст ін’єкції вже недоступний.

Якщо дочірньому компоненту потрібні власні дані чи підписки, створіть його через `component`. У його моделі можна [отримувати залежності під час ініціалізації полів](examples.md#file-review).

## Час життя фабрики {#choose-a-factory-lifetime}

Одній фабриці можна передавати різні аргументи. Окремі екземпляри фабрики потрібні для незалежних кешів або налаштувань.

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

### Окрема фабрика для кожного компонента {#one-factory-per-mount}

У кожного `Avatar` власний екземпляр `ImagesFactory`. Під час ініціалізації поля `inject.scoped` реєструє й отримує локальну фабрику.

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
  private factory = inject.scoped(ImagesFactory);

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

Дочірній компонент може отримати фабрику через `inject.get(ImagesFactory)` або готовий результат батьківської моделі через `inject.get(Avatar).images`.

Зміна `props.id` не скидає [кеш гетера](computed.md#when-the-cache-is-shared) `images`. З пропсів він залежить лише від `compact`. З [`keepAlive`](computed.md#keep-a-result-between-independent-reads) між незалежними читаннями зберігаються і результат, і підписки.

Під час гідратації React може викликати гетер кілька разів. Не створюйте в ньому об’єкти, які потрібно явно звільняти. Запити запускайте [там, де їх можна скасувати](reactions.md#restart-work-when-inputs-change).

### Спільна фабрика {#one-factory-per-root}

Фабрику без власного стану можна використовувати в усьому застосунку. У `Avatar` замініть `inject.scoped(ImagesFactory)` на `inject.get(ImagesFactory)`, інакше локальна реєстрація приховає спільну.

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

Два компоненти верхнього рівня за замовчуванням отримують окремі кореневі інжектори. Щоб вони використовували один екземпляр `ImagesFactory`, передайте `{ injector: root }` в обидва виклики `component` або розмістіть компоненти під спільною моделлю.

## Батьківський інжектор і локальні провайдери {#component-options}

У [`component`](api/component.md#parameters-and-result) явно вказаний `injector` має пріоритет над інжектором батьківського компонента. Під час кожного монтування xmob створює дочірній інжектор і реєструє в ньому передані локальні `providers` ще до ініціалізації моделі.

<<< ../../examples/models/app.tsx

Два змонтовані компоненти `App` мають окремі екземпляри `Cart` і спільний `Session`. Коли один `App` демонтується, його `Cart` звільняється. Викличте `destroy()` під час закриття застосунку, щоб звільнити `root` і `Session`.

Виклики `createApp('/api')` і `createApp('/test')` створюють два окремі кореневі інжектори. Кожен має власне значення `API_URL` і свій `Session`. Для [SSR](ssr.md#per-request-state) створюйте окремий кореневий інжектор на кожен запит.

## Коли починати й припиняти підписки {#startup-and-cleanup}

React і Solid можуть створювати моделі під час рендерингу. Передбачте, що конструктор може безпечно виконатися кілька разів. Підписки з нього починають діяти, коли компонент монтується в браузері. Для інших API браузера реалізуйте `onMount(signal)` і поверніть функцію очищення.

Зміна пропса зберігає модель. Якщо ресурс залежить від цього пропса, використайте [`autorun` з очищенням](reactions.md#restart-work-when-inputs-change), щоб перезапустити лише пов’язану з ним операцію.

У [посібнику з SSR](ssr.md) описано таймери й виклики `fetch`, якими керує xmob. Також можна [перевірити модель](testing.md) без рендерингу JSX.
