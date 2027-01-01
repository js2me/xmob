# observable.box

`observable.box` は値を 1 つ保持します。`get()` で読み、`set(value)` で置き換えます。

```ts
import { autorun, observable } from '@xmob/core';

const selection = observable.box<number>();
const stop = autorun(() => console.log(selection.get())); // undefined
selection.set(42); // 42
selection.set(42); // no output
stop();
```

## 初期値を指定する場合としない場合 {#signatures}

- `observable.box<T>(value, options?)` は `value` を初期値とし、`IObservableValue<T>` を返します。
- `observable.box<T>()` は `IObservableValue<T | undefined>` を返します。最初の書き込みまで `get()` は `undefined` を返します。

リアクション内で `get()` を呼ぶと値を購読します。最初の `selection.set(42)` でリアクションが実行されます。同じ値をもう一度渡しても実行されません。`set(next)` の戻り値は `void` です。

## オプション {#options}

既定では、`box` の作成時と `set` で値を置き換えたときに、xmob はプレーンオブジェクトやネストしたコレクションを監視可能にします。元の参照を保持するには `deep: false` を指定します。

`set(next)` を呼ぶと、`equals(previous, next)` は現在の `box` の値と変換前の引数 `next` を受け取ります。既定の比較関数は `Object.is` です。結果が `true` なら xmob は以前の値を維持し、新しい値とそのフィールドの変換を省きます。MobX は比較の前に新しい値を変換します。

```ts
import { comparer, observable } from '@xmob/core';

const original = { name: 'Ada' };
const profile = observable.box(original, { deep: false, equals: comparer.shallow });
profile.set({ name: 'Ada' });
console.log(profile.get() === original); // true
```

どちらのオブジェクトでも `name` は `'Ada'` です。`comparer.shallow` は両者を等しいと判定し、`profile.get()` は元のオブジェクトを返します。

[`observable(0)`](observable.md) もボックスを返します。`observable({ name: 'Ada' })` では `name` に直接代入できます。どちらかを調べるには [`isBoxedObservable`](is-observable.md#containers) を使います。
