# 計算値 {#computed-values}

「ファイルがありません」と表示するかどうかは `files.length === 0` で判断できます。別のフラグに保存すると一覧が変わるたびに更新が必要です。[計算値](api/computed.md)は読み取ったフィールドを追跡し、必要なときに計算します。

## 2 回削除しても更新は 1 回だけになる理由 {#derive-a-value}

```ts
import { autorun, computed, observable } from '@xmob/core';

const files = observable.array(['one.ts', 'two.ts']);
const empty = computed(() => files.length === 0);
const stop = autorun(() => console.log(empty.get()));

files.pop(); // still false
files.pop(); // true
stop();
```

最初に `autorun` が `false` を出力します。最初のファイルを削除してもまだ 1 件あるので、`empty` は `false` のままで何も出力されません。最後の 1 件を削除すると `empty` が `true` に変わります。クラスでは [`makeAutoObservable`](stores.md#give-a-class-behavior) が自動でゲッターをこのように設定します。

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

例では最初の 2 回は `size: 128` を持つ同じオブジェクトが返り、`compact.set(true)` の後は `size: 64` を持つ新しいオブジェクトが返ります。`@computed` や `makeAutoObservable` で設定したゲッターも同じです。あるゲッターが計算中に別のゲッターを 2 回読む場合も、結果を再利用できます。

コンポーネントやリアクションが購読している間は結果がキャッシュされます。最も外側のアクションやトランザクションが終わると、xmob は使われていない結果と依存関係を解放します。一時的な読み取りだけで外部データの購読が始まることはありません。

### 購読者がいないときのキャッシュ {#keep-a-result-between-independent-reads}

まとめて処理する範囲の外では、購読者がいない計算値は読み取るたびに再計算されることがあります。呼び出しの間も結果を保持するには、`computed(fn, options)` またはデコレーター `@computed` に `{ keepAlive: true }` を渡します。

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

`filter` は毎回新しい配列を作ります。PNG ファイルを追加しても、TypeScript ファイルの名前と順序は同じです。`comparer.shallow` を使うと購読者はこの更新を省けます。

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

`kib` を読むとバイトが KiB に変換され、`2` を代入すると `2048` バイトに戻ります。セッターはアクションとして実行されます。ゲッターには書き込みを含めず、ディスクへの保存などは[リアクション](reactions.md)で行います。

ゲッターが自分自身を読むと [xmob 3](errors/3.md)、セッターがないのに `set` を呼ぶと [xmob 4](errors/4.md) が発生します。
