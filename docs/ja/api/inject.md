# inject

`inject(token, options?)` は[現在のインジェクター](create-injector.md)から順に、最も近いプロバイダーを探します。`@xmob/core` または `@xmob/core/di` からインポートします。

次の例ではページ側でアプリの言語を上書きしています。`inject(Locale)` はページの `fr` を返します。`skipSelf: true` を指定するとページを飛ばしてルートの `en` を取得します。

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Locale = new InjectionToken<string>('locale');
const root = createInjector([{ provide: Locale, useValue: 'en' }]);
const page = root.createChild([{ provide: Locale, useValue: 'fr' }]);

page.run(() => {
  console.log(inject(Locale)); // fr
  console.log(inject(Locale, { skipSelf: true })); // en
});
root.destroy();
```

## プロバイダーの検索範囲 {#parameters-and-return-value}

`Token<T>` にはクラス、型付きトークン、共有シンボルを使えます。既定では `inject` の戻り値は `T` で、`InjectOptions` の 3 つのフラグはすべて `false` です。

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

`inject` はモデルやサービスのフィールドの初期化時、コンストラクター内、または[ネストした JSX コンポーネント](/ja/models.md#inject-a-parent-model)で呼びます。サービスは `await` の前に取得します。後から必要になった場合は、インジェクターが有効なうちに `injector.get(token)` を呼びます。
