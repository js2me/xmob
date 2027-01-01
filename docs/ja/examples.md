# 動かして試す {#live-examples}

<script setup>
import Examples from '../components/Examples.vue'
import ReactTables from '../components/ReactTables.vue'
</script>

## 絞り込んでもチェックが残るのはなぜか {#file-review}

`src/router.ts` にチェックを入れ、**未確認のみ** を押します。行が非表示になってもモデルにはファイル名が残ります。絞り込みを解除するとチェックが付いた行が戻ります。

<Examples />

各 `Row` は親の `Review` から[共通の `ReviewedFiles` インスタンス](scopes.md#dependency-injection)を取得します。絞り込みで `Row` がアンマウントされてもサービスの状態は残ります。

React 版と Solid 版で [JSX](../examples/file-list.tsx) と[モデル](../examples/review.ts)を共有しています。異なるのはエントリーポイントだけです。 タブを切り替えるか **リセット** を押すとリストが再作成されます。

:::: details React と Solid のソースコード

::: code-group

<<< ../../examples/file-list.tsx [共通の JSX]

<<< ../../examples/review.ts [モデル]

<<< ../../examples/locale.ts [言語]

<<< ../../examples/react/main.tsx [React の起動]

<<< ../../examples/solid/main.tsx [Solid の起動]

:::

ローカルでは `pnpm dev:react` または `pnpm dev:solid` を実行します。props の更新と親モデルへのアクセスは[コンポーネントのモデル](models.md)を参照してください。

::::

<div id="connect-a-microfrontend"></div>

## モジュールを再接続するとどちらのカウンターがリセットされるか {#connect-a-module}

アプリは **+1** を押した回数をすべて数えます。モジュールは接続後の回数だけを数えます。

**+1**、**モジュールを接続**、**+1** の順に押します。アプリは `2`、モジュールは `1` になります。モジュールを切断して再接続します。

<Examples modules />

アプリの値は `2` のままです。接続するたびに新しい `Progress` インスタンスがアプリの値を `startedAt` に記録します。モジュールは現在の値から `startedAt` を引くため、接続直後は `0` になります。

:::: details アプリとモジュールのソースコード

::: code-group

<<< ../../examples/modules/main.ts [アプリ]

<<< ../../examples/modules/progress.ts [モジュール]

<<< ../../examples/modules/contracts.ts [トークン]

<<< ../../examples/modules/index.html [HTML]

<<< ../../examples/locale.ts [言語]

:::

`pnpm dev:modules` で[アプリ](../examples/modules/main.ts)と[モジュール](../examples/modules/progress.ts)をローカルで実行できます。キャンセルと後処理は[モジュールのガイド](modules.md)を参照してください。

::::

## React で 10,000 行を編集 — MobX 7 と xmob {#react-table}

スライダーを動かし、**MobX 7** と **xmob** を切り替えて比較します。`threshold` が変わるたびにグラフは各 10,000 件の `ObservableMap` を 60 個走査します。1 回の更新で読み取る値は 600,000 個です。

<ReactTables />

**Table** を選んでセルを編集します。`Row` ごとに独自の `observer` があります。テーブルは 10,000 件をメモリーに保持し、表示範囲の行とその前後最大 6 行ずつを描画します。ライブラリを切り替えるとデータがリセットされます。

**Insert at start** または **Insert at end** で行を追加します。⠿ をドラッグするか、↑ と ↓ で 1 行ずつ移動できます。

::: code-group

<<< ../../examples/react-table/mobx.tsx [MobX 7]

<<< ../../examples/react-table/xmob.tsx [xmob]

<<< ../../examples/react-table/stock.tsx [stock.tsx]

<<< ../../examples/react-table/table.tsx [table.tsx]

:::
