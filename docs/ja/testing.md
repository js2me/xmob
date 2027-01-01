# テストとデバッグ {#testing-and-troubleshooting}

新しい props を受け取ったときや購読を解除するときのモデルの動作は、コンポーネントをマウントせずにテストできます。画面の表示を調べるにはアプリと同じ Vite プラグインでビューを実行します。JSX の追跡、コンストラクターの変換、ハイドレーションも確認できます。

ブラウザーで再現できる不具合なら [Chrome DevTools の xmob](devtools.md) を開きます。マウント中のモデルを選び、フィールドを固定して、値が変わる操作を繰り返します。

## レンダリングせずに props の更新と後処理をテストする {#test-a-model-without-a-renderer}

このテストではモデル `Row` がファイル操作を再現します。props を変更したら、ログに `close src/a.ts` と `open b.ts` が記録され、新しい名前に以前の接頭辞 `src/` が付いていないことを確認します。

```ts
import { createModel } from '@xmob/core/model';
import { autorun } from '@xmob/core';
import { expect, test } from 'vitest';

test('updates the same model and stops the subscription on destroy', () => {
  const log: string[] = [];

  class Row {
    constructor(readonly props: { file: string; prefix?: string }) {
      autorun(({ onCleanup }) => {
        const name = (props.prefix ?? '') + props.file;
        log.push('open ' + name);
        onCleanup(() => log.push('close ' + name));
      });
    }
  }

  const row = createModel(Row, { file: 'a.ts', prefix: 'src/' });
  const props = row.model.props;
  try {
    row.update({ file: 'b.ts' });
    expect(row.model.props).toBe(props);
    expect(props.prefix).toBeUndefined();
  } finally {
    row.destroy();
  }

  expect(log).toEqual(['open src/a.ts', 'close src/a.ts', 'open b.ts', 'close b.ts']);
});
```

`row.update` は同じ `props` オブジェクトのフィールドを 1 回のアクションで更新します。次の `autorun` の実行時には `prefix` キーが消えています。`row.destroy()` を呼ぶと xmob が購読を解除し、後処理の関数がログに `close b.ts` を追加します。

サービスが必要なモデルには `createModel` の第 3 引数で `providers` か親の `injector` を渡します。

## 破棄されたレンダリングで処理が始まらないことを確認する {#test-preparation-and-activation}

