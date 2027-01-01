# createQueryClient

`@xmob/queries` の `createQueryClient(options?)` は `QueryClient` を返します。書き込んだデータをほかのコンポーネントとキャッシュ経由で共有するには、[クエリ](query.md)、[ページ分割した一覧](infinite-query.md)、[ミューテーション](mutation.md)に同じクライアントを渡します。

```ts
import { createQueryClient } from '@xmob/queries';

const client = createQueryClient({
  defaultOptions: { queries: { staleTime: 30_000, gcTime: 300_000 } },
});

const key = ['project', 42];
client.setQueryData(key, 'Draft');
console.log(client.getQueryData<string>(key)); // Draft
await client.invalidateQueries(['project']);
console.log(client.getQueryState(key)?.isStale); // true
client.destroy();
```

この例の `invalidateQueries(['project'])` はプロジェクト `42` のデータを古いものとしてマークします。購読者がいないため再取得は行われず、`Draft` がキャッシュに残ります。

## キャッシュの保持期間 {#options-and-lifetime}

`defaultOptions.queries` の `staleTime` はデータを最新とみなす期間です（既定値は `0` ミリ秒）。`gcTime` は使われなくなったエントリをメモリに残す期間です（既定値は `300_000` ミリ秒、5 分）。どちらもクエリごとに変更できます。

DI では `QUERY_CLIENT` を初めて要求したときにルートごとにクライアントが 1 つ作られます。[キャッシュを分ける](/ja/queries.md#choose-the-cache-lifetime)にはこのトークンを上書きします。単独でクライアントを作成した場合は、すべての利用元が使い終わったら `destroy()` を呼びます。動作を変えたい場合は `BaseQueryClient` を拡張できます。

## キャッシュの読み取りと更新 {#cache-methods}

- データだけを読むには `getQueryData(key)`、状態全体を読むには `getQueryState(key)` を使います。未知のキーに対してはどちらも `undefined` を返します。
- `setQueryData(key, valueOrUpdater)` は値を保存するか更新関数を適用し、その結果を返します。
- `fetchQuery(options)` は Promise を返します。最新のデータがあれば再利用し、なければリクエストの完了を待ちます。
- `prefetchQuery(options)` はデータを先に読み込みます。`Promise<void>` を返し、リクエストの失敗は無視します。
- `subscribe(options, listener)` は現在の状態をすぐにリスナーに渡し、その後の変更を通知します。`subscribe` が返した関数を呼ぶと購読を解除できます。
- `clear()` はキャッシュを空にします。クライアント自体が不要になったら `destroy()` を使います。

[`invalidateQueries`、`refetchQueries`、`cancelQueries`、`removeQueries`](/ja/queries.md#work-with-cached-entries) にはキーの接頭辞または判定関数を渡します。キーの完全一致だけを対象にするには `{ exact: true }` を指定します。無効化すると一致したエントリが古いデータとして扱われ、そのうち購読中で読み込みが有効なものは再取得されます。

## hashQueryKey

`hashQueryKey(key): string` はキャッシュの検索に使う一意な表記の JSON 文字列にキーを変換します。JSON の値を並べた配列を渡してください。オブジェクトのプロパティを並べ替えてもキーは同じですが、配列の要素を並べ替えるとキーが変わります。パスワードやアクセストークンをキーに含めないでください。
