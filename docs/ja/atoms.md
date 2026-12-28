# 外部データの変更を追跡する {#custom-observables}

要素の幅はブラウザーが把握しています。リアクションでこの幅を使うには、`createAtom` で `ResizeObserver` と xmob をつなぎます。アトムは幅が読み取られたときと、幅が変わった可能性があるときに xmob に知らせます。値自体はブラウザーが管理します。

## 要素の幅を監視する {#connect-an-external-source}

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

マウント後に `const stop = watchWidth(element)` を実行します。追跡中に初めて `read()` を呼ぶと `ResizeObserver` が起動します。ブラウザーがサイズの変更を知らせると、`reportChanged()` が `autorun` に幅の再読み取りを促します。不要になったら `stop()` を呼びます。最後の購読者が離れると監視が止まります。追跡外では `reportObserved()` は `false` を返します。

すでに監視可能な値なら、フィールドには `getAtom(target, key)`、ボックスや計算値には `getAtom(target)` を使います。アトムがなければ [xmob 5](errors/5.md) が発生します。真偽値だけが必要なら `isObservable`、`isObservableProp`、`isComputedProp` を使います。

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

`stop()` で購読を解除すると、2 番目のコールバックが `last reader left` を出力します。2 つの `off` 関数はコールバック自体を解除します。

## 描画のタイミングを自分で決める {#drive-tracking-manually}

独自のレンダラーを作るときは `Reaction` で再描画のタイミングを決められます。ここではコールバックが `render` をマイクロタスクとして登録します。最新のフレームで使った値を xmob が把握できるように、描画のたびに `track` を呼んでください。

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

通常の購読には [`autorun` と `reaction`](reactions.md) が便利です。次の実行を管理し、停止用の関数を返します。
