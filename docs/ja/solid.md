# Solid

Solid 1.9 では `@xmob/core`、`@xmob/solid`、`@xmob/vite-plugin` を[インストール](getting-started.md#solid)します。Vite の設定には `solid()` と一緒に `xmob()` を追加します。xmob プラグインは JSX モジュールの実行前に追跡を設定します。

## JSX での監視対象の値の読み取り {#keep-reads-inside-reactive-expressions}

```tsx
import { observable } from '@xmob/core';

export function FileCount() {
  const files = observable.array(['index.ts']);
  return <button onClick={() => files.push('test.ts')}>{files.length} files</button>;
}
```

Solid はマウント時にコンポーネントの本体を一度だけ実行します。`FileCount` ごとに専用の配列 `files` が作られます。最初にボタンを押すと `test.ts` が追加され、カウンターが 1 から 2 に変わります。更新されるのは配列を読む JSX 式だけです。

コンポーネント本体で `const total = files.length` と書くと、`total` には初期値が残ります。JSX で `files.length` を直接読むか、`const total = () => files.length` と定義して JSX で `total()` を呼びます。

`obs` は非推奨で、`mobx-solid` との互換性のために残されています。`xmob()` を使う場合は JSX 内でフィールドを直接読み取ります。計算結果をキャッシュするには [`createMemo`](#combine-solid-signals-with-xmob) を使います。プラグインを使わない場合は、リアクティブな計算を作る前に `@xmob/solid` の `enableObservableTracking()` を呼びます。

## Solid のシグナルで xmob の配列を絞り込む {#combine-solid-signals-with-xmob}

```tsx
import { observable } from '@xmob/core';
import { createMemo, createSignal } from 'solid-js';

export function FileSearch() {
  const files = observable.array(['index.ts', 'test.ts']);
  const [query, setQuery] = createSignal('');
  const matches = createMemo(() => files.filter((file) => file.includes(query())));

  return (
    <section>
      <input aria-label="Filter" onInput={(event) => setQuery(event.currentTarget.value)} />
      <button onClick={() => files.push('model.ts')}>Add model</button>
      <output>{matches().join(', ')}</output>
    </section>
  );
}
```

検索欄に `model` と入力すると一覧が空になります。**Add model** を押すと `model.ts` が表示されます。

xmob のリアクションは Solid のシグナルを追跡しません。ここでは `createMemo` を使って、シグナル `query` と配列 `files` のどちらが変わっても `matches` を再計算します。

## モデルを保持するか作り直すか {#component-lifetime}

[コンポーネントのモデル](models.md)は Solid の所有者が存在する間保持され、props が変わっても同じインスタンスを使います。ID の変更時に作り直すには、コンポーネントを `<Show keyed when={id()}>` で囲み、子に関数を渡します。

ネストした関数では [`const model = inject.get(Model)`](models.md#inject-a-parent-model) を一度実行し、JSX 内でモデルのフィールドを読み取れます。

## サーバーで生成した HTML に Solid を接続する {#hydrate-server-html}

サーバーのエントリーポイントは Solid SSR でビルドし、クライアント側のビルドではハイドレーションを有効にします。初期 props は両側でそろえます。フレームワークがハイドレーションを処理する場合は、通常の起動コードを使ってください。

```tsx
import { component } from '@xmob/core';
import { hydrate, renderToString } from 'solid-js/web';

class Header {
  constructor(readonly props: { project: string }) {}
}

const Page = component(Header, (header) => <h1>{header.props.project}</h1>);

export function renderPage(project: string) {
  return renderToString(() => <Page project={project} />);
}

export function attachPage(container: HTMLElement, project: string) {
  return hydrate(() => <Page project={project} />, container);
}
```

サーバーで `renderPage(project)` を呼びます。ブラウザーでは生成した HTML を含むコンテナーと同じプロジェクト名を `attachPage(container, project)` に渡します。[モデルの購読](ssr.md)はブラウザーでマウントした後に始まります。`attachPage` の戻り値の関数を保存し、ルートを削除するときに呼びます。

[実例](examples.md) · [Solid のエントリーポイント](../examples/solid/main.tsx)
