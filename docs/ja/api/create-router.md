# createRouter

`@xmob/routing` の `createRouter(options?)` は `Router` を返します。ルートを登録し、`router.start()` の完了を待ってから開きます。[依存性の注入](create-injector.md)を使う場合は `inject.get(ROUTER)` でルートインジェクターごとに 1 つのルーターを取得できます。

テストではメモリ内の履歴を使うとブラウザーの URL が変わりません。

```ts
import { createMemoryHistory, createRouter } from '@xmob/routing';

const history = createMemoryHistory();
const router = createRouter({ history });
const user = router.route('/users/:id');

try {
  await router.start();
  await user.open({ params: { id: 42 } });
  console.log(user.isOpened, user.params?.id); // true 42
} finally {
  router.destroy();
  history.destroy();
}
```

`user.open` の後、履歴の URL は `/users/42` に変わります。`user.params.id` には文字列 `'42'` が入ります。

## RouterOptions

| オプション | 動作                                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `history`  | `window` があればブラウザーの履歴を、なければメモリ上の履歴を使います。自分で[履歴](/ja/routing.md#choose-and-block-a-history)を渡した場合は、`history.destroy()` も自分で呼びます。 |
| `baseUrl`  | ルートのパスに接頭辞を付けます。既定値は空文字列です。                                                                                                                               |
| `signal`   | このシグナルで中止を通知するとルーターが破棄されます。                                                                                                                               |
| `onError`  | バックグラウンドのエラーを処理します。既定では `console.error` を使います。                                                                                                          |

## ルートとグループを定義する {#routes}

- `route(path, options?)` は `Route` を返します。`InputParams` は `open` と `createUrl` が受け取る値の型、`PathParams` は URL から読み取った文字列の型です。[ネストしたパスには `extend` を使います](/ja/routing.md#matching-and-nested-paths)。
- `virtual(options?)` は専用のパスを持たない [`VirtualRoute`](/ja/routing.md#virtual-routes) を作成します。
- `group(routes, options?)` は `RouteGroup` を作ります。既定で開くルートを選ぶには `{ index: route }` を渡します。

## 画面を遷移して結果を確認する {#navigation}

`location` は現在のアドレス、`matches` は開いているルート、`query.data` は[クエリパラメーター](/ja/routing.md#work-with-query-parameters)を保持します。URL の処理後にパス付きのルートが 1 つも開いていなければ `isNotFound` が `true` になります。

指定したアドレスに移動するには `router.navigate({ url, ...options })` に `Navigation` オブジェクトを渡します。履歴内を移動するには `back()`、`forward()`、`go(delta)` を呼びます。

`await` で遷移の結果を受け取ります。ルートが開けば `true`、遷移がブロック、キャンセル、または新しい遷移で置き換えられた場合は `false` が返ります。エラーが起きると Promise は拒否されます。[ルートガード](/ja/routing.md#guard-a-transition)で遷移を止めたり、別の場所にリダイレクトしたりできます。

`router.destroy()` はルートとルーター自身が作成した履歴を解放します。
