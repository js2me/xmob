# extendObservable

`extendObservable(target, props, annotations?, options?)` は既存のオブジェクトにフィールドとメソッドを追加し、同じオブジェクトを返します。TypeScript での戻り値の型は `T & P` で、`P` は `props` の型です。

```ts
import { extendObservable, isObservableProp } from '@xmob/core';

const user = { id: 42 };
const profile = extendObservable(user, { name: 'Ada' });

console.log(profile === user); // true
console.log(isObservableProp(profile, 'id')); // false
console.log(isObservableProp(profile, 'name')); // true
profile.name = 'Lin';
```

`user` と `profile` は同じオブジェクトを指します。xmob は新しいフィールド `name` を追跡します。`id` は通常のフィールドのままです。

## 引数 {#parameters}

- `target` にはプロパティを追加できるオブジェクトを渡します。TypeScript に新しいフィールドを認識させるため、戻り値 `profile`を使ってください。
- `props` に新しいフィールド、ゲッター、メソッドを指定します。既定では xmob が[アノテーションを自動で選びます](make-auto-observable.md#inference)。
- 新しいメンバーに使うアノテーションは `annotations`（[`AnnotationsMap<P>`](make-observable.md#annotations)）で指定します。`options` に渡すオプションの型は [`CreateObservableOptions`](observable.md#options) です。

## フィールドがすでにある場合 {#updating-an-existing-key}

既存のフィールドは `profile.name = 'Lin'` のように代入して更新します。すでに監視対象のキーを `extendObservable` に渡すと [xmob 6](/ja/errors/6.md) が発生します。キーの作成前から購読するには [`observable.object`](observable.md#observable-object) または [`observable.map`](observable-map.md) を使います。
