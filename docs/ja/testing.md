# テストとデバッグ {#testing-and-troubleshooting}

新しい props を受け取ったときや購読を解除するときのモデルの動作は、コンポーネントをマウントせずにテストできます。画面の表示を調べるにはアプリと同じ Vite プラグインでビューを実行します。JSX の追跡、コンストラクターの変換、ハイドレーションも確認できます。

ブラウザーで再現できる不具合なら [Chrome DevTools の xmob](devtools.md) を開きます。マウント中のモデルを選び、フィールドを固定して、値が変わる操作を繰り返します。

## レンダリングせずに props の更新と後処理をテストする {#test-a-model-without-a-renderer}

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

`update` は props オブジェクトを維持しながらすべての props を一括で置き換えます。省略したキーが次のエフェクト実行前に消えることと、`destroy()` が最後の購読を解除することを確認します。

サービスが必要なモデルには `createModel` の第 3 引数で `providers` か親の `injector` を渡します。

## 破棄されたレンダリングで処理が始まらないことを確認する {#test-preparation-and-activation}

`deferred: true` でレンダリングの中断をテストできます。破棄されたレンダリングでは `onMount` もそのクリーンアップも実行されず、マウントされた場合はそれぞれ 1 回だけ実行されることを確認します。既定では `createModel` がすぐに `onMount` を呼びます。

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

