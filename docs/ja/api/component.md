# component

`component(Model, view, options?)` は React または Solid のコンポーネントを定義します。モジュールのトップレベルで 1 回だけ呼びます。マウントした各コンポーネントに専用のモデルと[インジェクター](create-injector.md)が作られます。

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

[Vite に `xmob()` を設定](/ja/vite.md)して `<Button label="Votes" />` を表示します。2 回押してからラベルを変えても、カウントは 2 のままです。もう 1 つボタンをマウントすると、そちらは 0 から始まります。

## モデルとビューへのデータの渡し方 {#parameters-and-result}

- `Model: ModelType<P, M>` はクラスです。コンストラクターは props オブジェクトを受け取り、xmob はそのオブジェクトを直接更新します。トップレベルのプロパティの変更を追跡するには、JSX または[計算用ゲッター](computed.md)でその値を読み取ります。
- `view(model)` が受け取るのは `M` のインスタンスです。コンポーネントはコンストラクターと同じ props `P` を受け取り、`view` が返す内容を表示します。
- サービスの指定やマウント時の動作の変更には `options: ComponentOptions` を使います。

| オプション  | 動作                                                                                                                         |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `providers` | `Model.providers` の後にローカルのプロバイダーを登録します。トークンを初めて検索するまでに最後に登録されたものが使われます。 |
| `injector`  | 指定した親インジェクターを使います。破棄するタイミングは呼び出し側で決めます。                                               |
| `fallback`  | React で代替表示を出し、クライアントでマウントするまでモデルの作成を待ちます。                                               |

## マウントとアンマウント {#lifetime}

子コンポーネントは[クラスを指定して親のモデルを取得](/ja/models.md#inject-a-parent-model)できます。マウント後に xmob は、定義されていれば `onMount(signal)` フック（`OnMount`）を呼びます。後処理用の関数か、その関数に解決される Promise を返します。アンマウント時に xmob はシグナルを中止し、モデルのインジェクターを破棄します。[SSR でコードが実行されるタイミング](/ja/ssr.md#choose-when-code-runs)も参照してください。

## 関連 API {#related-apis}

Vite による変換がないと `component` は [xmob 1](/ja/errors/1.md) を投げます。JSX なしでモデルを実行するには [`createModel`](create-model.md)、既存の React コンポーネントの読み取りを追跡するには [`observer`](observer.md) を使います。
