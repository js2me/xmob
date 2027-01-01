# component

`component(Model, view, options?)` は React または Solid のコンポーネントを返します。マウントするたびに xmob は専用のモデルと[インジェクター](create-injector.md)を作成します。アンマウント時には xmob が[自動で購読を停止し、ローカルサービスを解放します](/ja/di.md#release-services)。

[Vite で `xmob()` を有効にし](/ja/vite.md)、モジュールのトップレベルでコンポーネントを 1 回だけ定義します。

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

各 `Button` に専用のカウンターがあります。`label` を変更するとボタンの表示が変わり、`count` の値は保持されます。再マウントするとカウンターは 0 に戻ります。

## モデルとコンポーネントへのデータの渡し方 {#parameters-and-result}

- `Model` は `ModelType<P, M>` 型のクラスです。コンストラクターは `P` 型の props オブジェクトを受け取ります。親が新しい props を渡すと、xmob は同じオブジェクトのフィールドを更新します。
- `view(model)` は `M` 型のモデルのインスタンスを受け取り、コンポーネントの表示内容を返します。コンポーネントはコンストラクターと同じ props `P` を受け取ります。
- 第 3 引数 `ComponentOptions<P>` の `injector` と `providers` で[親インジェクターとローカルプロバイダーを指定できます](/ja/models.md#component-options)。マウント前に表示する内容は `fallback` に渡します。

props は JSX または[計算用ゲッター](computed.md)で読み取ります。xmob は各 prop の置き換えを追跡します。渡されたオブジェクトの内部の変更も追跡するには、そのオブジェクトを監視対象にします。

子コンポーネントは[クラスを指定して親のモデルを取得](/ja/models.md#inject-a-parent-model)できます。

## ブラウザーでのマウントまで表示する内容 {#fallback}

既定では xmob はサーバーでもモデルを作成します。作成時に `window` が必要な場合は `{ fallback: Loader }` を指定します。React と Solid はサーバーとハイドレーション時に `Loader` を表示し、ブラウザーでマウントした後にモデルを作成します。

<<< ../../../examples/models/viewport.tsx

`<Viewport id={42} />` の場合、`Loader` は同じ `id` を受け取り、`#42…` と表示します。マウント後は `Viewport` が代わりに番号とウィンドウの幅（ピクセル単位）を表示します。TypeScript は `ViewportModel` のコンストラクターから props の型を推論します。

どちらのフレームワークでも `fallback` には文字列や関数（例 `fallback: () => <Loader id={0} />`）を渡せます。何も表示しない場合は `fallback: null` を指定します。React では `fallback: <Loader id={0} />` のような JSX 要素も使えます。

## モデルの onMount メソッド {#lifetime}

ブラウザーでタイマーの開始、接続の確立、イベントの購読を行うには、モデルに `onMount` メソッドを追加します。xmob はコンポーネントのマウント時に 1 回だけこのメソッドを呼びます。props が変わっても再実行しません。サーバー上やレンダリングがキャンセルされた場合には呼びません。

この例の `onMount` は 1 秒ごとにカウンターを増やすタイマーを開始します。アンマウント時に xmob が `onMount` の返した関数を呼び、タイマーを停止します。

```tsx
import { component, observable, type OnMount } from '@xmob/core';

class Timer implements OnMount {
  ticks = observable.box(0);

  onMount() {
    const id = setInterval(() => this.ticks.set(this.ticks.get() + 1), 1000);
    return () => clearInterval(id);
  }
}

export const TickCount = component(Timer, (timer) => <output>{timer.ticks.get()}</output>);
```

`@xmob/core` の `OnMount` インターフェースを使うと、TypeScript でメソッドのシグネチャを検証できます。`implements OnMount` は省略できます。

```ts
interface OnMount {
  onMount(signal: AbortSignal): void | (() => void) | Promise<void | (() => void)>;
}
```

- **引数**　xmob はモデルのインジェクターのキャンセルシグナルを渡します。アンマウント時にはまずキャンセルを通知し、次に後処理の関数を呼びます。`signal` は `fetch` や [`addEventListener`](/ja/ssr.md#custom-startup-with-onmount) に渡せます。不要ならタイマーの例のように `onMount()` と宣言します。
- **戻り値**　後処理の関数を返すか、何も返さずに終了します。非同期メソッドの場合は同じ結果に解決される Promise を返せます。すでにアンマウントされていれば、xmob は受け取った関数をすぐに呼びます。
- **依存先**　最初の `await` の前に [`inject.get`](inject.md#injection-context) でサービスを取得します。`await` の後は、モデルを更新する前に `signal.aborted` を確認します。

コンポーネントを使わずに [`createModel`](create-model.md#parameters) でモデルを作成すると、既定では xmob がすぐに `onMount` を呼びます。`deferred: true` を指定すると、[モデルを有効化する](/ja/testing.md#test-preparation-and-activation)まで呼び出しを遅らせます。

## モデルやコンポーネントを実行するその他の方法 {#related-apis}

Vite プラグインがインポートを変換していない場合、`component` は [xmob 1](/ja/errors/1.md) を投げます。JSX なしでモデルを実行するには [`createModel`](create-model.md) を使います。既存の React コンポーネントで変更を追跡するには [`observer`](observer.md) でラップします。
