# computed

`computed(read, options?)` は値を読み取るときに計算を行い、その中で使ったフィールドを追跡します。計算結果が変わると購読者に通知します。

売り切れかどうかを表示するだけなら、在庫が 2 個から 1 個になっても表示は変わりません。ここでは `autorun` が最初に `false` を 1 回出力し、在庫がゼロになったときに初めて `true` を出力します。

```ts
import { autorun, computed, observable } from '@xmob/core';

const stock = observable.box(2);
const soldOut = computed(() => stock.get() === 0);
const stop = autorun(() => console.log(soldOut.get())); // false

stock.set(1); // still false, no output
stock.set(0); // true
stop();
```

## 読み取り、書き込み、ゲッターへの適用 {#signatures-and-return-values}

- `computed(read, options?)` は読み取り専用の `IComputedValue<T>` を作ります。値を読むには `get(): T` を呼びます。
- `computed(read, { set, ...options })` でセッターを加えると、`get(): T` と `set(value: T): void` の両方を持つ `IWritableComputedValue<T>` が得られます。
- `computed(options)` はクラスのゲッターに使えるデコレーターまたはアノテーションを返します。

`read: () => T` は副作用のない同期関数にします。依存関係は実行のたびに収集されます。変更に応じてリクエストを送信したり、別のストアを更新したりするには [`reaction`](reaction.md) を使います。

## オプション {#options}

単独の計算値には `read` の後に `IComputedValueOptions<T>` を渡します。

| オプション  | 動作                                                                                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `equals`    | 既定では `Object.is` で `previous` と `next` を比較します。`true` を返すと以前の結果を保ち、通知を省きます。[`comparer`](comparer.md) も参照してください。 |
| `set`       | `set(value)` は[アクション](action.md)の中で計算に使う値を変更します。省略すると計算値は読み取り専用になります。                                           |
| `context`   | 単独で作成した計算値のゲッターとセッターが使う `this` を指定します。アロー関数は外側の `this` を使います。                                                 |
| `keepAlive` | `true` にすると、最後の購読者がいなくなった後もキャッシュした結果と依存先への購読を維持します。既定値は `false` です。                                     |
| `name`      | 計算に付ける任意の名前です。                                                                                                                               |

## 計算結果を再利用するタイミング {#cache-lifetime}

- 最初の `get()` が `read` を呼びます。入力が変わると、更新をまとめている途中でも次の `get()` で新しい結果を取得できます。
- 購読者がいる間は全員がキャッシュした結果を共有します。[アクション](action.md)や[トランザクション](transaction.md)の実行中もキャッシュは維持されます。
- 一番外側の一括更新が終わった時点で購読者がいなければ、後で読み取ったときに再計算することがあります。`keepAlive` を使うと外部の購読も続くことがあるので注意してください。[サーバーでのレンダリング中やモデルの有効化を待つ間](/ja/computed.md#keep-a-result-between-independent-reads)は一時キャッシュを使います。

## セッター経由で書き込む {#writable-values}

セッターは時間を分に戻します。`hours.set(1.5)` の後に保存されている値は `90` です。`hours` を読み取るときの計算式は変わりません。

```ts
import { computed, observable } from '@xmob/core';

const minutes = observable.box(30);
const hours = computed(() => minutes.get() / 60, {
  set: (value: number) => minutes.set(value * 60),
});

hours.set(1.5);
console.log(minutes.get(), hours.get()); // 90 1.5
```

ゲッターが自分自身を読み取ると [xmob 3](/ja/errors/3.md) が発生します。セッターのない計算値に書き込むと [xmob 4](/ja/errors/4.md) が発生します。

## computed.struct

クラスのゲッターに `computed` を指定するか、[`makeAutoObservable`](make-auto-observable.md) に自動判定させます。値はプロパティから直接読み取れます。

ゲッターが毎回新しいオブジェクトを作るなら `computed.struct`（別名 `computedStruct`）でネストした値まで比較できます。この例では `0` も `0.2` も丸めると `0` ピクセルになるので、2 つ目のオブジェクトでは更新が起きません。

```ts
import { autorun, computed, observable } from '@xmob/core';

class Cursor {
  @observable accessor x = 0;

  @computed.struct
  get pixel() {
    return { x: Math.round(this.x) };
  }
}

const cursor = new Cursor();
const stop = autorun(() => console.log(cursor.pixel.x)); // 0
cursor.x = 0.2; // another { x: 0 }, no output
cursor.x = 0.8; // 1
stop();
```

[標準デコレーター](/ja/stores.md#standard-decorators)では `@computed` や `@computed({ keepAlive: true })` と書けます。構造を比較するには、アノテーションの指定で `{ pixel: computed.struct }`、単独の計算では `{ equals: comparer.structural }` を使います。
