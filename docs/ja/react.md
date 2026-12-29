# React

React 18 または 19 では `@xmob/core` と `@xmob/react` をアプリに[インストール](getting-started.md#react)し、Vite に `@xmob/vite-plugin` を追加します。コードでは `@xmob/core` からインポートします。JSX のビルド時にプラグインが React アダプターのインポートを追加します。

## 次のファイルを表示するボタン {#read-a-store-during-render}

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

`NextFile` はレンダリング中に一覧の長さと先頭の項目を読み取ります。プラグインは両方を追跡します。クリックすると `index.ts` が削除され、ボタンの表示が `test.ts` に変わります。もう一度クリックすると **All done** と表示され、押せなくなります。

ストアはモジュールに定義しているので、ブラウザーでボタンを 2 つ表示すると同じ一覧を共有します。サーバーでユーザー固有のデータを扱う場合は[リクエストごとにストアを作ります](ssr.md#per-request-state)。

## 下書きをいつリセットするか {#keep-local-state}

React の関数コンポーネントの中で直接ストアを作ると、再レンダリングのたびに初期状態に戻ります。エディターの下書きを残すには、関数の外で[コンポーネントのモデル](models.md)を定義します。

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

`key={file}` を指定すると、別のファイルを開くたびに空の下書きで新しいエディターがマウントされます。`file` が変わってもテキストを残すには `key` を外します。React はブラウザーの描画前にモデルの既存の props オブジェクトを更新します。再マウントや Fast Refresh でモデルが入れ替わることはあります。

文字数カウンターなどの子コンポーネントは [`inject(Draft)`](models.md#inject-a-parent-model) で現在のエディターを取得できます。JSX で `draft.text.get()` を読み取れば、入力するたびに React がカウンターを更新します。

## observer で関数をラップする場合 {#explicit-tracking}

Vite プラグインは JSX を目印にコンポーネントを判別します。`FileCount` は文字列を返すため、[`observer`](api/observer.md) を明示的に使います。

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

プラグインは通常の同期 JSX コンポーネントを認識します。`memo` や `forwardRef` でラップしたものも対象です。ウィジェットが後から描画用コールバックを呼ぶ場合は、変更を追跡したい部分を独立したコンポーネントにします。

## Strict Mode とサーバーサイドレンダリング {#strict-mode-and-server-rendering}

React はレンダリングを途中で破棄してやり直すことがあります。モデルのコンストラクターは試行ごとに呼ばれ得ますが、購読が始まるのは React が結果を反映した後です。ブラウザーで行う処理は [`onMount` またはプラグインが管理するコンストラクター内の呼び出し](ssr.md#choose-when-code-runs)にまとめます。

[ファイル一覧を試す](examples.md)か、[React のエントリーポイント](../examples/react/main.tsx)を確認してください。

[10,000 行の編集で MobX 7 と xmob を比較する](examples.md#react-table)。
