# infiniteQuery

`@xmob/queries` の `infiniteQuery(source)` は `InfiniteQuery<TPage, TPageParam, TError>` を返します。全ページと各ページのカーソルを 1 つのキャッシュキーで管理します。

```ts
import { createQueryClient, infiniteQuery } from '@xmob/queries';

const client = createQueryClient();
const rows = ['Ada', 'Lin', 'Sam'];
const list = infiniteQuery({
  client,
  key: ['people', 'pages'],
  initialPageParam: 0,
  fn: ({ pageParam }) => rows.slice(pageParam, pageParam + 2),
  getNextPageParam: (last, pages, offset) => (last.length === 2 ? offset + 2 : null),
});

try {
  await list.refetch();
  if (list.hasNextPage) await list.fetchNextPage();
  console.log(list.data?.pages.flat()); // ['Ada', 'Lin', 'Sam']
} finally {
  list.destroy();
  client.destroy();
}
```

この例のカーソルはページの最初の項目のインデックスです。`pageParam: 0` で `Ada` と `Lin`、`pageParam: 2` で `Sam` を取得します。2 ページ目は 1 件だけなので、`getNextPageParam` は `null` を返します。

## オプション {#options}

`InfiniteQueryOptions` または監視対象の入力を読んでオプションか `null` を返す関数を渡します。[`query` のオプション](query.md#source-and-options)をもとに、ページ分割したデータ専用のキーを用意します。フィルターはキーに含め、カーソルは `pageParam` で別に渡します。

- `initialPageParam` は最初のカーソルです。
- `fn({ key, signal, pageParam, direction })` は 1 ページ分を読み込みます。`direction` で進む方向が `'forward'` か `'backward'` か分かります。
- `getNextPageParam(last, pages, lastParam, pageParams)` から次のカーソルを返します。逆方向の `getPreviousPageParam` は最後のページの代わりに最初のページとそのカーソルを受け取ります。その方向にページがなければ `null` または `undefined` を返します。
- `maxPages` には 0 以上の整数を指定します。上限に達してからページを追加すると、反対側の端の 1 ページが削除されます。すべてのページを残すには上限を省略するか 0 にします。

## ページを追加で読み込む、一覧を更新する {#result}

`data`（`InfiniteData<TPage, TPageParam>`）の `pageParams[i]` は `pages[i]` に対応するカーソルです。`hasNextPage` が `true` なら `fetchNextPage()` を呼びます。逆方向は `hasPreviousPage` を確認して `fetchPreviousPage()` を呼びます。どちらの場合も、返された Promise から更新後のデータを受け取れます。

読み込み中かどうかは `isFetchingNextPage` と `isFetchingPreviousPage` で、失敗したかどうかは `isFetchNextPageError` と `isFetchPreviousPageError` で確認します。

`refetch()` はキャッシュに残っている先頭のカーソルから読み込みを始めます。残りのカーソルは読み進めながら計算し直し、要求した全ページの読み込みに成功してから一覧を差し替えます。
