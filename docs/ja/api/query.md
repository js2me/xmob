# query

`@xmob/queries` の `query(source)` はリアクティブな `Query<TData, TError>` を返します。2 つのコンポーネントで同じクライアントとキーを使うと、1 つのキャッシュエントリを共有します。リクエストが進行中なら、両方がその結果を待てます。

```ts
import { createQueryClient, query } from '@xmob/queries';

const client = createQueryClient();
const project = query({
  client,
  key: ['project', 42],
  fn: async () => ({ title: 'Docs' }),
  enabled: false,
});

try {
  await project.refetch();
  console.log(project.data?.title); // Docs
} finally {
  project.destroy();
  client.destroy();
}
```

この例では `enabled: false` で自動取得を無効にしています。`await project.refetch()` の後、`project.data` に `{ title: 'Docs' }` が入ります。

## クエリを設定する {#source-and-options}

`QueryOptions<TData>` またはそれを返す関数を渡します。xmob は関数内で読み取った監視対象の値が変わるとオプションを更新します。必須の引数が揃うまでは `null` を返して以前のキーの購読を解除します。

| オプション            | 動作                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `key`                 | [JSON 値](create-query-client.md#hashquerykey)の配列が必須です。結果に影響する引数をすべて含めます。                      |
| `fn({ key, signal })` | データまたは Promise を返します。HTTP クライアントに `signal` を渡すとリクエストをキャンセルできます。                    |
| `client`              | 既定ではインジェクターの `QUERY_CLIENT` を使います。DI の外では[クライアント](create-query-client.md)を明示的に渡します。 |
| `enabled`             | 既定値は `true` です。自動で読み込まずにキャッシュを監視するには `false` を指定します。                                   |
| `staleTime`           | データを最新とみなす期間をミリ秒で指定します。クライアントの既定値は `0` です。                                           |
| `gcTime`              | 最後の購読が終わった後もエントリを残す期間です。既定では 5 分（`300_000` ミリ秒）です。                                   |

## 結果の読み取りと更新 {#query-result}

`data`、`error`、`status`（`pending`、`success`、`error` のいずれか）を読み取れます。初回の読み込みは `isLoading`、バックグラウンドでの更新を含めてリクエストが進行中かどうかは `isFetching` で確認します。`isStale` はデータの更新時期を示します。

- `refetch()` は最新のデータを要求し、`Promise<TData>` を返します。
- `invalidate()` はこのキーのデータを古いものとしてマークし、読み込みが有効な購読者がいれば再取得します。
- `setData(valueOrUpdater)` はキャッシュに値を書き込むか、更新関数を適用し、結果を返します。更新関数が `undefined` を返した場合、キャッシュは変わりません。
- `destroy()` はこのクエリの購読を解除します。インジェクター内で作成したクエリなら、インジェクターが終了時に `destroy()` を呼びます。

ページを追加で読み込むには [`infiniteQuery`](infinite-query.md)、変更を保存するには [`mutation`](mutation.md) を参照してください。
