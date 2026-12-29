# コンポーネントのモデル {#component-models}

メモアプリでは複数のエディターを同時に開けます。下書きはエディターごとに必要ですが、ユーザープロフィールは共通です。下書きはコンポーネントのモデルに持たせ、プロフィールは [JSX でストアから直接読み取れます](react.md)。React と Solid はどちらも [Vite プラグイン](vite.md)でアダプターを読み込みます。

## エディターごとに下書きを持たせる {#one-instance-per-mount}

`component(Model, view, options?)` はモジュールのトップレベルで一度だけ定義します。モデルのコンストラクターでコンポーネントが受け取る props が決まります。JSX を返す関数にはモデルのインスタンスが渡ります。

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

`<Note title="Review" />` を 2 つ表示し、最初のエディターに入力してみてください。もう一方は空のままです。親が最初のエディターのタイトルを変更すると、ラベルが変わっても下書きは残ります。

- 以降の変更を反映するには JSX、ゲッター、`autorun` のコールバック内で `editor.props.title` を読み取ります。コンストラクターでコピーした文字列は初期値のままです。
- props の追跡は 1 階層だけです。xmob は prop の置き換えを検知します。ネストしたオブジェクトの内部の変更で更新するには、そのオブジェクト自体を監視可能にします。
- `title` は親が渡します。`draft` はエディターが持つので、入力するとモデルのフィールドが更新されます。

## inject.get で親のモデルを取得する {#inject-a-parent-model}

同じページにパネルが 2 つあるとき、**Clear selection** はどちらの選択を解除するのでしょうか。各 `Panel` は `Selection` クラスをキーに自分のモデルを登録します。[Vite で `xmob()` を有効にする](vite.md#tracking-jsx)と、内側の関数 `Clear` が `inject.get(Selection)` で最も近いパネルのモデルを取得できます。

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

`Clear` はパネルのインジェクターとそのプロバイダーとトークン を使います。ボタンを隠しても選択は残ります。レンダリング時にモデルを取得し、JSX でフィールドを読み、クリックハンドラーでも同じオブジェクトを使います。

子に専用の状態や終了処理が必要なら、子も `component` で定義します。子のモデルではフィールドの初期化時に `selection = inject.get(Selection)` と書けます。[ファイル確認の例](examples.md#file-review)では、カウンターは親モデルを読み取り、各行は一覧のサービスを使っています。

## ファクトリーを共有するかどうか {#choose-a-factory-lifetime}

アバターの URL はアカウント ID と画像サイズで決まります。URL を組み立てるのは `Images` クラスです。`ImagesFactory` は指定サイズの `Images` インスタンスを作ります。モデルがファクトリーを取得するコードは常に `inject.get(ImagesFactory)` です。2 つのアバターがファクトリーを共有するかどうかは登録先で決まります。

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

### アバターごとにファクトリーを作る {#one-factory-per-mount}

`ImagesFactory` を `Avatar.providers` に追加します。各 `Photo` は、モデルのフィールドを初期化する前にその登録を持つインジェクターを受け取ります。最初の `inject.get(ImagesFactory)` でファクトリーが作られます。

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

子は `inject.get(ImagesFactory)` で任意のサイズの画像を作れます。アバターと同じサイズを使うには `const avatar = inject.get(Avatar)` でモデルを取得し、JSX で `avatar.images` を読みます。

`id` を変えると URL が変わります。`compact` を変えると次の読み取りで新しい `Images` が作られます。それまではアクションの中や[ゲッターに購読者がいる間](computed.md#when-the-cache-is-shared)はキャッシュを再利用します。独立した読み取りの間も保持したい場合は [`@computed({ keepAlive: true })`](computed.md#keep-a-result-between-independent-reads) を使えますが、入力の購読も継続します。

ファクトリーはインジェクターが管理し、複数の `Images` が入れ替わっても残ります。React はハイドレーション中に `create()` を呼び、ゲッターを購読するときにもう一度呼ぶことがあります。`create()` では明示的な破棄が不要なオブジェクトを返します。リクエストは[キャンセルできる場所](reactions.md#restart-work-when-inputs-change)で開始します。

### ファクトリーを共有する {#one-factory-per-root}

`Avatar` から `static providers` を削除し、ファクトリーに `@Injectable({ providedIn: 'root' })` を追加します。フィールド、ゲッター、JSX はそのままです。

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

同じルートインジェクターを使うモデルはファクトリーを共有します。通常、最上位のコンポーネントにはそれぞれ別のルートがあります。共有するには両方に同じ `injector` を渡すか、共通のモデルの下で描画します。ローカルに登録したプロバイダーはその配下で優先されます。サーバーでは[リクエストごとにルートを作ってください](ssr.md#per-request-state)。

## コンポーネントのオプション {#component-options}

| オプション  | 指定する値                                                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `providers` | 追加の[プロバイダー](di.md#register-providers)。同じトークンがあればモデルの静的な登録を上書きします。                         |
| `injector`  | リクエストやモジュールなど、既存の親インジェクター。破棄は作成した側が行います。                                               |
| `fallback`  | React でブラウザーを必要とするモデルをクライアントで作るまで表示する内容。省略するとサーバーでコンポーネント全体を描画します。 |

## 購読の開始と解除 {#startup-and-cleanup}

React も Solid もレンダリング中にモデルを作成できます。コンストラクターは繰り返し実行しても問題ないようにします。そこで設定した購読はブラウザーでコンポーネントをマウントした時に始まります。ほかのブラウザー API を使う場合は `onMount(signal)` を実装し、終了処理を行う関数を返します。

prop の変更でモデルは入れ替わりません。prop に依存する処理だけをやり直すには[終了処理付きの `autorun`](reactions.md#restart-work-when-inputs-change) を使います。

xmob が管理するタイマーと `fetch` の呼び出しは [SSR ガイド](ssr.md)で説明します。JSX を描画せずに[モデルをテストする](testing.md)こともできます。
