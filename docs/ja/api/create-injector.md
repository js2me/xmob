# createInjector

`createInjector(providers?, parent?)` は新しい `Injector` を返します。親のサービスを利用するには `parent` を渡します。省略すると独立したルートインジェクターを作成します。

```ts
import { createInjector, Injector, inject } from '@xmob/core';

class Session {
  lifetime = inject.get(Injector);
}

const root = createInjector([Session]);
const tab = root.createChild();
const session = tab.get(Session);
console.log(session === root.get(Session)); // true

tab.destroy();
console.log(session.lifetime.destroyed); // false
root.destroy();
console.log(session.lifetime.destroyed); // true
```

`tab.get(Session)` と `root.get(Session)` は同じインスタンスを返します。登録先は `root` なので、`tab.destroy()` の後も利用できます。

## サービスを登録する {#providers}

`readonly Provider[]` でプロバイダーを指定します。登録先のインジェクターが最初の要求時にサービスを作成し、終了時まで保持します。子は同じ `Token<T>` に対して独自のプロバイダーを登録できます。

| 登録方法                                                 | 結果                                                                        |
| -------------------------------------------------------- | --------------------------------------------------------------------------- |
| `Service` または `{ provide: Token, useClass: Service }` | 登録先のインジェクターで `Type<T>` のコンストラクターを引数なしで呼びます。 |
| `{ provide: Token, useFactory: fn }`                     | そのインジェクターで `fn()` を呼び、結果をキャッシュします。                |
| `{ provide: Token, useValue: value }`                    | 渡した `value` をそのまま返します。後処理は自分で行います。                 |
| `{ provide: Token, useExisting: Other }`                 | `Token` で `Other` と同じインスタンスを取得できます。                       |

最初の検索までに登録を済ませてください。その後にプロバイダーを差し替えようとすると [xmob 9](/ja/errors/9.md) が発生します。

## インジェクターのメソッド {#injector-methods}

- `get(token, options?)` はサービスを検索します。[`inject.get` と同じオプション](inject.md#parameters-and-return-value)を指定できます。
- `run(fn)` は `fn` が同期的に実行されている間、このインジェクターを現在のインジェクターに設定し、`fn` の結果を返します。
- `provide(providers)` はこのインジェクターにプロバイダーを追加します。
- `createChild(providers?)` は独自の登録を持つ子インジェクターを作ります。
- `destroy()` はインジェクターを破棄します。繰り返し呼んでも安全です。破棄後に `get` を呼ぶと [xmob 7](/ja/errors/7.md) が発生します。`[Symbol.dispose]()` も `destroy()` を呼びます。

## サービスを終了する {#lifetime}

インジェクターの破棄時にリクエストを中止するには、`AbortSignal` 型の `inject.get(Injector).signal` を `fetch` に渡します。キャンセルの通知と同時に `destroyed` が `true` になります。

`onDestroy(fn)` で後処理の関数を登録します。戻り値の関数を呼ぶと `fn` の登録を解除できます。すでに終了処理が始まっていれば `onDestroy` はすぐに `fn` を実行します。

インジェクターはキャンセルを通知して子インジェクターを破棄し、自身の後処理を登録と逆の順序で実行します。途中で例外が発生しても残りの処理を実行し、集めたエラーを `AggregateError` にまとめて投げます。

クラスやファクトリーから作成するサービスでは、同期的な後処理を `[Symbol.dispose]()` または `ngOnDestroy()` に実装します。手動で解除する設定にしない限り、インジェクターが[購読も停止します](/ja/di.md#release-services)。
