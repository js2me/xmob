# Модели компонентов {#component-models}

В приложении для заметок можно открыть несколько редакторов. У каждого свой черновик, а профиль пользователя у всех один. Черновик удобно хранить в модели компонента. Данные профиля можно [читать из общего хранилища прямо в JSX](react.md). Адаптер для React или Solid подключит [плагин Vite](vite.md).

## Отдельный черновик для каждого редактора {#one-instance-per-mount}

Вызовите `component(Model, view, options?)` один раз на уровне модуля. От конструктора модели зависит, какие пропсы принимает компонент. В функцию, которая возвращает JSX, xmob передаст экземпляр модели.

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

Выведите `<Note title="Review" />` дважды. Наберите текст в первом редакторе. Второй останется пустым. Если родитель изменит заголовок первого редактора, подпись над полем обновится, а черновик сохранится.

- Чтобы видеть актуальный заголовок, читайте `editor.props.title` в JSX, в геттере или внутри `autorun`. Если скопировать строку в конструкторе, останется её начальное значение.
- xmob следит за заменой пропса. Если в нём лежит объект и вы меняете поле внутри, обновление произойдёт только у наблюдаемого объекта.

## Как получить модель родителя через inject.get {#inject-a-parent-model}

Если на странице две панели, кнопка «Снять выделение» должна действовать только в своей панели. С [плагином `xmob()` для Vite](vite.md#tracking-jsx) кнопку можно вложить на любую глубину и не передавать модель через промежуточные компоненты.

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

Если скрыть кнопку, выделение сохранится. Получите модель при рендеринге, чтобы воспользоваться ею в обработчике клика, когда контекст инжектора уже недоступен.

Если у дочернего компонента есть свои данные или подписки, создайте его через `component`. Тогда в модели можно объявить поле `selection = inject.get(Selection)`. В [примере с проверкой файлов](examples.md#file-review) счётчик обращается к родительской модели, а строки — к сервису списка.

## Когда компонентам нужна общая фабрика {#choose-a-factory-lifetime}

Аватары могут быть разного размера даже с общей фабрикой. Где её зарегистрировать, зависит от того, хранит ли она данные конкретного аватара.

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

### Своя фабрика у каждого аватара {#one-factory-per-mount}

Локальный провайдер пригодится, если каждому аватару нужны свои настройки или кеш. Он доступен уже при инициализации полей модели.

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

Дочерний компонент может вызвать `inject.get(ImagesFactory)` и выбрать любой размер. Если нужен размер текущего аватара, получите `const avatar = inject.get(Avatar)` и читайте `avatar.images` в JSX.

Отделите размер изображения от идентификатора аккаунта, чтобы при смене пользователя можно было использовать прежние настройки. Геттер [кеширует результат](computed.md#when-the-cache-is-shared) внутри действия или пока у него есть подписчики. С [`keepAlive`](computed.md#keep-a-result-between-independent-reads) между независимыми чтениями сохраняются и результат, и подписки на исходные данные.

При гидратации React может вызвать геттер несколько раз. Не создавайте в нём объекты, которые нужно явно освобождать. Запросы запускайте [там, где их можно отменить](reactions.md#restart-work-when-inputs-change).

### Общая фабрика {#one-factory-per-root}

Фабрику без собственного состояния можно использовать во всём приложении. Уберите `static providers` из `Avatar`, иначе локальный провайдер скроет общий.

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

Все модели с одним корневым инжектором получат одну фабрику. У двух независимых компонентов верхнего уровня по умолчанию разные корни. Чтобы сделать корень общим, передайте им один `injector` или поместите их под общую модель. Локальный провайдер переопределит фабрику для своей ветки. На сервере [создавайте отдельный корень для каждого запроса](ssr.md#per-request-state).

## Параметры компонента {#component-options}

| Параметр    | Что передать                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `providers` | Дополнительные [провайдеры](di.md#register-providers). При совпадении токенов приоритет у этого списка.                        |
| `injector`  | Родительский инжектор, например инжектор запроса или модуля. Уничтожает его тот, кто создал.                                   |
| `fallback`  | В React это содержимое для показа, пока модель ждёт запуска в браузере. Если нужен полный HTML с сервера, пропустите параметр. |

## Когда запускать и останавливать подписки {#startup-and-cleanup}

React и Solid могут создавать модели во время рендеринга. Конструктор должен допускать повторный вызов. Подписки, которые вы в нём объявите, запустятся при монтировании в браузере. Для работы с другими браузерными API добавьте `onMount(signal)` и верните из него функцию очистки.

При изменении пропса модель остаётся прежней. Если от пропса зависит ресурс, используйте [`autorun` с очисткой](reactions.md#restart-work-when-inputs-change). Тогда перезапустится только связанная с этим ресурсом работа.

В разделе [о серверном рендеринге](ssr.md) разобрано, какими таймерами и вызовами `fetch` управляет xmob. Саму модель можно [проверить в тесте](testing.md) без рендеринга JSX.
