# コンポーネントのモデル {#component-models}

ローカルな状態はコンポーネントのモデルに保持します。複数のコンポーネントが [JSX から共通のストアを直接参照](react.md)できます。[Vite プラグイン](vite.md)が React または Solid のアダプターを読み込みます。

## マウントごとに 1 インスタンス {#one-instance-per-mount}

`component(Model, view)` はモジュールのトップレベルで一度だけ定義します。モデルのコンストラクターでコンポーネントが受け取る props が決まります。JSX を返す関数にはモデルのインスタンスが渡ります。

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

`Note` をマウントするたびに専用の `Editor` インスタンスが作られます。props を更新してもインスタンスとフィールドの値は維持されます。

- 以降の変更を反映するには JSX、ゲッター、`autorun` のコールバック内で `editor.props.title` を読み取ります。コンストラクターでコピーした文字列は初期値のままです。
- props の追跡は 1 階層だけです。xmob は prop の置き換えを検知します。ネストしたオブジェクトの内部の変更で更新するには、そのオブジェクト自体を監視可能にします。

## inject.get で親のモデルを取得する {#inject-a-parent-model}

[Vite で `xmob()` を有効にすると](vite.md#tracking-jsx)、`Clear` 内の `inject.get(Selection)` は最も近い `Panel` のモデルを返します。途中のコンポーネントに props で渡す必要はありません。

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

`Clear` をアンマウントしても `Selection` は残ります。イベントハンドラーの実行時には注入コンテキストがないため、レンダリング中にモデルを取得します。

子に独自の状態や購読が必要なら `component` で定義します。子のモデルでは[フィールドの初期化時に依存関係を解決](examples.md#file-review)できます。

## ファクトリーのライフサイクル {#choose-a-factory-lifetime}

同じファクトリーでも呼び出しごとに異なる引数を渡せます。キャッシュや設定を分けたい場合は、ファクトリーのインスタンスを分けます。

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

### コンポーネントごとのファクトリー {#one-factory-per-mount}

`Avatar` のインスタンスごとに専用の `ImagesFactory` が用意されます。フィールドの初期化時に `inject.scoped` でローカルファクトリーを登録して取得します。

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

子は `inject.get(ImagesFactory)` でファクトリーを取得するか、`inject.get(Avatar).images` で親の結果を再利用できます。

`images` が参照する props は `compact` だけなので、`props.id` を変更しても[ゲッターのキャッシュ](computed.md#when-the-cache-is-shared)は有効です。[`keepAlive`](computed.md#keep-a-result-between-independent-reads) は独立した読み取りの間も結果と購読を保持します。

ハイドレーション時に React がゲッターを何度も呼ぶことがあります。明示的に解放する必要があるオブジェクトはゲッター内で作らず、リクエストは[キャンセルできる場所](reactions.md#restart-work-when-inputs-change)で開始します。

### ファクトリーを共有する {#one-factory-per-root}

状態を持たないファクトリーはアプリ全体で共有できます。ローカルの登録が優先されないように、`Avatar` の `inject.scoped(ImagesFactory)` を `inject.get(ImagesFactory)` に置き換えます。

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

最上位のコンポーネントは既定でそれぞれ別のルートインジェクターを使います。`ImagesFactory` のインスタンスを共有するには、両方の `component` 呼び出しに `{ injector: root }` を渡すか、共通のモデルの下に配置します。

## 親インジェクターとローカルプロバイダー {#component-options}

[`component`](api/component.md#parameters-and-result) で明示的に指定した `injector` は親コンポーネントのインジェクターよりも優先されます。マウントのたびに xmob は子インジェクターを作成し、モデルの初期化前に指定されたローカルの `providers` を登録します。

<<< ../../examples/models/app.tsx

同じ `App` を 2 つマウントすると、`Cart` はそれぞれ別のインスタンスになり、`Session` は共有されます。一方の `App` をアンマウントすると、その `Cart` が解放されます。アプリの終了時に `destroy()` を呼ぶと `root` と `Session` が解放されます。

`createApp('/api')` と `createApp('/test')` は別々のルートインジェクターを作ります。それぞれに固有の `API_URL` と `Session` があります。[SSR](ssr.md#per-request-state) では、リクエストごとにルートインジェクターを作成してください。

## 購読の開始と解除 {#startup-and-cleanup}

React も Solid もレンダリング中にモデルを作成できます。コンストラクターは繰り返し実行しても問題ないようにします。そこで設定した購読はブラウザーでコンポーネントをマウントした時に始まります。ほかのブラウザー API を使う場合は `onMount(signal)` を実装し、終了処理を行う関数を返します。

prop の変更でモデルは入れ替わりません。prop に依存する処理だけをやり直すには[終了処理付きの `autorun`](reactions.md#restart-work-when-inputs-change) を使います。

xmob が管理するタイマーと `fetch` の呼び出しは [SSR ガイド](ssr.md)で説明します。JSX を描画せずに[モデルをテストする](testing.md)こともできます。
