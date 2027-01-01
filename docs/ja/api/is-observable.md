# isObservable

`isObservable(value: unknown): boolean` は監視可能なオブジェクト、コレクション、`box`、計算値、アトムに対して `true` を返します。

プリミティブ値からは、元のフィールドが監視対象かどうかを判定できません。`isObservableProp` にオブジェクトとキーを渡します。

```ts
import { isComputedProp, isObservable, isObservableProp, observable } from '@xmob/core';

const order = observable({
  price: 4,
  get cents() {
    return this.price * 100;
  },
});

console.log(isObservable(order)); // true
console.log(isObservable(order.price)); // false, the number 4
console.log(isObservableProp(order, 'price')); // true
console.log(isObservableProp(order, 'cents')); // true
console.log(isComputedProp(order, 'cents')); // true
```

`isObservable(order.price)` が調べるのは数値 `4` です。フィールド自体が監視対象かどうかは `isObservableProp(order, 'price')` でオブジェクトとキーを指定して調べます。

## 値を読み取らずにプロパティを調べる {#properties}

- `isObservableProp(target, key)` は監視対象のフィールドと計算ゲッターを判別します。
- `isComputedProp(target, key)` は計算ゲッターだけを判別します。

オブジェクトと `PropertyKey` を渡します。どちらの関数もプロパティがなければ `false` を返し、ゲッターは呼び出しません。フィールドのアトムを取得するには [`getAtom(target, key)`](create-atom.md#getatom) を使います。

[`ObservableMap`](observable-map.md) のキーの有無は `map.has(key)` で確認します。`isObservableProp(map, key)` の結果はそのキーの値が購読されているかどうかで変わるため、キーの存在確認には使えません。

## コンテナーの種類を判別する {#containers}

これらの関数は `unknown` を受け取ります。判定が成功すると TypeScript が値の型を絞り込みます。

| 判定関数             | 対象                                                                          |
| -------------------- | ----------------------------------------------------------------------------- |
| `isObservableObject` | [プレーンオブジェクト](observable.md#observable-object)とクラスで作ったストア |
| `isObservableArray`  | [配列](observable-array.md)                                                   |
| `isObservableMap`    | [Map](observable-map.md)                                                      |
| `isObservableSet`    | [Set](observable-set.md)                                                      |
| `isBoxedObservable`  | 書き込み可能な[ボックス](observable-box.md)                                   |
| `isComputed`         | 書き込み可能なものも含む[計算値](computed.md)                                 |

```ts
import { computed, isBoxedObservable, isComputed, observable } from '@xmob/core';

const count = observable.box(2);
const doubled = computed(() => count.get() * 2);

console.log(isBoxedObservable(count), isComputed(doubled)); // true true
console.log(isComputed(doubled.get())); // false, the number 4
```

## 関数を調べる {#functions}

`isAction(fn)` は明示的に指定した[アクション](action.md)と xmob が自動判定したアクションの両方を認識します。`isFlow(fn)` は [`flow` でラップされた関数](flow.md)かを調べます。どちらも関数そのものを受け取り、`boolean` を返します。

```ts
import { action, flow, isAction, isFlow } from '@xmob/core';

const save = action(() => 'saved');
const load = flow(function* () {
  yield Promise.resolve();
});

console.log(isAction(save), isFlow(load)); // true true
```

`catch` 内では [`isFlowCancellationError(error)`](flow.md#cancellation) で flow がキャンセルされたかどうかを判定できます。
