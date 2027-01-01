# React

React 18 または 19 では `@xmob/core` と `@xmob/react` をアプリに[インストール](getting-started.md#react)し、Vite に `@xmob/vite-plugin` を追加します。コードでは `@xmob/core` からインポートします。JSX のビルド時にプラグインが React アダプターのインポートを追加します。

## レンダリング中の読み取りの追跡 {#read-a-store-during-render}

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

最初にボタンには `index.ts` と表示されます。押すと `shift()` がこのファイルを一覧から削除し、表示が `test.ts` に変わります。もう一度押すと `All done` と表示され、ボタンが無効になります。

`NextFile` はレンダリング時に `review.files[0]` と `review.files.length` を読むので、props が同じでも配列が変わると再レンダリングされます。イベントハンドラー内でしか読まない値は購読しません。

ブラウザーではすべての `NextFile` がモジュールで定義したストアを共有します。SSR では[リクエストごとにストアを作成](ssr.md#per-request-state)します。

## モデルのライフサイクルとコンポーネントのキー {#keep-local-state}

レンダリングのたびにストアを作ると入力した文章が消えてしまいます。下書きを保持するにはモジュールのトップレベルで[コンポーネントのモデル](models.md)を定義して `component` に渡します。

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

`key` が変わると React は `Editor` を再マウントし、新しい `Draft` を作ります。props だけが変わる場合は画面の描画前に既存の `draft.props`を更新します。Fast Refresh でもモデルが置き換わる場合があります。

子コンポーネントは [`inject.get(Draft)`](models.md#inject-a-parent-model) で最も近い `Draft` を取得できます。JSX で `draft.text.get()` を読むと子が変更を購読します。

## observer で関数をラップする場合 {#explicit-tracking}

Vite プラグインは `memo` や `forwardRef` でラップしたものを含むほとんどの同期 JSX コンポーネントを認識します。`FileCount` は文字列を返すため、[`observer`](api/observer.md) を明示的に使います。

```tsx
import { observable, observer } from '@xmob/core';

const count = observable.box(0);
export const FileCount = observer(() => String(count.get()));
```

`count` が変わると React が `FileCount` を再び呼びます。サードパーティのウィジェットがレンダリング後にコールバックを呼ぶ場合は、監視対象の読み取りを独立した JSX コンポーネントに移し、コールバックからそのコンポーネントを返します。

## Strict Mode とサーバーサイドレンダリング {#strict-mode-and-server-rendering}

React はレンダリングを途中で破棄してやり直すことがあります。モデルのコンストラクターは試行ごとに呼ばれますが、購読が始まるのはブラウザーでのマウント後です。ブラウザー API の利用には [`onMount`](api/component.md#lifetime) を使います。一部の[コンストラクター内の呼び出し](ssr.md#automatic-requests-and-timers)は Vite プラグインがマウントまで延期します。

[実例](examples.md) · [React のエントリーポイント](../examples/react/main.tsx)

[10,000 行の編集で MobX 7 と xmob を比較する](examples.md#react-table)。
