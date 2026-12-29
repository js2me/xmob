# 動かして試す {#live-examples}

ファイルを 2 件チェックすると、カウンターに **残り 3 件** と表示されます。**未確認のみ** を押すと、その 3 件だけが残ります。Solid タブでも試してみてください。タブを切り替えるか **リセット** を押すと、チェックがすべて外れます。

<script setup>
import Examples from '../components/Examples.vue'
import ReactTables from '../components/ReactTables.vue'
</script>

<Examples />

## React と Solid で共有する JSX {#file-review}

React 版と Solid 版で [JSX](../examples/file-list.tsx) と[モデル](../examples/review.ts)を共有しています。異なるのはエントリーポイントだけです。

各 `Row` は親の `Review` から[共通の `ReviewedFiles` インスタンス](scopes.md#dependency-injection)を取得します。絞り込みで `Row` がアンマウントされてもサービスの状態は残ります。

::: code-group

<<< ../../examples/file-list.tsx [共通の JSX]

<<< ../../examples/review.ts [モデル]

<<< ../../examples/locale.ts [言語]

<<< ../../examples/react/main.tsx [React の起動]

<<< ../../examples/solid/main.tsx [Solid の起動]

:::

ローカルでは `pnpm dev:react` または `pnpm dev:solid` を実行します。props の更新と親モデルへのアクセスは[コンポーネントのモデル](models.md)を参照してください。

<div id="connect-a-microfrontend"></div>

## 再接続後のモジュールの状態 {#connect-a-module}

**モジュール** タブで **次のファイルを確認** を 1 回押し、**進捗パネルを接続** にチェックを入れます。

**次のファイルを確認** をさらに 2 回押してモジュールを切断し、再接続します。共有値は 3 のままです。新しい `Progress` インスタンスは 0 から始まります。

::: code-group

<<< ../../examples/modules/main.ts [アプリ]

<<< ../../examples/modules/progress.ts [パネル]

<<< ../../examples/modules/contracts.ts [トークン]

<<< ../../examples/locale.ts [言語]

:::

`pnpm dev:modules` で[アプリ](../examples/modules/main.ts)と[モジュール](../examples/modules/progress.ts)をローカルで実行できます。キャンセルと後処理は[モジュールのガイド](modules.md)を参照してください。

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
