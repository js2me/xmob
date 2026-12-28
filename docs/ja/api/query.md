# query

`@xmob/queries` の `query(source)` はリアクティブな `Query<TData, TError>` を返します。2 つのコンポーネントで同じクライアントとキーを使うと、1 つのキャッシュエントリを共有します。リクエストが進行中なら、両方がその結果を待てます。

ここでは `enabled: false` を指定して、プロジェクト `42` を読み込むタイミングを自分で決めています。`refetch()` がリクエストを開始し、結果を `project.data` に保存します。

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

## クエリを設定する {#source-and-options}

`QueryOptions<TData>` を直接渡すか、関数から返します。xmob は関数が読み取った監視対象の値を追跡し、値が変わると設定を更新します。プロジェクト ID などの入力を待つ間は `null` を返すと以前のキーの購読を解除できます。

| オプション            | 動作                                                                                                                                   |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `key`                 | 必須の[JSON 値](create-query-client.md#hashquerykey)の配列です。プロジェクト ID やフィルターなど、結果を左右する入力をすべて含めます。 |
| `fn({ key, signal })` | データまたは Promise を返します。HTTP クライアントに `signal` を渡すとリクエストをキャンセルできます。                                 |
| `client`              | 既定ではインジェクターの `QUERY_CLIENT` を使います。DI の外では[クライアント](create-query-client.md)を明示的に渡します。              |
| `enabled`             | 既定値は `true` です。自動で読み込まずにキャッシュを監視するには `false` を指定します。                                                |
| `staleTime`           | データを最新とみなす期間をミリ秒で指定します。クライアントの既定値は `0` です。                                                        |
| `gcTime`              | 最後の購読が終わった後もエントリを残す期間です。既定では 5 分（`300000` ミリ秒）です。                                                 |

## 結果の読み取りと更新 {#query-result}

`data`、`error`、`status`（`pending`、`success`、`error` のいずれか）を読み取れます。初回の読み込みは `isLoading`、バックグラウンドでの更新を含めてリクエストが進行中かどうかは `isFetching` で確認します。`isStale` はデータの更新時期を示します。

- `refetch()` は最新のデータを要求し、`Promise<TData>` を返します。
- `invalidate()` はこのキーのデータを古いものとしてマークし、読み込みが有効な購読者がいれば再取得します。
- `setData(valueOrUpdater)` はキャッシュに値を書き込むか、更新関数を適用し、結果を返します。
- `destroy()` はこのクエリの購読を解除します。インジェクター内で作成したクエリなら、インジェクターが終了時に `destroy()` を呼びます。

ページを追加で読み込むには [`infiniteQuery`](infinite-query.md)、変更を保存するには [`mutation`](mutation.md) を参照してください。
