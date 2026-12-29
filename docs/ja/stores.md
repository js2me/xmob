# 変更を追跡できるストア {#observable-stores}

ストアにはアプリが扱うデータをまとめます。ストアを[監視可能にする](api/observable.md)と、xmob は各フィールドに依存するコンポーネントやリアクションを特定できます。このページの例はすべて TypeScript だけで実行できます。

## オブジェクトの変更を追跡する {#start-with-a-plain-object}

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

`observable` が返したオブジェクトを使ってください。元のオブジェクトへの参照から書き込むと、xmob は変更を追跡できません。既定では、ネストしたプレーンオブジェクト、配列、Map、Set も監視対象になります。

`review.done` には直接代入できます。数値だけを扱う場合は `const count = observable.box(0)` で[ボックス](api/observable-box.md)を作ります。`count.get()` で読み取り、`count.set(1)` で変更します。

ボックスは通常、内部のオブジェクトやコレクションも監視可能にします。新しいレスポンスが届いたときだけ反応させるには、`{ deep: false }` を指定します。レスポンス自体はそのままで、入れ替えだけを追跡します。

```ts
import { observable } from '@xmob/core';

const response = { name: 'Ada' };
const user = observable.box(response, { deep: false });
console.log(user.get() === response); // true
user.set({ name: 'Lin' }); // replacing the reference notifies observers
```

## メソッドとゲッターを持つストア {#give-a-class-behavior}

確認済みの印を保存し、残りのファイルはゲッターで求めます。[`makeAutoObservable`](api/make-auto-observable.md) を使うと変更のたびに別の一覧を更新する手間が省けます。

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

メソッドをコールバックとして渡す場合は `autoBind` で `this` を維持します。フィールドのアロー関数でも `this` を維持できます。[メソッド、ゲッター、ジェネレーターのアノテーションの推論](api/make-auto-observable.md#inference)も参照してください。

フィールドを初期化してから `makeAutoObservable` を呼びます。xmob は列挙されないシンボルプロパティを追加するため、`Object.preventExtensions`、`Object.seal`、`Object.freeze` より先に呼んでください。別のクラスのインスタンスはそのまま保持されるので、そのクラス内で追跡を設定できます。

## どの変更を追跡するか {#choose-what-to-observe}

このキューでは配列への項目の追加と削除、リクエストコントローラーの交換を追跡します。[`makeObservable`](api/make-observable.md) でフィールドを列挙し、それぞれの追跡方法を指定できます。既定の設定でほぼ足りる場合は、例外だけを `makeAutoObservable` に渡します。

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

| アノテーション                        | xmob が追跡する変更                                                  |
| ------------------------------------- | -------------------------------------------------------------------- |
| `observable` または `observable.deep` | フィールドの置き換えと、読み取ったネスト内の値の変更                 |
| `observable.ref`                      | フィールドの置き換え。オブジェクトへの参照はそのまま                 |
| `observable.shallow`                  | コレクションの置き換えと内容の変更。要素自体は変換しない             |
| `observable.struct`                   | 内容の異なるスナップショットの代入。前のスナップショットは変更しない |
| `false`                               | このメンバーは追跡しない                                             |

再帰的な変換は循環参照のないデータを想定しています。外部ライブラリのクライアントや循環参照のあるデータには `observable.ref` を使います。

ユーザーがキーを入力する場合は[監視可能なオブジェクトや Map](collections.md) が便利です。既存のインスタンスに決まったフィールドを追加するには [`extendObservable(target, { enabled: true })`](api/extend-observable.md) を呼びます。戻り値は `target` です。すでに監視対象のキーなら [xmob 6](errors/6.md) が発生します。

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
