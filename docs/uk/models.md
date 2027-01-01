# Моделі компонентів {#component-models}

Зберігайте чернетку окремої нотатки в моделі компонента. Спільні дані компоненти можуть [читати зі сховища прямо в JSX](react.md). Щоб підключити адаптер React або Solid, налаштуйте [плагін Vite](vite.md).

## Один екземпляр на кожне монтування {#one-instance-per-mount}

Викличте `component(Model, view)` один раз на рівні модуля. Параметр конструктора `Model` задає тип пропсів компонента. Функція `view` отримує екземпляр моделі й повертає JSX.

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

Кожен екземпляр `Note` має власний `Editor`. Якщо батьківський компонент змінить заголовок `title`, компонент покаже новий заголовок і збереже введений текст у `editor.draft`.

- Читайте `editor.props.title` в JSX, гетері або `autorun`. Якщо в конструкторі скопіювати рядок в окреме поле, у ньому залишиться початковий заголовок.
- xmob відстежує заміну пропса. Якщо ви передали об’єкт і змінюєте його поле, xmob помітить зміну лише в спостережуваному полі.

## Як отримати батьківську модель через inject.get {#inject-a-parent-model}

З [плагіном `xmob()` для Vite](vite.md#tracking-jsx) дочірній компонент `Clear` отримує модель найближчого `Panel` через `inject.get(Selection)`. Передавати її через пропси проміжних компонентів не потрібно.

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

Отримайте `selection` під час рендерингу `Clear`. В обробнику натискання використовуйте вже отриману модель, оскільки в цей момент поточний інжектор недоступний. Якщо прибрати `Clear` зі сторінки, `Panel` збереже список вибраних файлів.

Якщо дочірньому компоненту потрібні власні дані чи підписки, створіть його через `component`. У його моделі можна [отримувати залежності під час ініціалізації полів](examples.md#file-review).

## Час життя фабрики {#choose-a-factory-lifetime}

Одна фабрика може створювати об’єкти `Images` для аватарів різних розмірів. Окрема фабрика потрібна, якщо компонент має власний кеш або налаштування.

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

У дочірньому компоненті `inject.get(ImagesFactory)` повертає фабрику, а `inject.get(Avatar).images` — готовий об’єкт `Images` для поточного розміру.

Гетер `images` читає лише `props.compact`. Коли змінюється `props.id`, змінюється URL-адреса аватара, а [кеш гетера](computed.md#when-the-cache-is-shared) `images` залишається актуальним. Щоб зберегти результат і підписки між незалежними читаннями, увімкніть [`keepAlive`](computed.md#keep-a-result-between-independent-reads).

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

Два екземпляри `App` з одного виклику `createApp` мають різні кошики `Cart` і спільний сеанс `Session`. Коли один `App` демонтується, xmob [автоматично звільнить його кошик](di.md#release-services). Другий `App` і далі використовуватиме спільний сеанс.

Спільний інжектор `root` належить застосунку. Коли застосунок завершить роботу, викличте `destroy` з результату `createApp`, щоб [закрити `root`](api/create-injector.md#injector-methods) й звільнити `Session`.

Виклики `createApp('/api')` і `createApp('/test')` створюють два окремі кореневі інжектори. Кожен має власне значення `API_URL` і свій `Session`. Для [SSR](ssr.md#per-request-state) створюйте окремий кореневий інжектор на кожен запит.

## Коли починати й припиняти підписки {#startup-and-cleanup}

React і Solid можуть кілька разів починати рендеринг до монтування компонента. Конструктор моделі має підтримувати повторний виклик. Підписки xmob із конструктора почнуть працювати лише під час монтування в браузері. Для роботи з браузерними API додайте в модель метод [`onMount(signal)`](api/component.md#lifetime) і поверніть із нього функцію очищення.

Якщо адреса запиту залежить від `props.id`, використовуйте [`autorun` з очищенням](reactions.md#restart-work-when-inputs-change). Коли `id` зміниться, можна скасувати попередній запит і запустити новий, зберігши модель.

Докладніше про таймери й виклики `fetch`, якими керує xmob, читайте в розділі [про серверний рендеринг](ssr.md). Модель можна [перевірити в тесті](testing.md) без рендерингу JSX.
