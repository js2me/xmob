# Модели компонентов {#component-models}

Локальное состояние храните в модели компонента. Несколько компонентов могут [читать общее хранилище прямо в JSX](react.md). Адаптер React или Solid подключает [плагин Vite](vite.md).

## Один экземпляр на каждое монтирование {#one-instance-per-mount}

Вызовите `component(Model, view)` один раз на уровне модуля. От конструктора модели зависит, какие пропсы принимает компонент. В функцию, которая возвращает JSX, xmob передаст экземпляр модели.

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

У каждого смонтированного `Note` свой экземпляр `Editor`. При обновлении пропсов экземпляр и значения его полей сохраняются.

- Чтобы видеть актуальный заголовок, читайте `editor.props.title` в JSX, в геттере или внутри `autorun`. Если скопировать строку в конструкторе, останется её начальное значение.
- xmob следит за заменой пропса. Если в нём лежит объект и вы меняете поле внутри, обновление произойдёт только у наблюдаемого объекта.

## Как получить модель родителя через inject.get {#inject-a-parent-model}

С [плагином `xmob()` для Vite](vite.md#tracking-jsx) вызов `inject.get(Selection)` в `Clear` вернёт модель ближайшего `Panel`. Передавать её через пропсы промежуточных компонентов не нужно.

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

При размонтировании `Clear` экземпляр `Selection` сохраняется. Получайте модель во время рендеринга. В обработчике события контекст инъекции уже недоступен.

Если дочернему компоненту нужны свои данные или подписки, создайте его через `component`. В его модели можно [получать зависимости при инициализации полей](examples.md#file-review).

## Время жизни фабрики {#choose-a-factory-lifetime}

Одной фабрике можно передавать разные аргументы. Отдельные экземпляры фабрики нужны для независимых кешей или настроек.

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

Дочерний компонент может получить фабрику через `inject.get(ImagesFactory)` или готовый результат родителя через `inject.get(Avatar).images`.

Изменение `props.id` не сбрасывает [кеш геттера](computed.md#when-the-cache-is-shared) `images`. Из пропсов он зависит только от `compact`. С [`keepAlive`](computed.md#keep-a-result-between-independent-reads) между независимыми чтениями сохраняются и результат, и подписки.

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

У двух смонтированных `App` будут разные экземпляры `Cart` и один общий `Session`. При размонтировании одного `App` освобождается его `Cart`. Вызовите `destroy()` при закрытии приложения, чтобы освободить `root` и `Session`.

Вызовы `createApp('/api')` и `createApp('/test')` создают два независимых корневых инжектора. У каждого своё значение `API_URL` и свой `Session`. При [SSR](ssr.md#per-request-state) создавайте отдельный корневой инжектор для каждого запроса.

## Когда запускать и останавливать подписки {#startup-and-cleanup}

React и Solid могут создавать модели во время рендеринга. Конструктор должен допускать повторный вызов. Подписки, которые вы в нём объявите, запустятся при монтировании в браузере. Для работы с другими браузерными API добавьте `onMount(signal)` и верните из него функцию очистки.

При изменении пропса модель остаётся прежней. Если от пропса зависит ресурс, используйте [`autorun` с очисткой](reactions.md#restart-work-when-inputs-change). Тогда перезапустится только связанная с этим ресурсом работа.

В разделе [о серверном рендеринге](ssr.md) разобрано, какими таймерами и вызовами `fetch` управляет xmob. Саму модель можно [проверить в тесте](testing.md) без рендеринга JSX.
