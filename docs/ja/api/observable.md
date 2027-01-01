# observable

`observable(value)` は監視可能なオブジェクトやコレクションを作成します。数値などのプリミティブ値を渡すと `box` が返ります。この例では商品の単価や数量が変わると `autorun` が合計金額を再計算します。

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
- `observable(array, options?)` は `IObservableArray<T>` を返します。`readonly` の配列には [`observable.array`](observable-array.md) を直接使います。
- `observable(map, options?)` は `ObservableMap<K, V>` を返します。オブジェクトや反復可能なペアから作る場合は [`observable.map`](observable-map.md) を使います。
- `observable(set, options?)` は `ObservableSet<T>` を返します。任意のイテラブルから作るには [`observable.set`](observable-set.md) を使います。
- `observable(primitive, options?)` は `IObservableValue<T>` を返します。`get()` で読み、`set(value)` で書き込みます。任意の値をこのようにラップするには [`observable.box`](observable-box.md) を使います。

すでに監視可能な値やユーザー定義クラスのインスタンスはそのまま返ります。クラスのフィールドを追跡するにはコンストラクターで [`makeAutoObservable`](make-auto-observable.md) または [`makeObservable`](make-observable.md) を呼びます。

## observable.object

`observable.object(props, annotations?, options?)` は `observable({ ... })` と同じ動作です。どちらもオブジェクトを作り、監視可能なフィールド、[計算用ゲッター](computed.md)、[自動アクション](make-auto-observable.md#inference)、[`flow`](flow.md) を判定します。変更は返されたオブジェクトに加えます。元のオブジェクトへの書き込みは xmob が検知できません。

フィールド名が未定なら `const filters = observable<Record<string, string>>({})` で空のオブジェクトを作ります。[最初の代入前に `filters.owner` を読む](/ja/collections.md#dynamic-fields)リアクションは、フィールドの追加時に実行されます。`'owner' in filters` はキーの有無、`Object.keys(filters)` はキー一覧の変更を追跡します。キーがオブジェクトなら [`observable.map`](observable-map.md) を使います。

## フィールドごとに追跡方法を選ぶ {#annotations}

プレーンオブジェクトでは、第 2 引数にフィールド名をキーとする `AnnotationsMap<T>` を渡します。

### observable.deep

`observable` と `observable.deep` はフィールドの置き換えを追跡し、内部のオブジェクト、配列、Map、Set を再帰的に変換します。自動判定したデータフィールドでは再帰的な変換が既定です。

たとえば[ストア `review`](/ja/stores.md#start-with-a-plain-object) で `review.owner.name` だけを読むリアクションは、名前の変更や `owner` の置き換えで実行されます。`review.done` が変わっても実行されません。

### observable.ref

値をそのまま保持し、フィールドに別の値が入ったときに反応します。外部クライアントや丸ごと差し替えるスナップショットに適しています。すでに監視可能な値なら、そのフィールドを読むと購読が作られることがあります。

### observable.shallow

xmob はコレクションの置き換えと要素の増減を追跡し、要素への元の参照を保持します。この例の `table.rows` は監視可能な配列です。リアクションは行の追加を検出できますが、`row.id` が変わっても実行されません。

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
