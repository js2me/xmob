# 動かして試す {#live-examples}

<script setup>
import Examples from '../components/Examples.vue'
import ReactTables from '../components/ReactTables.vue'
</script>

## 絞り込んでもチェックが残るのはなぜか {#file-review}

プルリクエストにはファイルが 5 件あります。`src/router.ts` にチェックを入れ、**未確認のみ** を押します。行は消えますが、**モデルに記録したファイル** にはファイル名が残ります。

<Examples />

絞り込みを解除すると、チェックが付いた行が戻ります。

ファイルにチェックを入れると、[一覧で共有するサービス](scopes.md#dependency-injection)が `ReviewedFiles.paths` にパスを追加します。xmob がこの集合の変更を追跡し、カウンターを更新します。絞り込みで行が非表示になってもパスは残ります。行を再作成すると、モデル `Row` がパスを見つけてチェックを復元します。

React 版と Solid 版で [JSX](../examples/file-list.tsx) と[モデル](../examples/review.ts)を共有しています。異なるのはエントリーポイントだけです。タブを切り替えるか **リセット** を押すとリストが再作成されます。

:::: details React と Solid のソースコード

::: code-group

<<< ../../examples/review.ts [モデル]

<<< ../../examples/file-list.tsx [ファイル一覧]

<<< ../../examples/react/main.tsx [React の起動]

<<< ../../examples/solid/main.tsx [Solid の起動]

<<< ../../examples/locale.ts [翻訳]

:::

ローカルでは `pnpm dev:react` または `pnpm dev:solid` を実行します。props の更新と親モデルへのアクセスは[コンポーネントのモデル](models.md)を参照してください。

::::

<div id="connect-a-microfrontend"></div>

## モジュールを再接続するとどちらのカウンターがリセットされるか {#connect-a-module}

アプリは **+1** を押した回数をすべて数えます。モジュールは接続後の回数だけを数えます。

**+1**、**モジュールを接続**、**+1** の順に押します。アプリは `2`、モジュールは `1` になります。

<Examples modules />

モジュールを切断して再接続します。アプリの値は `2` のままで、モジュールは `0` に戻ります。

接続するたびに新しい `Progress` インスタンスがアプリの値を `startedAt` に記録します。モジュールは現在の値から `startedAt` を引くため、接続直後は `0` になります。

:::: details アプリとモジュールのソースコード

::: code-group

<<< ../../examples/modules/progress.ts [モジュール]

<<< ../../examples/modules/main.ts [アプリ]

<<< ../../examples/modules/contracts.ts [トークン]

<<< ../../examples/modules/index.html [HTML]

<<< ../../examples/locale.ts [翻訳]

:::

`pnpm dev:modules` で[アプリ](../examples/modules/main.ts)と[モジュール](../examples/modules/progress.ts)をローカルで実行できます。キャンセルと後処理は[モジュールのガイド](modules.md)を参照してください。

::::

## React で 10,000 行を編集 — MobX 7 と xmob {#react-table}

**Stock threshold** スライダーで在庫数のしきい値を変えてください。棒グラフは、在庫数がしきい値を下回った商品の数を日ごとに示します。**MobX 7** から **xmob** に切り替えて、グラフの更新速度を比較してください。

`threshold` が変わるたびに、10,000 商品の在庫を 60 日分調べます。1 回の更新で 60 個の `ObservableMap` から 600,000 個の値を読み取ります。

<ReactTables />

**Table** を選んでセルを編集します。`Row` ごとに独自の `observer` があります。テーブルは 10,000 件をメモリーに保持し、表示範囲の行とその前後最大 6 行ずつを描画します。ライブラリを切り替えるとデータがリセットされます。

**Insert at start** または **Insert at end** で行を追加します。⠿ をドラッグするか、↑ と ↓ で 1 行ずつ移動できます。

::: code-group

<<< ../../examples/react-table/mobx.tsx [MobX 7]

<<< ../../examples/react-table/xmob.tsx [xmob]

<<< ../../examples/react-table/stock.tsx [stock.tsx]

<<< ../../examples/react-table/table.tsx [table.tsx]

:::
