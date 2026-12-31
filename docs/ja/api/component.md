# component

`component(Model, view)` は React または Solid のコンポーネントを定義します。モジュールのトップレベルで 1 回だけ呼びます。マウントした各コンポーネントに専用のモデルと[インジェクター](create-injector.md)が作られます。

```tsx
import { component, observable } from '@xmob/core';

class Counter {
  count = observable.box(0);

  constructor(readonly props: { label: string }) {}
}

export const Button = component(Counter, ({ props, count }) => (
  <button onClick={() => count.set(count.get() + 1)}>
    {props.label} {count.get()}
  </button>
));
```

[Vite で `xmob()` を有効にします](/ja/vite.md)。props の変更ではモデルのインスタンスが維持され、再マウントすると新しいインスタンスが作成されます。

## モデルとビューへのデータの渡し方 {#parameters-and-result}

- `Model: ModelType<P, M>` はクラスです。コンストラクターは props オブジェクトを受け取り、xmob はそのオブジェクトを直接更新します。トップレベルのプロパティの変更を追跡するには、JSX または[計算用ゲッター](computed.md)でその値を読み取ります。
- `view(model)` が受け取るのは `M` のインスタンスです。コンポーネントはコンストラクターと同じ props `P` を受け取り、`view` が返す内容を表示します。
- 省略可能な第 3 引数 `ComponentOptions<P>` には `injector` (親インジェクター)、`providers` (モデルの初期化前に登録するローカルプロバイダー)、`fallback` (マウント前のプレースホルダー) を指定できます。[モデルのスコープ設定](/ja/models.md#component-options)を参照してください。

## ブラウザーでのマウントまで表示する内容 {#fallback}

既定ではモデルのコンストラクターはサーバーでも実行されます。コンストラクターが `window` を参照する場合は `{ fallback: Loader }` を指定します。React と Solid はサーバーとハイドレーション時に `Loader` を表示し、ブラウザーでマウントした後にモデルを作成します。

<<< ../../../examples/models/viewport.tsx

`<Viewport id={42} />` の場合、`Loader` は `id={42}` を受け取ります。TypeScript は `ViewportModel` のコンストラクターから props の型を推論します。ビューに切り替わると、フレームワークは `Loader` をアンマウントします。

どちらのフレームワークでも `fallback: () => <Loader id={0} />`、文字列、または何も表示しない場合は `null` を指定できます。React では `fallback: <Loader id={0} />` のような JSX 要素も使えます。

## マウントとアンマウント {#lifetime}

子コンポーネントは[クラスを指定して親のモデルを取得](/ja/models.md#inject-a-parent-model)できます。マウント後に xmob は、定義されていれば `onMount(signal)` フック（`OnMount`）を呼びます。後処理用の関数か、その関数に解決される Promise を返します。アンマウント時に xmob はシグナルを中止し、モデルのインジェクターを破棄します。[SSR でコードが実行されるタイミング](/ja/ssr.md#choose-when-code-runs)も参照してください。

## 関連 API {#related-apis}

Vite による変換がないと `component` は [xmob 1](/ja/errors/1.md) を投げます。JSX なしでモデルを実行するには [`createModel`](create-model.md)、既存の React コンポーネントの読み取りを追跡するには [`observer`](observer.md) を使います。
