# observable.box

`observable.box` は値を 1 つ保持します。`get()` で読み、`set()` で置き換えます。例では選択中の ID は最初は未定義で、`42` を 2 回選択しても更新は 1 回だけです。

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

リアクション内で `get()` を呼ぶとボックスを購読します。`set(next)` の戻り値は `void` です。比較で等しいと判定した場合は前の値を保持します。

## オプション {#options}

既定ではボックスの作成時や `set` の呼び出し時に、ネストしたプレーンオブジェクトやコレクションも変換します。元の参照を残すには `deep: false` を指定します。変換前に `equals(previous, next)` が呼ばれ、既定では `Object.is` が使われます。

ここでは `comparer.shallow` が両方のオブジェクトの `name` を同じと判定するため、`get()` は引き続き `original` を返します。

```ts
import { comparer, observable } from '@xmob/core';

const original = { name: 'Ada' };
const profile = observable.box(original, { deep: false, equals: comparer.shallow });
profile.set({ name: 'Ada' });
console.log(profile.get() === original); // true
```

[`observable(0)`](observable.md) もボックスを返します。`observable({ name: 'Ada' })` では `name` に直接代入できます。どちらかを調べるには [`isBoxedObservable`](is-observable.md#containers) を使います。
