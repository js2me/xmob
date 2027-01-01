# 計算値 {#computed-values}

ファイル一覧が空かどうかは要素数で分かります。判定を [`computed`](api/computed.md) に渡すと、xmob が結果の変化を追跡します。別のフラグを保存する必要はありません。

## 購読者に通知するタイミング {#derive-a-value}

```ts
import { autorun, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'two.ts']);
const empty = computed(() => files.length === 0);
const stop = autorun(() => console.log(empty.get()));

files.pop(); // still false
files.pop(); // true
stop();
```

最初に `autorun` は `false` を出力します。1 回目の `files.pop()` の後はファイルが 1 件残っているので、判定結果は変わらず、リアクションも実行されません。2 回目で最後のファイルが削除され、`true` が表示されます。

入力が変わっても結果が同じなら購読者に通知は届きません。[`makeAutoObservable`](stores.md#give-a-class-behavior) はこの動作をクラスのゲッターに適用します。

## キャッシュした結果を再利用できるとき {#when-the-cache-is-shared}

[アクションやトランザクション](actions.md#batch-writes)の中で同じ計算値を 2 回読むと、購読者がいなくても同じオブジェクトが返ることがあります。ネストしたアクションもそのキャッシュを共有します。入力が変わると次の読み取りで結果を再確認します。

```ts
import { computed, observable, runInAction } from '@xmob/core';

const compact = observable.box(false);
const images = computed(() => ({ size: compact.get() ? 64 : 128 }));

runInAction(() => {
  const first = images.get();
  console.log(images.get() === first); // true
  compact.set(true);
  console.log(images.get().size); // 64
  console.log(images.get() === first); // false
});
```

`@computed` や `makeAutoObservable` で設定したゲッターも同じです。あるゲッターが計算中に別のゲッターを 2 回読む場合も、結果を再利用できます。

コンポーネントやリアクションが購読している間は結果がキャッシュされます。最も外側のアクションやトランザクションが終わると、xmob は使われていない結果と依存関係を解放します。一時的な読み取りだけで外部データの購読が始まることはありません。

### 購読者がいないときのキャッシュ {#keep-a-result-between-independent-reads}

まとめて処理する範囲の外では、購読者がいない計算値は`get()` を呼ぶたびに再計算されることがあります。呼び出しの間も結果を保持するには、`computed(fn, options)` またはデコレーター `@computed` に `{ keepAlive: true }` を渡します。

```ts
import { computed, observable } from '@xmob/core';

class Avatar {
  @observable accessor compact = false;

  @computed({ keepAlive: true })
  get images() {
    return { size: this.compact ? 64 : 128 };
  }
}

const avatar = new Avatar();
const first = avatar.images;
console.log(avatar.images === first); // true
avatar.compact = true;
console.log(avatar.images.size); // 64
```

`compact` が変わらない間、`images.get()` は同じオブジェクトを返します。`compact.set(true)` の後は、次の `images.get()` が新しいオブジェクト `{ size: 64 }` を返します。

`keepAlive` を使うと、最後のコンポーネントが消えた後もゲッターは入力の購読を続けます。すぐにアンマウントされるコンポーネントが共有ストアや外部データを読む場合は、既定の自動解除が適しています。

[サーバーサイドレンダリング](ssr.md#render-retries)とモデル準備中のキャッシュは、`keepAlive` を使っても一時的です。React が購読前にレンダリング結果を破棄することがあるので、再試行時や最初の購読時にゲッターが再び実行される場合があります。

## 配列の中身を比較する {#compare-results}

```ts
import { comparer, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'diagram.png']);
const sources = computed(() => files.filter((name) => name.endsWith('.ts')), {
  equals: comparer.shallow,
});
console.log(sources.get());
```

`filter` は毎回新しい配列を返します。要素を順番に比較するには `equals` に `comparer.shallow` を渡します。

`files` に画像を追加しても `sources` を購読するリアクションは実行されません。拡張子が `.ts` のファイルの一覧が変わらないため、xmob は配列 `['one.ts']` を保持します。

| 比較関数              | 等しいと判定する条件             |
| --------------------- | -------------------------------- |
| `comparer.default`    | `Object.is`                      |
| `comparer.identity`   | `===` で等しい                   |
| `comparer.shallow`    | 直下の要素やプロパティが一致する |
| `comparer.structural` | ネストした値が再帰的に一致する   |

[比較関数](api/comparer.md)は `compareDefault`、`compareIdentity`、`compareShallow`、`compareStructural` として個別にインポートできます。クラスのゲッターでは `computed.struct` で構造を比較します。大きなオブジェクトでは、中身をすべて調べる方が更新より高くつかないか測ってください。

## 単位を変換するセッター {#write-through-a-computed-value}

```ts
import { computed, observable } from '@xmob/core';

const bytes = observable.box(1024);
const kib = computed(() => bytes.get() / 1024, {
  set: (next: number) => bytes.set(next * 1024),
});

kib.set(2);
console.log(bytes.get()); // 2048
```

`kib.set(2)` を呼ぶと、xmob はセッターをアクションとして実行し、`bytes` を `2048` に変更します。ゲッターには計算だけを書き、ディスクへの保存などの副作用には[リアクション](reactions.md)を使います。

ゲッターが自分自身を読むと [xmob 3](errors/3.md)、セッターがないのに `set` を呼ぶと [xmob 4](errors/4.md) が発生します。
