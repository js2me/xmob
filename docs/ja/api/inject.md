# inject

[`inject` で作成したモデル](/ja/di.md#owned-models)は現在のインジェクターが管理します。インジェクターを破棄すると、各インスタンスとその購読やリクエストも解放されます。

## inject の呼び出し方 {#models}

| 呼び出し                                           | 戻り値                                                      |
| -------------------------------------------------- | ----------------------------------------------------------- |
| `inject(Cart)`                                     | 呼び出すたびに新しい `Cart` モデルのインスタンス            |
| `inject(Product, { id })`                          | 同じ `id` でも新しい `Product` インスタンス                 |
| `inject.singleton(Session)`                        | ルートインジェクターごとに 1 つの `Session` インスタンス    |
| `inject.scoped(Cart)`                              | 現在のインジェクター内で共有する 1 つの `Cart` インスタンス |
| `inject.factory(Product)`                          | 新しい `Product` インスタンスを作る同期ファクトリー         |
| `inject.lazy(() => import('./product-form'))`      | 新しい `ProductForm` インスタンスを作る非同期ファクトリー   |
| `inject.get(token, options?)`                      | `token` に対応する最も近いプロバイダーの値                  |
| `inject.optional(token, options?)`                 | `get` と同じ値。プロバイダーがなければ `null`               |
| `inject.token<string>('API_URL')`                  | `string` 型の値に対応する新しいキー                         |
| `inject.token.shared<string>(id)`                  | バンドルが異なっても同じ `id` で共有できるキー              |
| [`@inject.model({ injector, providers })`](#model) | モデルのローカルプロバイダーと親インジェクター              |

## モデルの遅延読み込み {#lazy}

ファクトリーの初回呼び出しでモジュールを読み込みます。同時に呼び出しても読み込みは 1 回で、呼び出しごとに別の `ProductForm` インスタンスを返します。

<<< ../../../examples/models/product-page.ts

`return await` により、`form.open()` が完了した時点で `using` がインスタンスを解放します。`await` を省くと、プロミスを返した時点で解放されます。

インポートが失敗すると、次の呼び出しで再試行します。読み込み中にインジェクターを破棄すると、待機中の呼び出しは `AbortError` で失敗し、コンストラクターは実行されません。

名前付きエクスポートには `inject.lazy(() => import('./product-form').then(m => m.ProductForm))` を使います。

::: details `ProductForm` と `showDialog` のコード

<<< ../../../examples/models/product-form.ts

<<< ../../../examples/models/dialog.ts

:::

## @inject.model {#model}

`ModelDependencies` の 2 つのフィールドはどちらも省略できます。`@inject.model()` は `@inject.model({})` と同じ意味です。設定が不要なクラスにはデコレーターも不要です。`@inject.model` の宣言時にアクティブなインジェクターは必要ありません。

```ts
import { inject } from '@xmob/core';

class Cart {}

@inject.model({ providers: [Cart] })
class Page {
  cart = inject.get(Cart);
}
```

`providers` に登録した依存先はフィールドの初期化時から使えます。`Page` のインスタンスごとに別の `Cart` が作られます。子コンポーネントは `inject.get(Cart)` で同じインスタンスを取得できます。

`injector` は `component` と `createModel` の[親インジェクター](/ja/models.md#component-options)を指定します。`inject` では現在のインジェクター、`inject.factory` と `inject.lazy` ではファクトリーを作成したときのインジェクターが親になります。どの方法でもローカルの `providers` が適用されます。

サブクラスでは、省略した設定は基底クラスから継承されます。`providers` を指定すると、基底クラスのリスト全体が置き換わります。

## プロバイダーの検索 {#lookup}

ローカルのプロバイダーが親のプロバイダーより優先されます。`skipSelf` を指定すると親インジェクターから検索します。

```ts
import { createInjector, inject } from '@xmob/core';

const Locale = inject.token<string>('locale');
const root = createInjector([{ provide: Locale, useValue: 'en' }]);
const page = root.createChild([{ provide: Locale, useValue: 'fr' }]);

page.run(() => {
  console.log(inject.get(Locale)); // fr
  console.log(inject.get(Locale, { skipSelf: true })); // en
});
root.destroy();
```

## プロバイダーの検索範囲 {#parameters-and-return-value}

`Token<T>` にはクラス、型付きトークン、共有シンボルを使えます。既定では `inject.get` の戻り値は `T` で、`InjectOptions` の 3 つのフラグはすべて `false` です。

| オプション | 動作                                                                            |
| ---------- | ------------------------------------------------------------------------------- |
| `optional` | 該当するプロバイダーがなければ `null` を返します。型は `T \| null` になります。 |
| `self`     | 検索を開始したインジェクターだけを調べます。                                    |
| `skipSelf` | 親から検索します。`self` も指定した場合はその親だけを調べます。                 |

`inject.optional` でも `self` と `skipSelf` を指定できます。プロバイダーが見つからない場合は [xmob 11](/ja/errors/11.md) の代わりに `null` を返します。登録済みの `undefined` はそのまま返します。プロバイダーのエラー、コンテキストの欠如（[xmob 8](/ja/errors/8.md)）、循環依存（[xmob 10](/ja/errors/10.md)）では引き続き例外が発生します。

## inject.token と Injectable {#injectiontoken-and-injectable}

キーはモジュールのトップレベルで一度だけ宣言します。`inject.token` にアクティブなインジェクターは不要です。同じ名前で 2 回呼び出すと別々のキーが作られます。

```ts
import { inject } from '@xmob/core';

export const API_URL = inject.token<string>('API_URL');

class Client {
  url = inject.get(API_URL);
}

@inject.model({ providers: [{ provide: API_URL, useValue: '/api' }] })
class Page {
  client = inject(Client);
}
```

`inject.token('API_URL', { factory: () => '/api' })` でプロバイダーがない場合の既定値を指定できます。TypeScript は型を `string` と推論します。各ルートインジェクターは初回の参照時にファクトリーを呼び出し、結果を保存します。

- `inject.token.shared<T>(id)` は同じ ID に対して[独立したバンドル間で共通のシンボル](/ja/modules.md#independent-bundles)を返します。
- `@Injectable({ providedIn: 'root' })` はルートごとに最初の使用時にインスタンスを 1 つ作ります。より近いプロバイダーで上書きできます。

## inject を呼べるタイミング {#injection-context}

`inject` は `@xmob/core` または `@xmob/core/di` からインポートできます。

[現在のインジェクター](create-injector.md)は同期呼び出し中だけ有効です。クリック時や `await` の後でモデルを作るには、フィールドかコンストラクターで `inject.factory` または `inject.lazy` の戻り値を保存します。TypeScript はクラスから引数と戻り値の型を推論します。後で検索する場合は、インジェクターを保存し、破棄される前に `injector.get(token)` を呼び出します。

[入れ子の JSX ビュー](/ja/models.md#inject-a-parent-model)ではレンダリング中に依存先を取得します。通常の TypeScript では、`injector.run(fn)` と `runInInjectionContext(injector, fn)` は `fn` から戻ると元のコンテキストを復元します。コンテキストの外では `getCurrentInjector()` は `undefined` を返します。

## クラスの要件 {#class-requirements}

- `inject(Class, ...args)` に基底クラスは不要です。xmob が列挙不可の `Symbol.dispose` を追加できるように、インスタンスは拡張可能にしてください。各インスタンスに専用の[プロバイダーと購読](/ja/di.md#owned-models)があります。
- `inject.scoped(Class, ...args)` はコンストラクターから引数の型を推論します。例えば `inject.scoped(Product, { id })` は現在のインジェクターに `Product` のインスタンスを 1 つ登録します。引数を使うのはローカルプロバイダーを新規登録する場合だけです。以降の呼び出しでは同じインスタンスを返し、登録済みのプロバイダーが優先されます。子孫のモデルは `inject.get(Product)` で同じインスタンスを取得できます。
- `inject.singleton(Class)` には引き続き必須引数のないクラスが必要です。[SSR](/ja/ssr.md#per-request-state) ではリクエストごとにルートを分けてください。
