# 変更を追跡できるストア {#observable-stores}

ストアにはアプリが扱うデータをまとめます。ストアを[監視可能にする](api/observable.md)と、xmob は各フィールドに依存するコンポーネントやリアクションを特定できます。このページの例はすべて TypeScript だけで実行できます。

## オブジェクトの変更を追跡する {#start-with-a-plain-object}

`observable` にオブジェクトを渡します。変更をコンソールに表示するには、`autorun` の中で目的のフィールドを読み取ります。

```ts
import { autorun, observable } from '@xmob/core';

const review = observable({
  owner: { name: 'Ada' },
  files: ['index.ts'],
  done: 0,
});

const stop = autorun(() => {
  console.log(review.owner.name, review.done, review.files.length);
});

review.done++;
review.owner.name = 'Lin';
review.files.push('test.ts');
stop();
```

最初に `autorun` は `Ada 0 1` を出力します。その後は変更のたびに `Ada 1 1`、`Lin 1 1`、`Lin 1 2` と順に表示されます。`stop()` でリアクションを停止します。

`observable` が返したオブジェクトを使ってください。元のオブジェクトへの参照から書き込むと、xmob は変更を追跡できません。既定では、ネストしたプレーンオブジェクト、配列、Map、Set も監視対象になります。

`review.done` には直接代入できます。単独の値には [`observable.box`](api/observable-box.md) を使います。`const count = observable.box(0)` の後、`count.get()` は `0` を返します。値を変えるには `count.set(1)` を呼びます。

`box`は通常、内部のオブジェクトやコレクションも監視可能にします。新しいレスポンスが届いたときだけ反応させるには、`{ deep: false }` を指定します。レスポンス自体はそのままで、入れ替えだけを追跡します。

```ts
import { observable } from '@xmob/core';

const response = { name: 'Ada' };
const user = observable.box(response, { deep: false });
console.log(user.get() === response); // true
user.set({ name: 'Lin' }); // replacing the reference notifies observers
```

## メソッドとゲッターを持つストア {#give-a-class-behavior}

[`makeAutoObservable`](api/make-auto-observable.md) はゲッターを計算値に変換します。ゲッター `remaining` が未確認のファイルを返すので、別の一覧を手作業で更新する必要はありません。

```ts
import { makeAutoObservable } from '@xmob/core';

class Review {
  files = ['index.ts', 'test.ts'];
  reviewed = new Set<string>();

  constructor() {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  get remaining() {
    return this.files.filter((file) => !this.reviewed.has(file));
  }

  mark(file: string) {
    this.reviewed.add(file);
  }
}

const review = new Review();
const mark = review.mark;
mark('index.ts');
console.log(review.remaining); // ['test.ts']
```

`autoBind: true` なら `mark('index.ts')` と `review.mark('index.ts')` は同じ動作になります。どちらでも `this` は `review` を指します。フィールドのアロー関数でも `this` を維持できます。[メソッド、ゲッター、ジェネレーターのアノテーションの推論](api/make-auto-observable.md#inference)も参照してください。

フィールドを初期化してから `makeAutoObservable` を呼びます。xmob は列挙されないシンボルプロパティを追加するため、`Object.preventExtensions`、`Object.seal`、`Object.freeze` より先に呼んでください。別のクラスのインスタンスはそのまま保持されるので、そのクラス内で追跡を設定できます。

## どの変更を追跡するか {#choose-what-to-observe}

[`makeObservable`](api/make-observable.md) で追跡するフィールドと深さを指定します。ほとんどの既定値が適切なら、`makeAutoObservable` に例外だけを渡します。

```ts
import { action, computed, makeObservable, observable } from '@xmob/core';

class Queue {
  items: string[] = [];
  client: AbortController | null = null;

  constructor() {
    makeObservable(this, {
      items: observable.shallow,
      client: observable.ref,
      empty: computed,
      enqueue: action.bound,
    });
  }

  get empty() {
    return this.items.length === 0;
  }

  enqueue(file: string) {
    this.items.push(file);
  }
}
```

この例で xmob は一覧 `items` の変更と `client` の置き換えを追跡します。ゲッター `empty` はキューが空かどうかを判定します。`action.bound` によって `enqueue` は `this` を保持します。

| アノテーション                        | xmob が追跡する変更                                                  |
| ------------------------------------- | -------------------------------------------------------------------- |
| `observable` または `observable.deep` | フィールドの置き換えと、読み取ったネスト内の値の変更                 |
| `observable.ref`                      | フィールドの置き換え。オブジェクトへの参照はそのまま                 |
| `observable.shallow`                  | コレクションの置き換えと内容の変更。要素自体は変換しない             |
| `observable.struct`                   | 内容の異なるスナップショットの代入。前のスナップショットは変更しない |
| `false`                               | このメンバーは追跡しない                                             |

再帰的な変換は循環参照のないデータを想定しています。外部ライブラリのクライアントや循環参照のあるデータには `observable.ref` を使います。

動的なキーには[監視可能なオブジェクトや Map](collections.md) を使います。[`extendObservable`](api/extend-observable.md) は既存のインスタンスにフィールドを追加し、そのインスタンスを返します。すでに監視対象のキーなら [xmob 6](errors/6.md) が発生します。

## 標準デコレーター {#standard-decorators}

TypeScript 5.5 以降では `experimentalDecorators` を無効にすると標準デコレーターが使えます。各フィールドやメソッドの宣言に直接指定でき、コンストラクターでの呼び出しは不要です。

```ts
import { actionBound, computed, observable } from '@xmob/core';

class Counter {
  @observable accessor count = 0;

  @computed get doubled() {
    return this.count * 2;
  }

  @actionBound increment() {
    this.count++;
  }
}
```

アノテーションのマップには `observableRef`、`observableShallow`、`observableDeep`、`observableStruct`、`computedStruct`、`actionBound`、`flowBound` も使えます。[Vite プラグイン](vite.md)は React や Solid より先に標準デコレーターを処理します。
