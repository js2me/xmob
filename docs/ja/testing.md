# テストとデバッグ {#testing-and-troubleshooting}

新しい props を受け取ったときや購読を解除するときのモデルの動作は、コンポーネントをマウントせずにテストできます。画面の表示を調べるにはアプリと同じ Vite プラグインでビューを実行します。JSX の追跡、コンストラクターの変換、ハイドレーションも確認できます。

ブラウザーで再現できる不具合なら [Chrome DevTools の xmob](devtools.md) を開きます。マウント中のモデルを選び、フィールドを固定して、値が変わる操作を繰り返します。

## 行が前のファイルを閉じるか確認する {#test-a-model-without-a-renderer}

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

`row.update({ file: 'b.ts' })` は props を一括で置き換えます。オブジェクト自体は同じままで、渡さなかった `prefix` が削除されます。ログに `open src/b.ts` が出ず `open b.ts` と出るのはこのためです。最後の `close b.ts` から `destroy()` が購読を解除したことが分かります。

サービスが必要なモデルには `createModel` の第 3 引数で `providers` か親の `injector` を渡します。

## 破棄されたレンダリングで処理が始まらないことを確認する {#test-preparation-and-activation}

通常、`createModel` はすぐに `onMount` を呼びます。`{ deferred: true }` を使うと独自レンダラーの 2 つの経路をテストできます。モデルを破棄する経路では有効化する前に `destroy()` を呼びます。描画を確定する経路では `injector.activate()` を呼び、後でアンマウント時に `destroy()` を呼びます。`start` と `stop` が呼ばれるのは後者だけです。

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

測定には更新に伴う同期処理も含みます。Map のキーを 1 つ更新すると、その購読者が実行されます。一括更新のテストでは 1 つのボックスに 20 回書き込み、購読者は 1 回だけ動きます。ファイルのテストでは監視可能な Set 内のパスの有無を切り替えて 100 個のファイル名を絞り込みます。

Map を走査するテストでは、既存のキーの値を 1 つ更新し、`computed` で 100 個の値を合計します。`findIndex`、`findLast`、`findLastIndex`、`some`、`every` のテストでは、判定関数を全 100 要素に適用します。結果を確定できる要素は走査順で最後にあるか、存在しません。

`keepAlive` の有無による `computed` の直接読み取り、依存先の繰り返し読み取りと順序変更、配列操作も測定します。価格のテストでは 1 件を変更するたびにゲッターが 100 件を合計します。別の 2 つのテストでは、1 つの `autorun` が毎回 100 個または 1,000 個の独立したボックスを合計します。

読み取る順序がなぜ重要なのでしょうか。各リアクションは依存先とそのバージョンの一覧を保持しています。次も同じ順で読めば、xmob は購読を再利用し、変わったバージョンだけを更新できます。合計時には依然としてすべての項目を読みます。一覧には依存先ごとにメモリが必要で、順序が変わると短縮できる時間は減ることがあります。

準備、終了処理、検証は測定に含めません。各ケースで結果と購読者の実行回数を確認するので、更新が抜けるとテストは失敗します。

ほかの負荷がないマシンで同じ実行の結果を比べます。差が小さい場合は再測定してください。測っているのは 1 つのエンジンでの同期 JavaScript です。レンダリング、DOM の更新、起動、メモリは別に測ります。CI でも動作とバンドルサイズは別に確認します。

### 1 回の測定結果 {#example-results}

Linux と Intel Core i9-10900 の環境で、ローカルビルドの xmob（グラフプロトコル 4）、MobX 6.16.1、MobX 7.1.7 を測定しました。Node.js 24.15.0 とヘッドレス Chrome 158.0.8127.107 はどちらも V8 を使います。各セルは同期リアクションを含む 1 操作の所要時間の中央値（ナノ秒）です。計測中はほかのプロセスも CPU を使用していました。小さな差はバックグラウンドの負荷による可能性があります。

