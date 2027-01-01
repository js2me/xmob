# 外部データの変更を追跡する {#custom-observables}

要素の幅を追跡するには、[`createAtom`](api/create-atom.md) で `ResizeObserver` と xmob をつなぎます。アトムは購読者の一覧を保持します。幅は `element.clientWidth` から直接読み取れます。

## 要素の幅を監視する {#connect-an-external-source}

マウント後に `const stop = watchWidth(element)` を呼びます。

```ts
import { autorun, createAtom } from '@xmob/core';

export function watchWidth(element: HTMLElement) {
  const resize = new ResizeObserver(() => width.reportChanged());
  const width = createAtom(
    'element width',
    () => resize.observe(element),
    () => resize.disconnect(),
  );

  function read() {
    width.reportObserved();
    return element.clientWidth;
  }

  return autorun(() => console.log(read()));
}
```

`read` 内の `width.reportObserved()` で `autorun` が変更を購読します。最初の購読時に xmob が `resize.observe(element)` を呼びます。ブラウザーがサイズ変更を通知すると、`width.reportChanged()` がリアクションを再実行します。

要素を取り除く前に `stop()` を呼びます。最後の購読者が離れると、xmob が `resize.disconnect()` を呼びます。リアクションの外で `read()` を呼ぶと、`reportObserved()` は `false` を返し、監視は始まりません。

## 最初の購読と最後の解除を検知する {#listen-to-an-existing-observable}

```ts
import { autorun, observable, onBecomeObserved, onBecomeUnobserved } from '@xmob/core';

const state = observable({ count: 0 });
const offStart = onBecomeObserved(state, 'count', () => console.log('first reader'));
const offEnd = onBecomeUnobserved(state, 'count', () => console.log('last reader left'));
const stop = autorun(() => console.log(state.count));
stop();
offStart();
offEnd();
```

`state.count` を初めて読むと `first reader` と `0` が表示され、`stop()` の後に `last reader left` と表示されます。ハンドラーは `offStart()` と `offEnd()` を呼ぶまで有効です。

フィールドのアトムは `getAtom(target, key)`、`box` や `computed` のアトムは `getAtom(target)` で取得します。アトムがなければ [xmob 5](errors/5.md) が発生します。例外なしで確認するには [`isObservable`、`isObservableProp`、`isComputedProp`](api/is-observable.md) を使います。

## 描画のタイミングを自分で決める {#drive-tracking-manually}

[`Reaction`](api/reaction-class.md) を使うとレンダラーが再描画のタイミングを決められます。フレームごとに必要なデータが変わるため、描画のたびに `track` を呼びます。

```ts
import { observable, Reaction } from '@xmob/core';

const count = observable.box(0);
const view = new Reaction('label', () => queueMicrotask(render));

function render() {
  view.track(() => console.log(count.get()));
}

render();
count.set(1);
await Promise.resolve();
view.dispose();
```

最初に `render()` は `0` を出力します。`count.set(1)` の後、リアクションは `render` をマイクロタスクのキューに追加します。次に `render()` を呼ぶと `1` と表示されます。`dispose()` でリアクションを停止します。

通常の購読には [`autorun` と `reaction`](reactions.md) が便利です。次の実行を管理し、停止用の関数を返します。