| 症状                                                                         | 確認すること                                                                                                                                                    |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`xmob() needs Vite`](errors/1.md)                                           | アプリ、テスト、サーバーの各ビルドで `component` や `observer` をインポートするファイルを[プラグイン](vite.md)が処理しているか確認します。                      |
| 変更が画面に反映されない                                                     | JSX でフィールドを読みます。初期化時に保存したプリミティブ値は変わりません。`observable` が返したオブジェクトに書き込んでいるか確認します。                     |
| React コンポーネントが古いテキストを表示し続ける                             | 関数がプリミティブ値を直接返す場合は[明示的に追跡を有効にします](react.md#explicit-tracking)。                                                                  |
| モデルが以前の prop を使っている                                             | ゲッターか `autorun` で `this.props.id` を読みます。コンストラクターは一度しか動かないので、`id` から初期化したフィールドには最初の値が残ります。               |
| ブラウザー用のリクエストをサーバーが送る                                     | フィールド初期化時の `fetch`、戻り値を代入する呼び出し、独自クライアントを調べます。リクエストは [`onMount`](ssr.md#custom-startup-with-onmount) で開始します。 |
| [`No context`](errors/8.md)                                                  | コンストラクター内か `injector.run` の中で、最初の `await` より前に `inject` を呼びます。                                                                       |
| [`No provider …`](errors/11.md)                                              | ここか親にプロバイダーを登録します。両側が同じトークンオブジェクトか[共有トークン](modules.md#independent-bundles)を使っているか確認します。                    |
| [`Already destroyed`](errors/7.md) または `Injector destroyed`               | 待機中のコールバックを取り消します。次のサービスを要求する前に所有者の中断シグナルを確認します。                                                                |
| [`Circular computed`](errors/3.md) または [`Circular reaction`](errors/2.md) | 読み取りをたどり、ゲッターが自分自身を参照していないか、リアクションが自分の入力を書き換え続けていないか確認します。                                            |

## 本番のエラーを調べる {#production-error-codes}

ログに [`xmob 3`](errors/3.md) とあれば、計算用ゲッターが自分自身を読もうとしています。次の行の URL を開くか[エラー一覧](errors/index.md)で番号を探します。各ページに再現方法と修正例、必要に応じて使える診断用と修正用の AI プロンプトがあります。

開発ビルドでは詳細なメッセージと同じ URL が表示されます。本番ビルドでは URL の上に `xmob` と番号だけが表示され、[`enforceActions` の警告](actions.md#check-action-boundaries)は出ません。Vite などのブラウザー用バンドラーは `process.env.NODE_ENV` でモードを選びます。グローバルな `process` のないブラウザーで直接インポートすると本番モードになります。

どちらのビルドでもアプリのコードが投げたエラーと `WHEN_ABORTED`、`WHEN_CANCELLED`、`WHEN_TIMEOUT`、`FLOW_CANCELLED` のメッセージは維持されます。

## xmob と MobX の更新を比較する {#compare-reactivity-with-mobx}

ゲッターが 2 回動いても `autorun` が出力する合計は正しいことがあります。[リアクティビティのテスト](../tests/reactivity/computed.test.ts)では余分な処理を見つけるために、ゲッターの呼び出し回数を数え、各 `autorun` を個別に記録します。[一括更新時のキャッシュのテスト](../tests/reactivity/computed-batch.test.ts)では、書き込み前後やネストしたアクション内で同じオブジェクトが返るかも調べます。

- xmob をテストするには `pnpm build && pnpm exec vitest run tests/reactivity` を実行します。
- `pnpm test:mobx` はコアをビルドし、xmob、MobX 6、MobX 7 それぞれの Vitest プロジェクトで同じテストを実行します。名前が変わったエクスポートには [MobX 7 アダプター](../scripts/mobx/mobx7.mjs)が対応します。

このコマンドはさらに [自動生成した 100 個の依存グラフ](../scripts/mobx/graphs.mjs)で、値、ゲッターの呼び出し回数、`autorun` の実行履歴を比較します。半数のグラフはボックスだけを読み取ります。残りはオブジェクトのフィールド、配列の要素、Map の値に加え、Set に要素があるかどうかも調べます。より多くのグラフを調べるには、ビルド後に `node scripts/mobx/graphs.mjs 5000` を実行します。`pnpm compare:mobx` はライブラリ間の[既知の動作の違い](../scripts/mobx/differences.mjs)を別に表示します。

CI は `pnpm check` と `pnpm test:mobx` を実行します。xmob 固有の機能に依存するテストは `tests/reactivity` の外に置きます。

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

準備、終了処理、検証は測定に含めません。各ケースで結果と購読者の実行回数を確認するので、更新が抜けるとテストは失敗します。

ほかの負荷がないマシンで同じ実行の結果を比べます。差が小さい場合は再測定してください。測っているのは 1 つのエンジンでの同期 JavaScript です。レンダリング、DOM の更新、起動、メモリは別に測ります。CI でも動作とバンドルサイズは別に確認します。

### 1 回の測定結果 {#example-results}

Linux と Intel Core i9-10900 の環境で、ローカルビルドの xmob（グラフプロトコル 4）、MobX 6.16.1、MobX 7.1.11 を測定しました。Node.js 24.15.0 とヘッドレス Chrome 158.0.8127.107 はどちらも V8 を使います。各セルは同期リアクションを含む 1 操作の所要時間の中央値（ナノ秒）です。計測中はほかのプロセスも CPU を使用していました。小さな差はバックグラウンドの負荷による可能性があります。

| 操作                                                       | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| ---------------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| ストアを作成して 1 フィールドを読む                        |     1,624 |       1,834 |       1,739 |       1,102 |         1,307 |         1,189 |
| 購読者なしで加算                                           |       163 |         271 |         221 |         121 |           208 |           158 |
| `autorun` 1 件で加算                                       |       381 |         582 |         450 |         297 |           407 |           352 |
| `computed` と `autorun` で加算                             |       608 |         975 |         682 |         459 |           642 |           536 |
| 購読者 100 件で加算                                        |    15,164 |      25,498 |      17,423 |      13,559 |        18,725 |        14,871 |
| ボックスに 20 回まとめて書き込む                           |       289 |         903 |         448 |         284 |           814 |           322 |
| Map の 100 キー中 1 つを更新                               |       301 |         501 |         390 |         283 |           395 |           323 |
| 100 項目の合計を再計算                                     |     1,057 |       2,142 |       1,771 |         817 |         1,593 |         1,508 |
| `Set` を更新して 100 個の文字列を絞り込む                  |     1,885 |       2,351 |       2,079 |       1,464 |         1,623 |         1,592 |
| 100 項目に map を適用                                      |     1,209 |       2,103 |       1,743 |       1,025 |         1,560 |         1,456 |
| 100 項目を絞り込む                                         |     1,732 |       2,788 |       2,382 |       1,443 |         2,285 |         2,145 |
| `find` で 100 番目の要素を見つける                         |     1,682 |       2,397 |       2,125 |       1,312 |         1,927 |         1,796 |
| 100 項目に `forEach` を実行                                |     1,647 |       2,524 |       2,131 |       1,374 |         2,031 |         1,884 |
| 1 フィールドを変更し 100 個のオブジェクトの `price` を合計 |     9,058 |      11,758 |      12,121 |       6,812 |         9,195 |         9,160 |
| 1 つの `autorun` で 100 ボックスを読む                     |     1,903 |       3,009 |       3,223 |       1,759 |         2,737 |         2,926 |
| 1 つの `autorun` で 1,000 ボックスを読む                   |    18,043 |      26,852 |      28,360 |      16,068 |        24,275 |        27,086 |
| 購読のない `computed` を読む                               |        24 |          83 |          62 |          15 |            72 |            58 |
| 購読のない 100 個のボックスの合計を読む                    |       464 |       3,176 |       2,303 |         427 |         3,081 |         2,227 |
| `keepAlive` を指定した `computed` を読む                   |         6 |          15 |           7 |           6 |            12 |             9 |
| 100 個のボックスを読む順序を反転する                       |     1,971 |       3,303 |       3,361 |       1,849 |         2,843 |         3,059 |
| 100 回の読み取りのたびに同じボックスを読む                 |     2,689 |       3,903 |       4,193 |       2,277 |         3,431 |         3,657 |
| 配列の 100 要素を置き換える                                |     1,014 |       3,951 |       2,036 |         731 |         3,285 |         1,756 |
| 100 要素の配列で `push` の直後に `shift` を呼ぶ            |       956 |       1,812 |       1,089 |         695 |         1,259 |           795 |
| 要素を変更し、100 要素に `findLastIndex` を使う            |     2,071 |       2,492 |       2,077 |       1,693 |         1,909 |         1,795 |
| 要素を変更し、100 要素に `findIndex` を使う                |     1,529 |       2,570 |       2,106 |       1,232 |         1,969 |         1,824 |
| 要素を変更し、100 要素に `findLast` を使う                 |     2,069 |       2,673 |       2,212 |       1,754 |         1,931 |         1,852 |
| 要素を変更し、100 要素に `some` を使う                     |     1,506 |       2,484 |       2,110 |       1,252 |         1,896 |         1,864 |
| 要素を変更し、100 要素に `every` を使う                    |     1,554 |       2,472 |       2,204 |       1,258 |         2,008 |         1,861 |
| 値を 1 つ変更し、`Map.values()` で 100 個の値を合計する    |       744 |       9,610 |       9,776 |         673 |         8,262 |         8,675 |
| 内容が同じ 100 要素の Map 2 つを構造比較する               |     3,499 |      21,224 |      20,638 |       3,579 |        19,884 |        19,439 |

今回の測定では、Node.js と Chrome の両方で、30 項目すべての処理時間の中央値が MobX 7.1.11 よりも xmob の方が小さくなりました。`replace()` の速度は 100 要素の置き換えで測定しています。別の互換性テストで、150,000 要素を渡せることと、置き換え前の値が返ることを確認しています。

## 変更をローカルで確認する {#check-the-repository}

`pnpm check` はパッケージをビルドし、型と書式を検査し、テストを実行して gzip サイズの上限を確認します。`pnpm docs:build` はサンプルの型を検査して、埋め込みアプリを含むこのサイトをビルドします。`pnpm docs:serve` を実行すると `/xmob/` でプレビューできます。