| 操作                                                    | Node xmob | Node MobX 6 | Node MobX 7 | Chrome xmob | Chrome MobX 6 | Chrome MobX 7 |
| ------------------------------------------------------- | --------: | ----------: | ----------: | ----------: | ------------: | ------------: |
| ストアを作成して 1 フィールドを読む                     |     1,805 |       1,906 |       1,805 |       1,247 |         1,329 |         1,215 |
| 購読者なしで加算                                        |       169 |         268 |         207 |         120 |           220 |           156 |
| `autorun` 1 件で加算                                    |       307 |         590 |         437 |         234 |           415 |           341 |
| `computed` と `autorun` で加算                          |       478 |       1,024 |         699 |         391 |           656 |           567 |
| 購読者 100 件で加算                                     |    12,278 |      26,453 |      18,311 |      10,299 |        19,620 |        15,449 |
| ボックスに 20 回まとめて書き込む                        |       207 |         923 |         458 |         202 |           862 |           328 |
| Map の 100 キー中 1 つを更新                            |       212 |         501 |         365 |         205 |           418 |           313 |
| 100 項目の合計を再計算                                  |       903 |       2,187 |       1,829 |         685 |         1,660 |         1,562 |
| パスを切り替えて 100 ファイルを絞り込む                 |     1,895 |       2,406 |       2,154 |       1,453 |         1,709 |         1,620 |
| 100 項目に map を適用                                   |     1,075 |       2,099 |       1,850 |       1,288 |         1,611 |         1,498 |
| 100 項目を絞り込む                                      |     1,604 |       2,810 |       2,413 |       1,385 |         2,215 |         2,072 |
| `find` で 100 番目の要素を見つける                      |     1,419 |       2,497 |       2,127 |       1,161 |         1,982 |         1,850 |
| 100 項目に `forEach` を実行                             |     1,473 |       2,482 |       2,216 |       1,252 |         2,072 |         1,943 |
| 価格を変更し 100 商品分を合計                           |     8,063 |      11,542 |      11,378 |       6,632 |         9,325 |         9,122 |
| 1 つの `autorun` で 100 ボックスを読む                  |     1,507 |       3,061 |       3,019 |       1,561 |         2,849 |         2,643 |
| 1 つの `autorun` で 1,000 ボックスを読む                |    18,441 |      27,663 |      26,952 |      15,741 |        24,969 |        24,115 |
| 購読のない `computed` を読む                            |        27 |          84 |          58 |          18 |            70 |            52 |
| 購読のない 100 個のボックスの合計を読む                 |       499 |       2,911 |       1,822 |         461 |         3,154 |         1,710 |
| `keepAlive` を指定した `computed` を読む                |         6 |          14 |           8 |           7 |            12 |             9 |
| 100 個のボックスを読む順序を反転する                    |     4,458 |       3,211 |       3,039 |       4,483 |         2,910 |         2,756 |
| 100 回の読み取りのたびに同じボックスを読む              |     8,980 |       3,922 |       3,809 |       9,045 |         3,524 |         3,142 |
| 配列の 100 要素を置き換える                             |    34,762 |       3,743 |       2,033 |      25,867 |         3,546 |         1,856 |
| 100 要素の配列で `push` の直後に `shift` を呼ぶ         |     1,526 |       1,646 |       1,070 |       1,020 |         1,257 |           833 |
| 要素を変更し、100 要素に `findLastIndex` を使う         |     1,951 |       2,466 |       2,126 |       1,763 |         1,954 |         1,824 |
| 要素を変更し、100 要素に `findIndex` を使う             |     1,460 |       2,554 |       2,153 |       1,195 |         2,012 |         1,885 |
| 要素を変更し、100 要素に `findLast` を使う              |     1,964 |       2,567 |       2,213 |       1,774 |         2,022 |         1,867 |
| 要素を変更し、100 要素に `some` を使う                  |     1,440 |       2,555 |       2,144 |       1,170 |         2,009 |         1,891 |
| 要素を変更し、100 要素に `every` を使う                 |     1,446 |       2,537 |       2,177 |       1,188 |         2,078 |         1,891 |
| 値を 1 つ変更し、`Map.values()` で 100 個の値を合計する |       640 |       9,860 |       9,944 |         594 |         8,772 |         8,077 |
| 内容が同じ 100 要素の Map 2 つを構造比較する            |     2,480 |      21,350 |      21,902 |       2,523 |        20,520 |        19,992 |

どちらの環境でも、Map を更新して値を合計する処理は、xmob が MobX の両バージョンより高速でした。配列の 100 要素を置き換える処理と、別の値を読むたびに同じボックスを読み直す処理は、MobX の方が高速でした。通常の拡張可能な配列では、xmob はネイティブの `shift()` を 1 回呼び出して要素を移動します。

## 変更をローカルで確認する {#check-the-repository}

`pnpm check` はパッケージをビルドし、型と書式を検査し、テストを実行して gzip サイズの上限を確認します。`pnpm docs:build` はサンプルの型を検査して、埋め込みアプリを含むこのサイトをビルドします。`pnpm docs:serve` を実行すると `/xmob/` でプレビューできます。
