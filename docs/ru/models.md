# Модели компонентов {#component-models}

Черновик отдельной заметки храните в модели компонента. Общие данные компоненты могут [читать из хранилища прямо в JSX](react.md). Чтобы подключить адаптер React или Solid, настройте [плагин Vite](vite.md).

## Один экземпляр на каждое монтирование {#one-instance-per-mount}

Вызовите `component(Model, view)` один раз на уровне модуля. Параметр конструктора `Model` задаёт тип пропсов компонента. Функция `view` получает экземпляр модели и возвращает JSX.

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

У каждого экземпляра `Note` свой `Editor`. Если родитель изменит заголовок `title`, компонент покажет новый заголовок и сохранит набранный текст в `editor.draft`.

- Читайте `editor.props.title` в JSX, геттере или `autorun`. Если в конструкторе скопировать строку в отдельное поле, в нём останется исходный заголовок.
- xmob отслеживает замену пропса. Если вы передали объект и меняете его поле, xmob заметит изменение только у наблюдаемого поля.

## Как получить модель родителя через inject.get {#inject-a-parent-model}

С [плагином `xmob()` для Vite](vite.md#tracking-jsx) дочерний компонент `Clear` получает модель ближайшего `Panel` через `inject.get(Selection)`. Передавать её через пропсы промежуточных компонентов не нужно.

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

Получайте `selection` при рендеринге `Clear`. В обработчике клика используйте уже полученную модель, поскольку в этот момент текущий инжектор недоступен. Если убрать `Clear` со страницы, `Panel` сохранит список выбранных файлов.

Если дочернему компоненту нужны свои данные или подписки, создайте его через `component`. В его модели можно [получать зависимости при инициализации полей](examples.md#file-review).

## Время жизни фабрики {#choose-a-factory-lifetime}

Одна фабрика может создавать объекты `Images` для аватаров разных размеров. Отдельная фабрика нужна, если у компонента свой кеш или настройки.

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

### Отдельная фабрика для каждого компонента {#one-factory-per-mount}

У каждого `Avatar` свой экземпляр `ImagesFactory`. При инициализации поля `inject.scoped` регистрирует и возвращает локальную фабрику.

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

В дочернем компоненте `inject.get(ImagesFactory)` возвращает фабрику, а `inject.get(Avatar).images` — готовый объект `Images` для текущего размера.

Геттер `images` читает только `props.compact`. При смене `props.id` меняется URL аватара, но [кеш геттера](computed.md#when-the-cache-is-shared) `images` остаётся актуальным. Если результат и подписки нужно сохранять между независимыми чтениями, включите [`keepAlive`](computed.md#keep-a-result-between-independent-reads).

При гидратации React может вызвать геттер несколько раз. Не создавайте в нём объекты, которые нужно явно освобождать. Запросы запускайте [там, где их можно отменить](reactions.md#restart-work-when-inputs-change).

### Общая фабрика {#one-factory-per-root}

Фабрику без собственного состояния можно использовать во всём приложении. В `Avatar` замените `inject.scoped(ImagesFactory)` на `inject.get(ImagesFactory)`, чтобы локальная регистрация не скрывала общую.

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

Два компонента верхнего уровня по умолчанию получают разные корневые инжекторы. Чтобы они использовали один экземпляр `ImagesFactory`, передайте `{ injector: root }` в оба вызова `component` или разместите компоненты под общей моделью.

## Родительский инжектор и локальные провайдеры {#component-options}

В [`component`](api/component.md#parameters-and-result) явно указанный `injector` имеет приоритет над инжектором родительского компонента. При каждом монтировании xmob создаёт дочерний инжектор и регистрирует в нём переданные локальные `providers` ещё до инициализации модели.

<<< ../../examples/models/app.tsx

У двух экземпляров `App` из одного вызова `createApp` разные корзины `Cart` и общий сеанс `Session`. При размонтировании одного `App` xmob [автоматически освободит его корзину](di.md#release-services). Второй `App` продолжит пользоваться общим сеансом.

Общий инжектор `root` принадлежит приложению. Когда приложение завершит работу, вызовите `destroy` из результата `createApp`, чтобы [закрыть `root`](api/create-injector.md#injector-methods) и освободить `Session`.

Вызовы `createApp('/api')` и `createApp('/test')` создают два независимых корневых инжектора. У каждого своё значение `API_URL` и свой `Session`. При [SSR](ssr.md#per-request-state) создавайте отдельный корневой инжектор для каждого запроса.

## Когда запускать и останавливать подписки {#startup-and-cleanup}

React и Solid могут начать рендеринг несколько раз до монтирования компонента. Конструктор модели должен допускать повторный вызов. Подписки xmob из конструктора начнут работать только при монтировании в браузере. Для работы с браузерными API добавьте в модель метод [`onMount(signal)`](api/component.md#lifetime) и верните из него функцию очистки.

Если адрес запроса зависит от `props.id`, используйте [`autorun` с очисткой](reactions.md#restart-work-when-inputs-change). При смене `id` можно отменить предыдущий запрос и запустить новый, сохранив модель.

Подробнее о таймерах и вызовах `fetch`, которыми управляет xmob, читайте в разделе [о серверном рендеринге](ssr.md). Модель можно [проверить в тесте](testing.md) без рендеринга JSX.
