# 状態をどこに持たせるか {#choosing-a-lifetime}

まず、**どのコンポーネントがデータを使うか**、**いつデータをリセットしてよいか**を考えます。複数のコンポーネントが同じデータを使う場合は、データが必要な間ずっとマウントされている共通の親のうち、最も近いものを選びます。

| 目的                                           | データの保存先                                 |
| ---------------------------------------------- | ---------------------------------------------- |
| コンポーネントのインスタンスごとに状態を分ける | モデルのフィールド                             |
| 子孫と状態を共有する                           | コンポーネントのモデルに登録したサービス       |
| 再マウント後も状態を維持する                   | マウントされたままの共通の親に登録したサービス |

## コンポーネントごとに持つ状態 {#views-and-models}

`Review` の `pendingOnly` フィールドは未確認のファイルだけを表示するかどうかを決めます。フィルターは一覧ごとに独立しており、再マウントすると `pendingOnly` は `false` に戻ります。

`src/router.ts` にチェックを入れて **未確認のみ** を押すと、行が消えます。フィルターを解除すると、チェックが付いたまま行が戻ってきます。次に **リセット** を押すと、チェックが外れます。

<script setup>
import Examples from '../components/Examples.vue'
</script>

<Examples />

::: details `FileList` の JSX

<<< ../../examples/file-list.tsx

:::

## 子孫と共有するサービス {#dependency-injection}

絞り込みによって一部の `FileRow` がアンマウントされます。再マウント時に xmob は新しいモデルを作るため、以前のインスタンスの状態は失われます。

`ReviewedFiles` を `Review` に登録すると、`Row` の再マウント後も同じサービスを取得できます。`Review` ごとに `ReviewedFiles` のインスタンスは異なります。

::: details `Review`、`Row` と `ReviewedFiles`

<<< ../../examples/review.ts

:::

## 共通の親へのサービスの登録 {#project-state}

`Review` をアンマウントすると、ローカルの `ReviewedFiles` も解放されます。CSS でコンポーネントを非表示にすると両方のインスタンスが残ります。

`Review` を再マウントしても `ReviewedFiles` を維持するには、マウントされたままの親モデル `Project` にサービスを登録します。

```diff
 class Project {
+  reviewed = inject.scoped(ReviewedFiles);
 }

 export class Review {
-  private reviewed = inject.scoped(ReviewedFiles);
+  private reviewed = inject.get(ReviewedFiles);
   pendingOnly = false;
```

`Review` に `inject.scoped` を残すと、`Row` からも親のサービスが隠れます。`inject.get` なら両方のモデルが `Project` のインスタンスを使います。

<div id="subscriptions"></div>
<div id="server-rendering-and-client-work"></div>
<div id="microfrontends"></div>
<div id="application-modules"></div>
