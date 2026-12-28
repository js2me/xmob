# observable

`observable(value)` を使うとオブジェクトやコレクションの変更を追跡できます。プリミティブ値を渡すとボックスが返ります。次の注文では `autorun` が `price` と `quantity` を読むので、どちらを変更しても合計が更新されます。

```ts
import { autorun, observable } from '@xmob/core';

const order = observable({ price: 5, quantity: 2 });
const stop = autorun(() => {
  console.log(order.price * order.quantity);
}); // 10

order.quantity = 3; // 15
stop();
```

## 戻り値 {#signatures-and-return-values}

- `observable(record, annotations?, options?)` は入力と同じ TypeScript 型の新しい[監視可能なオブジェクト](#observable-object)を作ります。
- `observable(array, options?)` は `IObservableArray<T>` を返します。読み取り専用配列には [`observable.array`](observable-array.md) を直接使います。
- `observable(map, options?)` は `ObservableMap<K, V>` を返します。オブジェクトや反復可能なペアから作る場合は [`observable.map`](observable-map.md) を使います。
- `observable(set, options?)` は `ObservableSet<T>` を返します。任意のイテラブルから作るには [`observable.set`](observable-set.md) を使います。
- `observable(primitive, options?)` は `IObservableValue<T>` を返します。`get()` で読み、`set(value)` で書き込みます。任意の値をこのようにラップするには [`observable.box`](observable-box.md) を使います。

すでに監視可能な値やユーザー定義クラスのインスタンスはそのまま返ります。クラスのフィールドを追跡するにはコンストラクターで [`makeAutoObservable`](make-auto-observable.md) または [`makeObservable`](make-observable.md) を呼びます。

## observable.object

`observable.object(props, annotations?, options?)` は `observable({ ... })` と同じ動作です。どちらもオブジェクトを作り、監視可能なフィールド、[計算用ゲッター](computed.md)、[自動アクション](make-auto-observable.md#inference)、[flow](flow.md) を判定します。変更は返されたオブジェクトに加えます。元のオブジェクトへの書き込みは xmob が検知できません。

`order.discount` が存在する前に読むと、その追加を購読できます。キーの有無には `'discount' in order`、キー一覧の変更には `Object.keys(order)` を使います。キーがオブジェクトなら [`observable.map`](observable-map.md) を選びます。

## フィールドごとに追跡方法を選ぶ {#annotations}

プレーンオブジェクトでは、第 2 引数にフィールド名をキーとする `AnnotationsMap<T>` を渡します。

### observable.deep

`observable` と `observable.deep` はフィールドの置き換えを追跡し、内部のオブジェクト、配列、Map、Set を再帰的に変換します。`order.customer.name` を読む関数はそのパスを購読し、`order.customer.email` の変更には反応せずに済みます。自動判定したデータフィールドでは再帰的な変換が既定です。

### observable.ref

値をそのまま保持し、フィールドに別の値が入ったときに反応します。外部クライアントや丸ごと差し替えるスナップショットに適しています。すでに監視可能な値なら、そのフィールドを読むと購読が作られることがあります。

### observable.shallow

コンテナーを追跡し、中の項目は変換しません。例では `table.rows` の長さを追跡できます。配列内の行と選択中の行はどちらも元のオブジェクトを参照します。

```ts
import { isObservable, observable } from '@xmob/core';

const row = { id: 1 };
const table = observable(
  { rows: [row], selection: row },
  { rows: observable.shallow, selection: observable.ref },
);

console.log(isObservable(table.rows)); // true
console.log(table.rows[0] === row, table.selection === row); // true true
```

### observable.struct

代入時に xmob が[中身を比較し](comparer.md)、同じなら前の値を残します。新しい値も渡されたまま保存するので、保存後は変更せず、更新ごとに新しいスナップショットを代入します。

### フィールドの除外とデコレーター {#excluded-fields-and-decorators}

除外するメンバーには `false` を指定します。[標準デコレーター](/ja/stores.md#standard-decorators)なら `@observable accessor count = 0` と書きます。`observableDeep`、`observableRef`、`observableShallow`、`observableStruct` はデコレーターにもアノテーションのマップにも使えます。

## オプション {#options}

オブジェクトでは `observable(props, {}, { deep: false })` のようにアノテーションの後に `CreateObservableOptions` を渡します。コレクションと[ボックス](observable-box.md)では第 2 引数です。

| オプション | 動作                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| `deep`     | 既定は `true` です。コンテナー内の元の参照を保つには `false` にします。                                                   |
| `equals`   | フィールドやボックスの新旧の値を比較します。既定は `Object.is` です。コレクション内の項目の変更には独自の規則があります。 |
| `autoBind` | `true` にするとメソッドとジェネレーターを新しいオブジェクトにバインドします。既定は `false` です。                        |
| `name`     | [DevTools](/ja/devtools.md) での表示名です。                                                                              |

再帰的な変換には循環のないデータが必要です。ライブラリから受け取ったオブジェクトに循環参照がある場合は `observable.ref` のフィールドに保存します。監視対象のスナップショットは [`toJS`](to-js.md) で取得できます。
