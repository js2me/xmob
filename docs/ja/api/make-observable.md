# makeObservable

`makeObservable(target, annotations?, options?)` は指定したメンバーだけを変更し、元のオブジェクトを返します。このタイマーでは `seconds` を監視し、そこから `minutes` を計算します。`tick` はタイマーにバインドされ、`label` は通常の文字列のままです。

```ts
import { action, computed, makeObservable, observable } from '@xmob/core';

class Timer {
  seconds = 0;
  label = 'Elapsed';

  constructor() {
    makeObservable(this, {
      seconds: observable,
      minutes: computed,
      tick: action.bound,
    });
  }

  get minutes() {
    return Math.floor(this.seconds / 60);
  }

  tick() {
    this.seconds++;
  }
}

const timer = new Timer();
timer.tick();
console.log(timer.seconds, timer.minutes); // 1 0
```

## アノテーションの選び方 {#annotations}

`annotations` に `AnnotationsMap<T, AdditionalKeys>` を渡します。各キーは既存のプロパティ名で、その `AnnotationMapEntry` が xmob の処理方法を決めます。

| メンバー               | アノテーション                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| フィールド             | [`observable`、`observable.deep`、`observable.ref`、`observable.shallow`、`observable.struct`](observable.md#annotations) |
| ゲッター               | [`computed`](computed.md)、`computed(options)` または [`computed.struct`](computed.md#computed-struct)                    |
| メソッド               | [`action` または `action.bound`](action.md#action-bound)                                                                  |
| ジェネレーターメソッド | [`flow` または `flow.bound`](flow.md#flow-bound)                                                                          |
| 任意のメンバー         | `true` で [xmob に選択を任せる](make-auto-observable.md#inference)か、`false` で対象から外します                          |

TypeScript の `private` フィールドは `makeObservable<this, 'count'>(this, { count: observable })` のように第 2 型引数に名前を含めます。JavaScript の `#private` フィールドには名前でアクセスできません。

## オプション {#options}

第 3 引数の [`CreateObservableOptions`](observable.md#options) でオブジェクトのメンバーに共通の設定を指定できます。`observable.ref` のように個別のアノテーションを指定したフィールドではそちらが優先されます。

先にフィールドを初期化し、オブジェクトがまだ拡張可能であることを確認します。ほとんどのアノテーションを xmob に任せるなら [`makeAutoObservable`](make-auto-observable.md)、各宣言のそばに書くなら[標準デコレーター](/ja/stores.md#standard-decorators)を使います。
