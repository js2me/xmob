# createInjector

`createInjector(providers?, parent?)` は `Injector` を返します。`parent` を省略すると独立したルートができます。インジェクターは各サービスが初めて使われるときにインスタンスを作り、自身が破棄されるまで保持します。

次の例では最初に `Session` を要求するのはタブですが、登録先はルートです。タブを閉じてもセッションは残り、ルートを閉じると終了します。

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

## サービスを登録する {#providers}

`readonly Provider[]` を渡します。プロバイダーが作るインスタンスは、そのプロバイダーを登録したインジェクターに属します。子は同じ `Token<T>` に対して独自のプロバイダーを登録できます。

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
- `provide(providers)` はこのインジェクターにプロバイダーを追加します。`createChild(providers?)` は独自の登録を持つ子インジェクターを作ります。
- `destroy()` はインジェクターを一度だけ破棄します。その後に検索すると [xmob 7](/ja/errors/7.md) が発生します。`Symbol.dispose` も `destroy()` を呼びます。

## signal · onDestroy {#lifetime}

サービスがいつ処理を止めるべきかを知るには `inject.get(Injector)` を呼びます。終了処理が始まると `signal`（`AbortSignal`）が発火し、`destroyed` が `true` になります。

`onDestroy(fn)` で後処理の関数を登録します。戻り値の関数を呼ぶと `fn` の登録を解除できます。すでに終了処理が始まっていれば `onDestroy` はすぐに `fn` を実行します。

インジェクターはまず子を閉じ、後処理を登録と逆の順序で実行します。クラスやファクトリーから作るサービスには `[Symbol.dispose]()` または `ngOnDestroy()` を実装できます。手動で後処理する設定にしない限り、インジェクターは[購読](autorun.md)も停止します。
