# 状態をどこに持たせるか {#choosing-a-lifetime}

あるコンポーネントだけが使う値は、その[モデル](models.md)に持たせます。複数のコンポーネントで共有する場合は、データが必要な間マウントされ続ける共通の親を探します。その中で最も近い親に[サービスを登録します](di.md#register-providers)。

## フィルターは一覧ごとに独立している {#views-and-models}

[ファイル確認の例](examples.md)で **未確認のみ** を押すと、一覧のモデル `Review` の `pendingOnly` が切り替わります。同じページに一覧を 2 つ置くと、それぞれに `Review` のインスタンスが作られます。一方を絞り込んでも、もう一方にはすべてのファイルが表示されます。

## フィルターを解除してもチェックが残る理由 {#dependency-injection}

`src/router.ts` にチェックを入れて **未確認のみ** を押すと、行が消えます。フィルターを解除すると、チェックが付いたまま行が戻ってきます。

フィルターで行が非表示になると、そのコンポーネントはアンマウントされます。行のモデル `Row` にチェックの状態を持たせると、新しい行を作るときに確認済みかどうかが分からなくなります。

この例では `ReviewedFiles` というサービスに確認済みファイルのパスを保存します。一覧のモデルが `static providers = [ReviewedFiles]` で登録するので、一覧からも各行からも `inject(ReviewedFiles)` で同じインスタンスを取得できます。

- チェックを入れると `row.toggle()` がパスを `reviewed.paths` に追加し、外すと削除します。
- ゲッター `row.checked` はその集合にパスがあるかどうかを調べます。新しく作られた行でも確認済みと分かるのはこのためです。
- ゲッター `review.pending` はパスが集合にないファイルを返します。[カウンター](../examples/file-list.tsx)は `inject(Review)` で一覧のモデルを取得し、`review.pending.length` を表示します。

::: details 一覧と行のモデルのコード

<<< ../../examples/review.ts

:::

## タブを切り替えてもチェックを残す {#project-state}

プロジェクトのページに「ファイル」と「履歴」の 2 つのタブがあるとします。「履歴」に切り替えると一覧がアンマウントされ、そのサービスも破棄されます。「ファイル」に戻ると、同じファイルにまたチェックを入れることになります。

チェックを残すには、`ReviewedFiles` の登録先を `Review` からプロジェクトページのモデルに移します。タブを切り替えてもページはマウントされたままです。

```diff
 class Project {
+  static providers = [ReviewedFiles];
 }

 export class Review {
-  static providers = [ReviewedFiles];

   private reviewed = inject(ReviewedFiles);
   pendingOnly = false;
```

これで新しい一覧もプロジェクトから同じ `ReviewedFiles` を受け取るので、チェックが残ります。`pendingOnly` は引き続き一覧が持つため、フィルターは初期状態に戻ります。

**関連する例**

- <span id="subscriptions"></span>[別のファイルを選んだらリクエストを取り消す](reactions.md#restart-work-when-inputs-change)
- <span id="server-rendering-and-client-work"></span>[HTTP リクエストごとにインジェクターを作る](ssr.md#per-request-state)
- <span id="microfrontends"></span><span id="application-modules"></span>[パネル専用のカウンターを用意する](examples.md#connect-a-module)
