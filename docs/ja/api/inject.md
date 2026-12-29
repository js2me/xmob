# inject

[`inject` で作成したモデル](/ja/di.md#owned-models)は現在のインジェクターが管理します。インジェクターを破棄すると、各インスタンスとその購読やリクエストも解放されます。

## inject の呼び出し方 {#models}

| 呼び出し                                      | 戻り値                                                      |
| --------------------------------------------- | ----------------------------------------------------------- |
| `inject(Cart)`                                | 呼び出すたびに新しい `Cart` モデルのインスタンス            |
| `inject(Product, { id })`                     | 同じ `id` でも新しい `Product` インスタンス                 |
| `inject.singleton(Session)`                   | ルートインジェクターごとに 1 つの `Session` インスタンス    |
| `inject.scoped(Cart)`                         | 現在のインジェクター内で共有する 1 つの `Cart` インスタンス |
| `inject.factory(Product)`                     | 新しい `Product` インスタンスを作る同期ファクトリー         |
| `inject.lazy(() => import('./product-form'))` | 新しい `ProductForm` インスタンスを作る非同期ファクトリー   |
| `inject.get(token, options?)`                 | `token` に対応する最も近いプロバイダーの値                  |
| `inject.optional(token, options?)`            | `get` と同じ値。プロバイダーがなければ `null`               |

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

## プロバイダーの検索 {#lookup}

ローカルのプロバイダーが親のプロバイダーより優先されます。`skipSelf` を指定すると親インジェクターから検索します。

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Locale = new InjectionToken<string>('locale');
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

## InjectionToken と Injectable {#injectiontoken-and-injectable}

- `new InjectionToken<T>(description, { factory })` で型付きトークンに既定値を設定すると、初回使用時にルートがその値を作ります。プロバイダーの登録を必須にするには `factory` を含むオプションオブジェクトを省略します。説明はラベルなので、説明が同じでも 2 つのトークンは別物です。
- `InjectionToken.shared<T>(id)` は同じ ID に対して[独立したバンドル間で共通のシンボル](/ja/modules.md#independent-bundles)を返します。
- `@Injectable({ providedIn: 'root' })` はルートごとに最初の使用時にインスタンスを 1 つ作ります。より近いプロバイダーで上書きできます。

## inject を呼べるタイミング {#injection-context}

`inject` は `@xmob/core` または `@xmob/core/di` からインポートできます。

[現在のインジェクター](create-injector.md)は同期呼び出し中だけ有効です。クリック時や `await` の後でモデルを作るには、フィールドかコンストラクターで `inject.factory` または `inject.lazy` の戻り値を保存します。TypeScript はクラスから引数と戻り値の型を推論します。後で検索する場合は、インジェクターを保存し、破棄される前に `injector.get(token)` を呼び出します。

[入れ子の JSX ビュー](/ja/models.md#inject-a-parent-model)ではレンダリング中に依存先を取得します。通常の TypeScript では、`injector.run(fn)` と `runInInjectionContext(injector, fn)` は `fn` から戻ると元のコンテキストを復元します。コンテキストの外では `getCurrentInjector()` は `undefined` を返します。

## クラスの要件 {#class-requirements}

- `inject(Class, ...args)` に基底クラスは不要です。xmob が列挙不可の `Symbol.dispose` を追加できるように、インスタンスは拡張可能にしてください。各インスタンスに専用の[プロバイダーと購読](/ja/di.md#owned-models)があります。
- `scoped` と `singleton` には必須引数のないクラスが必要です。選んだインジェクターに登録済みのプロバイダーがあれば優先されます。[SSR](/ja/ssr.md#per-request-state) ではリクエストごとにルートを分けてください。
