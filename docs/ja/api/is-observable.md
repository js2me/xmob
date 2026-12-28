# isObservable

`isObservable(value: unknown): boolean` は監視可能なオブジェクト、コレクション、ボックス、計算値、アトムを判別します。

フィールドとその現在値は区別して考えます。`isObservable(order.price)` が調べるのは数値の `4` です。価格のフィールドが追跡対象かを調べるには、`isObservableProp` にオブジェクトとフィールド名を渡します。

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

## 値を読み取らずにプロパティを調べる {#properties}

- `isObservableProp(target, key)` は値を保持するフィールド `price` と計算用ゲッター `cents` の両方で `true` を返します。
- `isComputedProp(target, key)` が `true` を返すのは計算用ゲッター `cents` だけです。

オブジェクトと `PropertyKey` を渡します。どちらの関数もプロパティがなければ `false` を返し、ゲッターは呼び出しません。フィールドのアトムを取得するには [`getAtom(target, key)`](create-atom.md#getatom) を使います。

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

`isAction(fn)` または `isFlow(fn)` に関数そのものを渡します。前者は明示的に指定した[アクション](action.md)と xmob が自動判定したアクションの両方を認識します。後者は [flow でラップされた関数](flow.md)かを調べます。戻り値はどちらも真偽値です。

```ts
import { action, flow, isAction, isFlow } from '@xmob/core';

const save = action(() => 'saved');
const load = flow(function* () {
  yield Promise.resolve();
});

console.log(isAction(save), isFlow(load)); // true true
```

`catch` 内では [`isFlowCancellationError(error)`](flow.md#cancellation) で flow がキャンセルされたかどうかを判定できます。
