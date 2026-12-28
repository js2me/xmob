# action

`action(fn)` は繰り返し呼べる関数を返します。呼び出しごとに書き込みをまとめ、内部の読み取りを呼び出し側の依存関係から外します。

例では `move(2)` が範囲の両端を変更します。購読者に見えるのは `0 5` と `2 7` で、途中の `2 5` は見えません。

```ts
import { action, autorun, observable } from '@xmob/core';

const range = observable({ start: 0, end: 5 });
const move = action((by: number) => {
  range.start += by;
  range.end += by;
  return range.end;
});

const stop = autorun(() => console.log(range.start, range.end)); // 0 5
move(2); // 2 7
stop();
```

## アクションの宣言方法 {#signatures}

- `action(fn)` は `fn` の引数と戻り値の型を保ちます。MobX との互換性のため `action(name, fn)` では名前を指定できます。
- クラスのメソッドには `@action` または `@action(name)` を使います。[アノテーションのマップ](make-observable.md#annotations)で `action` を指定しても構いません。
- [`isAction(fn)`](is-observable.md#functions) で関数がアクションか判定できます。

ラッパーは `fn` をすぐに呼びます。リアクションは一番外側の一括更新が終わるまで待ちます。`fn` が例外を投げても、それまでの書き込みは残ります。

最初の `await` で同期処理が終わります。以降の書き込みは [`runInAction`](run-in-action.md) でまとめます。非同期の手順が続く場合は [`flow`](flow.md) も使えます。

## action.bound

通常、`this` はメソッドの呼び方で決まります。メソッドをほかの関数に渡す場合は `action.bound` か名前付きエクスポートの `actionBound` を使います。下の例では `increment()` だけで呼んでも `counter` が更新されます。

```ts
import { action, makeObservable, observable } from '@xmob/core';

class Counter {
  count = 0;

  constructor() {
    makeObservable(this, { count: observable, increment: action.bound });
  }

  increment() {
    this.count++;
  }
}

const counter = new Counter();
const increment = counter.increment;
increment();
console.log(counter.count); // 1
```

[標準デコレーター](/ja/stores.md#standard-decorators)ではメソッドに `@actionBound` を付けます。自動判定したすべてのメソッドをまとめてバインドするには [`makeAutoObservable`](make-auto-observable.md) に `autoBind: true` を渡します。
