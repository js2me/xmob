# 動かして試す {#live-examples}

ファイルを 2 件チェックすると、カウンターに **残り 3 件** と表示されます。**未確認のみ** を押すと、その 3 件だけが残ります。Solid タブでも試してみてください。タブを切り替えるか **リセット** を押すと、チェックがすべて外れます。

<script setup>
import Examples from '../components/Examples.vue'
</script>

<Examples />

## ファイル一覧の仕組み {#file-review}

React 版と Solid 版で [JSX](../examples/file-list.tsx) と[モデル](../examples/review.ts)を共有しています。異なるのはエントリーポイントだけです。

フィルターを有効にしてファイルにチェックを入れ、フィルターを解除してください。行が消えても[一覧がチェック状態を保持する](scopes.md#dependency-injection)ため、再表示された行にはチェックが残っています。

::: code-group

<<< ../../examples/file-list.tsx [共通の JSX]

<<< ../../examples/review.ts [モデル]

<<< ../../examples/locale.ts [言語]

<<< ../../examples/react/main.tsx [React の起動]

<<< ../../examples/solid/main.tsx [Solid の起動]

:::

コードを変更して試すには `pnpm dev:react` または `pnpm dev:solid` を実行します。行が新しい props を受け取り、親を見つける仕組みは[コンポーネントのモデル](models.md)で説明します。

<div id="connect-a-microfrontend"></div>

## 独自のカウンターを持つパネル {#connect-a-module}

**モジュール** タブで **次のファイルを確認** を 1 回押し、**進捗パネルを接続** にチェックを入れます。アプリではすでに 1 件確認済みですが、パネルは 0 件から数え始めます。

さらに 2 件確認すると、アプリは 3 件、パネルは 2 件になります。パネルを切断してから接続し直してください。アプリは 3 件のままで、パネルは 0 件に戻ります。パネルが数えるのは接続後に確認したファイルだけです。

::: code-group

<<< ../../examples/modules/main.ts [アプリ]

<<< ../../examples/modules/progress.ts [パネル]

<<< ../../examples/modules/contracts.ts [トークン]

<<< ../../examples/locale.ts [言語]

:::

[アプリ](../examples/modules/main.ts)や[パネル](../examples/modules/progress.ts)をローカルで変更するには `pnpm dev:modules` を実行します。読み込みを途中で取り消す方法や、パネルを閉じるときにリソースを解放する方法は[モジュールの読み込みと切り離し](modules.md)を参照してください。
