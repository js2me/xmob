# extendObservable

`extendObservable(target, props, annotations?, options?)` は既存のオブジェクトにフィールドとメソッドを追加し、同じオブジェクトを返します。TypeScript での戻り値の型は `T & P` で、`P` は `props` の型です。

この例では `profile` と `user` が同じオブジェクトを指します。監視対象になるのは新しいフィールド `name` だけです。

```ts
import { extendObservable, isObservableProp } from '@xmob/core';

const user = { id: 42 };
const profile = extendObservable(user, { name: 'Ada' });

console.log(profile === user); // true
console.log(isObservableProp(profile, 'id')); // false
console.log(isObservableProp(profile, 'name')); // true
profile.name = 'Lin';
```

## 引数 {#parameters}

- `target` にはプロパティを追加できるオブジェクトを渡します。TypeScript に新しいフィールドを認識させるため、戻り値を使ってください。
- `props` に新しいフィールド、ゲッター、メソッドを指定します。既定では xmob が[アノテーションを自動で選びます](make-auto-observable.md#inference)。
- 新しいメンバーに使うアノテーションは `annotations`（[`AnnotationsMap<P>`](make-observable.md#annotations)）で指定します。`options` に渡すオプションの型は [`CreateObservableOptions`](observable.md#options) です。

## フィールドがすでにある場合 {#updating-an-existing-key}

このユーザーの名前を変更するには `profile.name` に直接代入します。すでに監視対象のキーで再び `extendObservable` を呼ぶと [xmob 6](/ja/errors/6.md) が発生します。キーができる前に購読するには [`observable.object`](observable.md#observable-object) または [`observable.map`](observable-map.md) を使います。
