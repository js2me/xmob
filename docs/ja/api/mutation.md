# mutation

`@xmob/queries` の `mutation(fn, options?)` は `Mutation<TData, TVariables, TError>` を返します。`mutate(variables)` を呼ぶたびに書き込みが始まり、呼び出しごとに別の Promise が返されます。

サーバーから保存済みのデータが返る場合は、再取得を省いてキャッシュを直接更新できます。成功の通知だけが返る場合は、[関連するクエリを無効化](create-query-client.md)します。

```ts
import { createQueryClient, mutation } from '@xmob/queries';

const client = createQueryClient();
const save = mutation(async (title: string) => ({ id: 1, title }), {
  client,
  onSuccess(item) {
    client.setQueryData(['item', item.id], item);
  },
});

try {
  const saved = await save.mutate('Docs');
  console.log(saved.title, save.status); // Docs success
} finally {
  save.destroy();
  client.destroy();
}
```

`save.mutate('Docs')` の後、`onSuccess` が新しいタイトルを含むデータをキー `['item', 1]` でキャッシュに保存します。

## 書き込みを実行して結果を処理する {#parameters}

`fn(variables, context)` からデータまたは Promise を返します。`MutationContext` から[クエリクライアント](create-query-client.md)と中止用の `signal` を取得できます。DI の外では `options.client` を自分で指定します。

`mutate` を呼ぶたびにコールバックが実行されます。コールバックが Promise を返す場合、`mutate` はその完了を待ちます。

| オプション                                   | 実行のタイミング                                                                                                      |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `onSuccess(data, variables, context)`        | `fn` が結果を返した後に実行されます。ここでキャッシュしたクエリを更新または無効化します。                             |
| `onError(error, variables, context)`         | `fn` または `onSuccess` の失敗時に実行されます。呼び出し元でも `mutate` の Promise が拒否された場合の処理が必要です。 |
| `onSettled(data, error, variables, context)` | ミューテーションが破棄されていなければ、成功・失敗のどちらでも実行されます。                                          |

## 複数の書き込みが重なった場合 {#result}

`status` は `idle` で始まり、`pending` になってから `success` または `error` に変わります。`status`、`variables`、`data`、`error` を決めるのは最後に開始した呼び出しです。それが先に完了しても、以前の呼び出しが終わるまで `isPending` は `true` のままです。

- `reset()` は表示用の状態をリセットします。進行中の書き込みとそのコールバックはそのまま完了できます。
- `destroy()` は共有のシグナルに中止を通知し、状態をリセットして新しい呼び出しを受け付けなくします。所有元のインジェクターが自動でこの処理を行います。サーバー側ではすでに変更が保存されていることがあります。
