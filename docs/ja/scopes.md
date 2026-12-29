# 状態をどこに持たせるか {#choosing-a-lifetime}

まず、**どのコンポーネントがデータを使うか**、**いつデータをリセットしてよいか**を考えます。複数のコンポーネントが同じデータを使う場合は、データが必要な間ずっとマウントされている共通の親のうち、最も近いものを選びます。

| 目的                                   | データの保存先                       |
| -------------------------------------- | ------------------------------------ |
| ファイル一覧ごとに絞り込み条件を変える | 一覧のモデル                         |
| 絞り込んでもチェックを残す             | 一覧に登録したサービス               |
| タブを切り替えてもチェックを残す       | プロジェクトページに登録したサービス |

## コンポーネントごとに持つ状態 {#views-and-models}

同じページにある 2 つの一覧に別々のフィルターを適用できます。再マウント時にリセットしたい場合は、一覧のモデルにフィルターを持たせます。

`src/router.ts` にチェックを入れて **未確認のみ** を押すと、行が消えます。フィルターを解除すると、チェックが付いたまま行が戻ってきます。次に **リセット** を押すと、チェックが外れます。

<script setup>
import Examples from '../components/Examples.vue'
</script>

<Examples review-only />

::: details フィルターボタンと一覧のモデルの関係

<<< ../../examples/file-list.tsx

:::

## 一覧と各行で共有するサービス {#dependency-injection}

フィルターで行がコンポーネントツリーから外れます。フィルターを解除すると、xmob はその行のモデル `Row` を新しく作ります。チェックの状態を以前の `Row` に保存していたら、この時点で失われます。

チェック状態を 1 つの一覧だけで使うなら、その一覧のモデルに保存します。複数の一覧で使う可能性があれば専用のサービスに分けます。行のコードを変えずに、後からサービスを共通の親に移せます。

::: details 一覧と行のモデル、サービスのコード

<<< ../../examples/review.ts

:::

## ページに状態を持たせる場合 {#project-state}

プロジェクトのページに「ファイル」と「履歴」の 2 つのタブがあるとします。「履歴」に切り替えたときに一覧がアンマウントされると、チェックは消えます。CSS で一覧を隠すだけなら、チェックは残ります。

一覧がアンマウントされてもチェックを残すには、`ReviewedFiles` の登録先をプロジェクトページのモデル `Project` に移します。タブを切り替えてもページはマウントされたままです。

```diff
 class Project {
+  reviewed = inject.scoped(ReviewedFiles);
 }

 export class Review {
-  private reviewed = inject.scoped(ReviewedFiles);
+  private reviewed = inject.get(ReviewedFiles);
   pendingOnly = false;
```

行のコードはそのまま使えます。一覧に `scoped` を残すと、すべての行からページのサービスが見えなくなります。

「ファイル」タブに戻ると、チェックは残り、フィルターはリセットされます。

<div id="subscriptions"></div>
<div id="server-rendering-and-client-work"></div>
<div id="microfrontends"></div>
<div id="application-modules"></div>