既定では [`createModel`](api/create-model.md#parameters) はすぐに [`onMount`](api/component.md#lifetime) を呼びます。`deferred: true` を指定して `injector.activate()` まで開始を遅らせ、次の 2 つの動作を確認します。

- `discarded` を有効化する前に破棄すると、xmob は `onMount` も後処理の関数も呼びません。
- `committed` を有効化してから破棄すると、xmob は `start` と `stop` を 1 回ずつ呼びます。

```ts
import { createModel } from '@xmob/core/model';
import { expect, test, vi } from 'vitest';

test('a discarded model never starts', () => {
  const start = vi.fn();
  const stop = vi.fn();

  class Panel {
    onMount() {
      start();
      return stop;
    }
  }

  const discarded = createModel(Panel, {}, { deferred: true });
  discarded.destroy();
  expect(start).not.toHaveBeenCalled();

  const committed = createModel(Panel, {}, { deferred: true });
  committed.injector.activate();
  committed.destroy();
  expect(start).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledTimes(1);
});
```

## アプリと同じ Vite プラグインで Vitest を実行する {#test-the-vite-integration}

`vitest.config.ts` を別に用意している場合は、アプリの Vite 設定をマージするか両方に同じプラグインを登録します。Solid の場合、DOM テストではブラウザー向け、SSR テストではサーバー向けのパッケージを読み込みます。

[サンプルのテスト](../tests/vite-runtime.test.ts)は同じ JSX を React と Solid 用に本番モードでコンパイルし、両方でボタンを押します。[2 つのバンドルを使うテスト](../tests/microfrontends.test.ts)では React のホストと別ビルドの Solid モジュールが同じ状態を参照することを確認します。

## テストや画面が想定どおりに動かないとき {#diagnose-common-failures}

| 症状                                             | 確認すること                                                                                                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`xmob() needs Vite`](errors/1.md)               | アプリ、テスト、サーバーの各ビルドで `component` や `observer` をインポートするファイルを[プラグイン](vite.md)が処理しているか確認します。             |
| 変更が画面に反映されない                         | JSX でフィールドを読みます。初期化時に保存したプリミティブ値は変わりません。`observable` が返したオブジェクトに書き込んでいるか確認します。            |
| React コンポーネントが古いテキストを表示し続ける | 関数がプリミティブ値を直接返す場合は[明示的に追跡を有効にします](react.md#explicit-tracking)。                                                         |
| モデルが以前の prop を使っている                 | ゲッターか `autorun` で `this.props.id` を読みます。コンストラクターは一度しか動かないので、`id` から初期化したフィールドには最初の値が残ります。      |
| ブラウザー用のリクエストをサーバーが送る         | フィールド初期化時の `fetch`、戻り値を代入する呼び出し、独自クライアントを調べます。リクエストは [`onMount`](api/component.md#lifetime) で開始します。 |
| [`No context`](errors/8.md)                      | コンストラクター内か `injector.run` の中で、最初の `await` より前に `inject.get` を呼びます。                                                          |
| [`No provider …`](errors/11.md)                  | ここか親にプロバイダーを登録します。両側が同じトークンオブジェクトか[共有トークン](modules.md#independent-bundles)を使っているか確認します。           |
| [`Already destroyed`](errors/7.md)               | 遅延実行をキャンセルします。再度インジェクターを使う前に `injector.signal.aborted` が `false` であることを確認します。                                 |
| [`Circular computed`](errors/3.md)               | ゲッターが直接、または別のゲッターを通じて自分自身を読んでいないか確認します。                                                                         |
| [`Circular reaction`](errors/2.md)               | リアクションが自分の入力を書き換えていないか、2 つのリアクションが互いを呼び出し続けていないか確認します。                                             |

## 本番のエラーを調べる {#production-error-codes}

ログに [`xmob 3`](errors/3.md) とあれば、計算用ゲッターが自分自身を読もうとしています。次の行の URL を開くか[エラー一覧](errors/index.md)で番号を探します。各ページに再現方法と修正例、必要に応じて使える診断用と修正用の AI プロンプトがあります。

開発ビルドでは詳細なメッセージと同じ URL が表示されます。本番ビルドでは URL の上に `xmob` と番号だけが表示され、[`enforceActions` の警告](actions.md#check-action-boundaries)は出ません。Vite などのブラウザー用バンドラーは `process.env.NODE_ENV` でモードを選びます。グローバルな `process` のないブラウザーで直接インポートすると本番モードになります。

[`autorun` で未処理の例外が発生した場合](errors/12.md)、本番では URL だけが表示されます。開発時は購読の名前と元の例外がコンソールに表示されます。どちらのビルドでも元の例外を受け取るには `onError` を渡します。

どちらのビルドでも `WHEN_ABORTED`、`WHEN_CANCELLED`、`WHEN_TIMEOUT`、`FLOW_CANCELLED` のメッセージは変わりません。

## xmob と MobX の更新を比較する {#compare-reactivity-with-mobx}

ゲッターが 2 回動いても `autorun` が出力する合計は正しいことがあります。[リアクティビティのテスト](../tests/reactivity/computed.test.ts)では余分な処理を見つけるために、ゲッターの呼び出し回数を数え、各 `autorun` を個別に記録します。[一括更新時のキャッシュのテスト](../tests/reactivity/computed-batch.test.ts)では、書き込み前後やネストしたアクション内で同じオブジェクトが返るかも調べます。

- xmob をテストするには `pnpm build && pnpm exec vitest run tests/reactivity` を実行します。
- `pnpm test:mobx` はコアをビルドし、xmob、MobX 6、MobX 7 それぞれの Vitest プロジェクトで同じテストを実行します。名前が変わったエクスポートには [MobX 7 アダプター](../scripts/mobx/mobx7.mjs)が対応します。

このコマンドはさらに [自動生成した 100 個の依存グラフ](../scripts/mobx/graphs.mjs)で、値、ゲッターの呼び出し回数、`autorun` の実行履歴を比較します。半数のグラフはボックスだけを読み取ります。残りはオブジェクトのフィールド、配列の要素、Map の値に加え、Set に要素があるかどうかも調べます。より多くのグラフを調べるには、ビルド後に `node scripts/mobx/graphs.mjs 5000` を実行します。`pnpm compare:mobx` はライブラリ間の[既知の動作の違い](../scripts/mobx/differences.mjs)を別に表示します。

CI は `pnpm check` と `pnpm test:mobx` を実行します。xmob 固有の機能に依存するテストは `tests/reactivity` の外に置きます。

### 既知の違い {#known-differences}

以下は MobX 6.16.1 と 7.1.11 で `pnpm compare:mobx` の 10 例を実行した結果です。呼び出し回数や値の推移は各例に対応しています。

| 確認項目                                                                             | xmob                       | MobX 6 / 7                 |
| ------------------------------------------------------------------------------------ | -------------------------- | -------------------------- |
| 深い変換を行う box に書き込むときに `equals` が受け取る新しい値                      | 元のオブジェクト           | observable なコピー        |
| `computed` の分岐で依存先を読む順序が変わったときのゲッターの呼び出し回数            | 2                          | 1                          |
| 自分自身を 1 回呼び出す `computed` のセッターの呼び出し回数                          | 2                          | 1                          |
| 内容は同じで参照が異なるオブジェクトをキーとする 2 つの `Map` の構造比較             | `false`                    | `true`                     |
| 同じ配列の `push` と `shift` を読み直したときに参照が一致するか                      | `false`                    | `true`                     |
| `[1, 2].fill(3)` 実行時に `autorun` が読み取る状態                                   | `[1, 2] → [3, 3]`          | `[1, 2] → [3, 2] → [3, 3]` |
| 購読中の `computed` のゲッター内での `sort()` と `reverse()` の呼び出し              | 実行可能                   | エラー                     |
| `splice` と `sort` で値が変わらない場合の初回を含む実行回数                          | 1                          | 3                          |
| 値が `2` の box とその 3 倍を返す computed に対する `Number(box)` と `String(total)` | `NaN`, `"[object Object]"` | `2`, `"6"`                 |
| `toJS` が列挙可能なシンボルキーのプロパティをコピーするか                            | `false`                    | `true`                     |

## 更新にかかる時間を測る {#compare-runtime-performance}

リポジトリのルートから、ローカルでビルドした xmob と固定バージョンの MobX 2 種類で[ベンチマーク](../scripts/mobx/cases.mjs)を実行します。

```sh
pnpm bench
CHROME_BIN=google-chrome pnpm bench
```

最初のコマンドは Node.js で動きます。2 番目は一時プロファイルでヘッドレス Chrome を起動します。`CHROME_BIN` に Chrome 実行ファイルの名前かパスを設定します。

[実行スクリプト](../scripts/mobx/bench.mjs)は esbuild を使い、各ライブラリを本番モードでバンドルします。内容が同じ 2 つの `Map` を比較する際は、MobX 6 では `comparer.structural`、xmob と MobX 7 では `compareStructural` を使います。3 ライブラリの実行順を全 6 通り試し、測定ごとに新しいプロセスを使います。各ケースで 120 ミリ秒以上ウォームアップした後、7 回分を測って中央値を取ります。表はその 6 つの中央値のさらに中央値を、1 操作あたりのナノ秒で示します。小さいほど高速です。

計測時間には購読者の同期処理も含みます。`Map` のキーを更新すると購読者が実行されます。1 つの `box` に 20 回まとめて書き込むと実行は 1 回です。絞り込みのテストでは監視対象の `Set` を変更し、100 個の文字列をそれぞれ含むか確認します。

Map を走査するテストでは、既存のキーの値を 1 つ更新し、`computed` で 100 個の値を合計します。`findIndex`、`findLast`、`findLastIndex`、`some`、`every` のテストでは、判定関数を全 100 要素に適用します。結果を確定できる要素は走査順で最後にあるか、存在しません。

`keepAlive` の有無による `computed` の直接読み取り、依存関係の繰り返しや順序変更、配列操作も測定します。あるテストでは 1 つの `price` が変わるとゲッターが 100 個のオブジェクトの同じフィールドを合計します。別の 2 つのテストでは 1 つの `autorun` が毎回 100 個または 1,000 個の独立した `box` を合計します。

各リアクションは、読み取った依存先とそのバージョンを記録します。同じ依存先を繰り返し読む場合、途中で別の依存先を読んでも購読は 1 つで済みます。読み取る順序を逆にしても既存の購読を再利用します。合計の計算では引き続きすべての要素を読み取ります。

前回の依存先が `d` 個で、今回の読み取りが `r` 回なら、購読の更新にかかる時間は平均で `O(d + r)` です。読み取るたびに依存先へのリンクに印を付け、実行の最後にリンクを 1 回走査して使わなかったものを削除します。この見積もりにゲッターとコールバックの処理時間は含みません。

`action` や `transaction` の外で単独の書き込みが発生すると、xmob は共有の `computed` のバージョンをすぐに確認できる場合があります。書き込み先を直接読み取るのがその `computed` だけで、キャッシュに記録された読み手がアクティブなリアクションである場合です。購読者が 1 人でも適用されます。結果が同じなら、購読者の走査を省略します。バッチ内では従来どおり遅延評価を行います。この確認中にゲッターやフックが別のリアクションを登録すると、xmob は既存の購読者を先にキューに入れます。

全 45 ケースのうち、38 件はコアの操作、7 件はアプリケーションでの処理を測ります。行選択のテストでは、1,000 行のそれぞれに選択状態を表す計算値を用意します。選択を移すと、変更前と変更後の 2 行の購読者だけが実行されます。スクロールのテストでは、20 行の表示範囲を 1 行ずつずらして範囲内の ID を合計します。レイアウト計算や描画は行いません。

共通の選択 ID と各行の ID を比較すると、1,000 個のゲッターがすべて実行されることがあります。変更があった 2 行だけを再計算するには、選択した行のキーを `observable.map` に保存し、`has(id)` で確認します。

```ts
import { autorun, computed, observable } from '@xmob/core';

const selected = observable.map([[0, true]]);
let checks = 0;
const stops = Array.from({ length: 1_000 }, (_, id) => {
  const active = computed(() => {
    checks++;
    return selected.has(id);
  });
  return autorun(() => active.get());
});

checks = 0;
selected.replace([[73, true]]);
console.log(checks); // 2
stops.forEach((stop) => stop());
```

複数のコールバックが同じ値を必要とする場合、1 つの `reaction` で更新ごとに 1 回だけ値を読み取り、全員に渡せます。依存関係を追跡するのは最初の関数だけです。依存関係、クリーンアップ、エラー処理を個別に管理する場合は、リアクションを分けてください。例外が発生するとループは中断されます。

```ts
import { observable, reaction } from '@xmob/core';

const price = observable.box(10);
const labels = new Array<number>(1_000);
const listeners = new Set(
  Array.from({ length: labels.length }, (_, id) => (value: number) => {
    labels[id] = value;
  }),
);

const stop = reaction(
  () => price.get(),
  (value) => {
    for (const listener of listeners) listener(value);
  },
  { fireImmediately: true },
);

price.set(12);
console.log(labels[999]); // 12
stop();
```

計測の対象は表の各行に記載した操作です。たとえば `autorun` の開始と停止には、10 個の `box` の初回読み取りと購読解除を含めます。入力データは事前に用意し、各バッチの後で結果と購読者の実行回数を確認します。`reaction` のテストでは、書き込むたびに式を評価し、10 回に 1 回だけ副作用を実行します。

ほかの負荷がないマシンで同じ実行の結果を比べます。差が小さい場合は再測定してください。測っているのは 1 つのエンジンでの同期 JavaScript です。レンダリング、DOM の更新、起動、メモリは別に測ります。CI でも動作とバンドルサイズは別に確認します。

### 1 回の測定結果 {#example-results}

Linux と Intel Core i9-10900 の環境で、ローカルビルドの xmob（グラフプロトコル 5）、MobX 6.16.1、MobX 7.1.11 を測定しました。Node.js 24.15.0 とヘッドレス Chrome 158.0.8127.107 はどちらも V8 を使います。各セルは同期リアクションを含む 1 操作の所要時間の中央値（ナノ秒）です。計測中はほかのプロセスも CPU を使用していました。小さな差はバックグラウンドの負荷による可能性があります。

| 操作                                                          | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| ------------------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| ストアを作成して 1 フィールドを読む                           |     1,653 |       1,963 |       1,735 |       1,065 |         1,332 |         1,234 |
| 購読者なしで加算                                              |       180 |         281 |         215 |         121 |           217 |           152 |
| `autorun` 1 件で加算                                          |       298 |         584 |         444 |         217 |           414 |           337 |
| `computed` と `autorun` で加算                                |       490 |       1,000 |         709 |         361 |           665 |           540 |
| 購読者 100 件で加算                                           |    13,583 |      27,440 |      18,095 |       9,749 |        19,401 |        14,377 |
| ボックスに 20 回まとめて書き込む                              |       223 |         952 |         471 |         178 |           862 |           311 |
| Map の 100 キー中 1 つを更新                                  |       244 |         505 |         382 |         209 |           419 |           323 |
| 100 項目の合計を再計算                                        |     1,002 |       2,163 |       1,870 |         731 |         1,606 |         1,528 |
| `Set` を更新して 100 個の文字列を絞り込む                     |     1,873 |       2,469 |       2,127 |       1,378 |         1,630 |         1,613 |
| 100 項目に `map` を適用                                       |     1,167 |       2,112 |       1,738 |       1,034 |         1,586 |         1,498 |
| 100 項目を絞り込む                                            |     1,757 |       2,801 |       2,429 |       1,350 |         2,243 |         2,071 |
| `find` で 100 番目の要素を見つける                            |     1,541 |       2,445 |       2,114 |       1,142 |         1,924 |         1,844 |
| 100 項目に `forEach` を実行                                   |     1,539 |       2,528 |       2,207 |       1,275 |         2,054 |         1,943 |
| 1 フィールドを変更し 100 個のオブジェクトの `price` を合計    |     6,678 |      11,464 |      12,003 |       5,712 |         8,939 |         9,137 |
| 1 つの `autorun` で 100 ボックスを読む                        |     1,080 |       3,073 |       3,127 |       1,008 |         2,810 |         3,000 |
| 1 つの `autorun` で 1,000 ボックスを読む                      |    12,481 |      27,075 |      28,509 |      10,421 |        24,487 |        27,060 |
| 購読のない `computed` を読む                                  |        23 |          82 |          60 |          16 |            70 |            59 |
| 購読のない 100 個のボックスの合計を読む                       |       389 |       2,849 |       2,269 |         331 |         3,108 |         2,158 |
| `keepAlive` を指定した `computed` を読む                      |         6 |          14 |           8 |           6 |            12 |             9 |
| 100 個のボックスを読む順序を反転する                          |     1,254 |       3,264 |       3,249 |       1,148 |         2,827 |         3,047 |
| 100 回の読み取りのたびに同じボックスを読む                    |     1,667 |       3,945 |       4,167 |       1,671 |         3,454 |         3,513 |
| 配列の 100 要素を置き換える                                   |     1,463 |       3,845 |       2,118 |         762 |         3,325 |         1,778 |
| 100 要素の配列で `push` の直後に `shift` を呼ぶ               |       834 |       1,762 |       1,074 |         596 |         1,217 |           813 |
| 要素を変更し、100 要素に `findLastIndex` を使う               |     1,687 |       2,587 |       2,157 |       1,286 |         1,974 |         1,788 |
| 要素を変更し、100 要素に `findIndex` を使う                   |     1,513 |       2,619 |       2,118 |       1,148 |         1,975 |         1,845 |
| 要素を変更し、100 要素に `findLast` を使う                    |     1,666 |       2,617 |       2,159 |       1,319 |         1,951 |         1,857 |
| 要素を変更し、100 要素に `some` を使う                        |     1,468 |       2,536 |       2,110 |       1,150 |         1,953 |         1,789 |
| 要素を変更し、100 要素に `every` を使う                       |     1,544 |       2,532 |       2,145 |       1,207 |         1,963 |         1,943 |
| 値を 1 つ変更し、`Map.values()` で 100 個の値を合計する       |       648 |      10,182 |      10,177 |         538 |         8,389 |         8,493 |
| 内容が同じ 100 要素の Map 2 つを構造比較する                  |     3,527 |      21,451 |      22,062 |       3,473 |        19,850 |        19,505 |
| 20 段の `computed` の連鎖を更新する                           |     2,875 |       6,587 |       4,545 |       2,474 |         4,800 |         4,098 |
| 同じ入力に依存する 32 個の `computed` を更新して合計する      |     5,042 |       9,552 |       7,265 |       4,347 |         7,478 |         6,412 |
| 各 100 個の `box` を持つ 2 グループを切り替える               |     9,372 |      13,780 |      14,263 |       7,948 |        12,114 |        12,878 |
| 10 回の書き込みごとに `reaction` の副作用を 1 回実行する      |       121 |         408 |         306 |         106 |           328 |           254 |
| 10 個の `box` を読む `autorun` を開始して停止する             |     1,180 |       1,781 |       1,791 |       1,096 |         1,528 |         1,563 |
| `Map` の監視中のキーを 1 つ追加または削除する                 |       614 |       1,124 |         958 |         482 |           823 |           724 |
| 100 個のオブジェクトを含む配列を深く変換する                  |   147,983 |     251,258 |     196,744 |      97,790 |       194,399 |       129,029 |
| 100 個のオブジェクトを含む配列を `deep: false` で変換する     |     1,354 |       2,340 |       2,122 |       1,241 |         2,050 |         1,875 |
| 商品 100 点のカートの合計と割引額を再計算する                 |    13,192 |      23,817 |      23,435 |      11,448 |        17,536 |        17,673 |
| 検索語を変更して 1,000 件の商品を絞り込む                     |   115,611 |     141,340 |     147,128 |      83,908 |       119,675 |       122,328 |
| 1,000 行の中で選択する行を変更する                            |   173,214 |     281,516 |     236,077 |     124,630 |       230,107 |       199,500 |
| 1,000 行のうち表示する 20 行を 1 行ずらす                     |     2,007 |       3,602 |       3,249 |       1,593 |         2,622 |         2,550 |
| 1 項目を変更して 20 項目のフォームを検証する                  |     2,705 |       5,757 |       4,107 |       2,313 |         4,017 |         3,490 |
| 1,000 銘柄のうち 20 銘柄の価格を 1 回のアクションで更新する   |     5,573 |       9,862 |       6,630 |       4,702 |         8,173 |         5,801 |
| 入れ子のオブジェクトを含む 100 件のデータを `toJS` で複製する |   201,762 |     236,149 |     247,283 |     140,345 |       187,034 |       199,038 |

今回の測定では、Node.js と Chrome のどちらでも、全 45 ケースで xmob の処理時間の中央値が MobX 6.16.1 と MobX 7.1.11 の両方を下回りました。

同じビルドで再測定したところ、どちらの環境でも全 45 ケースで xmob が最速でした。各ケースで MobX の 2 つの測定値のうち短い方を xmob の測定値で割り、その比の幾何平均を求めました。上の表では Node.js で 1.73 倍、Chrome で 1.81 倍、再測定ではそれぞれ 1.78 倍と 1.82 倍でした。

`replace()` の速度は 100 要素の置き換えで測定しています。別の互換性テストで、150,000 要素を渡せることと、置き換え前の値が返ることを確認しています。

## コアのバンドルサイズを測定する {#bundle-size}

依存性注入を含む `@xmob/core` の全 65 エクスポートをまとめると、gzip 圧縮後のサイズは **7,997 バイト**です。上限は **8 KB（8,000 バイト）** です。各フレームワーク用のアダプターは含みません。

リポジトリのルートで `pnpm build`、続いて `pnpm size` を実行します。[検証スクリプト](../scripts/size.mjs)は esbuild でコードを ES2022 向けの ESM 形式にバンドルして最小化し、gzip のレベル 9 で圧縮します。

## 変更をローカルで確認する {#check-the-repository}

`pnpm check` はパッケージをビルドし、型と書式を検査し、テストを実行して gzip サイズの上限を確認します。`pnpm docs:build` はサンプルの型を検査して、埋め込みアプリを含むこのサイトをビルドします。各言語版のページ、セクション、リンク、サンプルも照合します。`pnpm docs:serve` を実行すると `/xmob/ja/` でプレビューできます。
