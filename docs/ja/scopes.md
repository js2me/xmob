# 状態をどこに持たせるか {#choosing-a-lifetime}

まず、**どのコンポーネントがデータを使うか**、**いつデータをリセットしてよいか**を考えます。複数のコンポーネントが同じデータを使う場合は、データが必要な間ずっとマウントされている共通の親のうち、最も近いものを選びます。

| 目的                                   | データの保存先                       |
| -------------------------------------- | ------------------------------------ |
| ファイル一覧ごとに絞り込み条件を変える | 一覧のモデル                         |
| 絞り込んでもチェックを残す             | 一覧に登録したサービス               |
| タブを切り替えてもチェックを残す       | プロジェクトページに登録したサービス |

## コンポーネントごとに持つ状態 {#views-and-models}

ファイル一覧はフィルターの設定をモデル `Review` の `pendingOnly` フィールドに保存します。xmob は一覧がマウントされるたびに `Review` のインスタンスを作ります。同じページに一覧が 2 つあっても、それぞれ別の条件で絞り込めます。

`src/router.ts` にチェックを入れて **未確認のみ** を押すと、行が消えます。フィルターを解除すると、チェックが付いたまま行が戻ってきます。次に **リセット** を押すと、チェックが外れます。

<script setup>
import Examples from '../components/Examples.vue'
</script>

<Examples review-only />

::: details フィルターボタンと一覧のモデルの関係

`component(Review, view)` でコンポーネント `FileList` を作成します。xmob は関数 `view` に一覧のモデルを渡します。ボタンを押すと `review.toggleFilter` が `pendingOnly` を切り替え、一覧には `review.visible` に含まれるファイルが表示されます。

<<< ../../examples/file-list.tsx

:::

## 一覧と各行で共有するサービス {#dependency-injection}

フィルターで行がコンポーネントツリーから外れます。フィルターを解除すると、xmob はその行のモデル `Row` を新しく作ります。チェックの状態を以前の `Row` に保存していたら、この時点で失われます。

一覧はマウントされたままです。`Review` にチェックの状態を保存し、各行が `inject(Review)` で一覧のモデルを取得する方法もあります。この例では、後で一覧がなくなってもチェックを残せるように、専用のサービス `ReviewedFiles` を使います。

一覧のモデルに `static providers = [ReviewedFiles]` と宣言すると、一覧ごとに専用のサービスが用意されます。一覧とその中の各行は `inject(ReviewedFiles)` で同じインスタンスを取得します。

チェックを入れると、行がファイルのパスを `reviewed.paths` に追加します。フィルターはこの集合に含まれるファイルを非表示にします。行が再び表示されるとき、ゲッター `checked` は同じ集合にパスがあることを確認して `true` を返します。

**リセット** を押すか、React と Solid を切り替えると、実例が最初からやり直しになります。新しい一覧のサービスにはまだパスが登録されていないので、すべてのチェックが外れます。

::: details 一覧と行のモデル、サービスのコード

<<< ../../examples/review.ts

:::

## ページに状態を持たせる場合 {#project-state}

プロジェクトのページに「ファイル」と「履歴」の 2 つのタブがあるとします。「履歴」に切り替えたときに一覧がアンマウントされると、チェックは消えます。CSS で一覧を隠すだけなら、チェックは残ります。

一覧がアンマウントされてもチェックを残すには、`ReviewedFiles` の登録先をプロジェクトページのモデル `Project` に移します。タブを切り替えてもページはマウントされたままです。

```diff
 class Project {
+  static providers = [ReviewedFiles];
 }

 export class Review {
-  static providers = [ReviewedFiles];

   private reviewed = inject(ReviewedFiles);
   pendingOnly = false;
```

`inject(ReviewedFiles)` の呼び出しはそのままです。検索は現在のモデルから親へと進みます。`Review` にも登録を残すと、`Project` にたどり着く前に一覧専用のサービスが見つかります。

これで「ファイル」に戻ってもチェックが残ります。同じ `Project` 配下の一覧はすべてチェックの状態を共有します。`pendingOnly` は引き続き一覧ごとに持つため、一覧が再びマウントされるとフィルターは初期状態に戻ります。

<div id="subscriptions"></div>
<div id="server-rendering-and-client-work"></div>
<div id="microfrontends"></div>
<div id="application-modules"></div>
