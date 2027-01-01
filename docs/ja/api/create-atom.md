# createAtom

`createAtom(name, onObserved?, onUnobserved?)` は外部の値と xmob を結ぶ `IAtom` を返します。値はアプリ側で保持します。アトムはその値を誰が読み取ったかを記録し、変更を知らせます。

```ts
import { autorun, createAtom } from '@xmob/core';

let width = 320;
const size = createAtom(
  'width',
  () => console.log('Start'),
  () => console.log('Stop'),
);

function readWidth() {
  size.reportObserved();
  return width;
}

const stop = autorun(() => console.log(readWidth())); // Start, 320
width = 640;
size.reportChanged(); // 640
stop(); // Stop
```

`width = 640` は通常の変数に代入するだけです。`size.reportChanged()` を呼ぶとコンソールに `640` と表示されます。

## IAtom

名前を文字列で渡します。必要に応じて `Lambda` 型（`() => void`）のコールバックを 2 つ指定できます。最初の購読が始まったら `onObserved` で外部のデータソースに接続し、最後の購読が終わったら `onUnobserved` で接続を閉じます。

- `readWidth` で `reportObserved(): boolean` を呼びます。読み取りを記録し、追跡している処理がなければ `false` を返します。
- 値を更新した後に `reportChanged(): void` を呼んで購読者に通知します。

コールバックが不要なら `new Atom()` を使います。ブラウザーで `ResizeObserver` を使って[要素のサイズを追跡する例](/ja/atoms.md#connect-an-external-source)も参照してください。

## getAtom

`getAtom(target, key?)` は既存の `IAtom` を返します。`box`、計算値、監視可能なコレクションはそのまま渡します。フィールドの場合はオブジェクトとキーを渡します。アトムがなければ [xmob 5](/ja/errors/5.md) が発生します。

`getAtom` の前に [`isObservableProp`](is-observable.md#properties) でフィールドを確認できます。`ObservableMap` の各キーのアトムは購読中だけ存在する場合があります。キーの存在確認には `map.has(key)` を使います。

## onBecomeObserved と onBecomeUnobserved {#onbecomeobserved-and-onbecomeunobserved}

`onBecomeObserved(target, callback)` は最初の購読が始まるとコールバックを実行します。フィールドを監視するには `onBecomeObserved(user, 'name', callback)` のようにキーも渡します。`onBecomeUnobserved` は同じ引数を取り、最後の購読が終わるとコールバックを実行します。どちらも、その呼び出しで登録したリスナーだけを解除する関数を返します。

```ts
import { autorun, observable, onBecomeObserved, onBecomeUnobserved } from '@xmob/core';

const user = observable({ name: 'Ada' });
const offStart = onBecomeObserved(user, 'name', () => console.log('Start'));
const offEnd = onBecomeUnobserved(user, 'name', () => console.log('Stop'));

const stop = autorun(() => console.log(user.name)); // Start, Ada
stop(); // Stop
offStart();
offEnd();
```

この例では `stop()` がリアクションを停止し、`offStart()` と `offEnd()` がハンドラーの登録を解除します。
