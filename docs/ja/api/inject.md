# inject

## モデルの作成とサービスの共有 {#models}

| 呼び出し                                      | 戻り値                                              |
| --------------------------------------------- | --------------------------------------------------- |
| `inject(Cart)`                                | 毎回新しいカート                                    |
| `inject(Product, { id })`                     | 指定した引数をコンストラクターに渡して作成した商品  |
| `inject.singleton(Session)`                   | アプリのルートインジェクターごとに 1 つのセッション |
| `inject.scoped(Cart)`                         | 現在のインジェクターごとに 1 つのカート             |
| `inject.factory(Product)`                     | 商品を作成する同期ファクトリー                      |
| `inject.lazy(() => import('./product-form'))` | フォームを作成する非同期ファクトリー                |
| `inject.get(token, options?)`                 | 最も近い登録済みの値                                |
| `inject.optional(token, options?)`            | 最も近い値。トークンが見つからなければ `null`       |

`inject(Class, ...args)` はインスタンス自体を返します。各インスタンスは専用の子インジェクターを持ち、`static providers`、購読、リクエストを管理します。親を破棄すると、残りのモデルもすべて解放されます。先に解放したい場合は `using` を使います。基底クラスは不要です。xmob が列挙不可の `Symbol.dispose` を追加するため、インスタンスは拡張可能である必要があります。

`scoped` と `singleton` は指定されたインジェクターの既存の登録を使います。登録がなければ、必須引数のないクラスを登録します。子モデルで `inject.get(Cart)` を呼ぶとページのカートを共有し、`inject.scoped(Cart)` を呼ぶと自分専用のカートが作成されます。SSR ではリクエストごとにルートを作成します。

## 必要なときに新しいフォームを読み込む {#lazy}

フィールドまたはコンストラクターでファクトリーを取得します。`factory` と `lazy` はインジェクターを記憶するため、イベントハンドラーや `await` の後でも呼び出せます。TypeScript はコンストラクターから引数と戻り値の型を推論します。

<<< ../../../examples/models/product-page.ts

初回の呼び出しでデフォルトエクスポートを読み込みます。名前付きエクスポートには `inject.lazy(() => import('./product-form').then(m => m.ProductForm))` を使います。同時に呼び出しても読み込みは 1 回で、それぞれに空のフォームが作成されます。読み込みに失敗した場合は再試行できます。読み込み中に所有者が破棄されると、各呼び出しは `AbortError` で終了し、モデルは作成されません。

ダイアログが閉じるまでフォームを維持するため、`using` のブロック内で `return await` を使います。ダイアログのプロバイダーにはモデルと中断シグナルが渡されます。

<<< ../../../examples/models/product-form.ts

<<< ../../../examples/models/dialog.ts

## プロバイダーの検索 {#lookup}

`inject.get(token, options?)` は[現在のインジェクター](create-injector.md)から順に、最も近いプロバイダーを探します。`@xmob/core` または `@xmob/core/di` からインポートします。

`inject.optional` は `self` と `skipSelf` に対応します。プロバイダーのエラーは呼び出し元に伝わり、登録済みの `undefined` はそのまま返されます。

次の例ではページ側でアプリの言語を上書きしています。`inject.get(Locale)` はページの `fr` を返します。`skipSelf: true` を指定するとページを飛ばしてルートの `en` を取得します。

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

`optional: true` でもアクティブなインジェクターが必要です。インジェクターがなければ [xmob 8](/ja/errors/8.md)、必須のプロバイダーが見つからなければ [xmob 11](/ja/errors/11.md)、プロバイダー間に循環依存があれば [xmob 10](/ja/errors/10.md) が発生します。

## InjectionToken と Injectable {#injectiontoken-and-injectable}

- `new InjectionToken<T>(description, { factory })` で型付きトークンに既定値を設定すると、初回使用時にルートがその値を作ります。プロバイダーの登録を必須にするには `factory` を含むオプションオブジェクトを省略します。説明はラベルなので、説明が同じでも 2 つのトークンは別物です。
- `InjectionToken.shared<T>(id)` は同じ ID に対して[独立したバンドル間で共通のシンボル](/ja/modules.md#independent-bundles)を返します。
- `@Injectable({ providedIn: 'root' })` はルートごとに最初の使用時にインスタンスを 1 つ作ります。より近いプロバイダーで上書きできます。

## inject を呼べるタイミング {#injection-context}

`getCurrentInjector()` は現在の `Injector` を返し、なければ `undefined` を返します。指定したインジェクターで `fn` を実行するには `runInInjectionContext(injector, fn)` または `injector.run(fn)` を使います。どちらも `fn` の結果を返し、同期呼び出しが終わると元のインジェクターに戻します。

[ネストした JSX コンポーネント](/ja/models.md#inject-a-parent-model)では `inject.get` を使います。新しいインスタンスはモデル内で作成するか、イベントハンドラーで保存済みのファクトリーを呼び出します。後から検索する場合はインジェクターが有効な間に `injector.get(token)` を呼びます。
