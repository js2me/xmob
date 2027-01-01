# API クライアントの生成 {#generating-an-api-client}

`@xmob/queries-api` は OpenAPI または Swagger の操作ごとに TypeScript 関数を生成します。単発のリクエストでは直接呼び出し、複数のコンポーネントで結果を使う場合は `toQuery` で[キャッシュします](queries.md)。

## ファイルからクライアントを生成する {#install-and-generate}

コマンド `xmob` は `@xmob/core` に含まれ、Node.js 24 で動作します。コマンドを実行するプロジェクトにジェネレーターをインストールします。

```sh
pnpm add @xmob/core @xmob/queries @xmob/queries-api
pnpm add -D swagger-typescript-api
```

[サンプルスキーマ](../examples/queries-api/openapi.yaml)を `openapi.yaml` として保存します。同じディレクトリに次の内容で `api-codegen.config.ts` を作成し、ジェネレーターを実行します。

```ts
import { defineConfig } from '@xmob/queries-api/cli';

export default defineConfig({
  input: './openapi.yaml',
  output: './src/api',
  groupBy: 'tag',
  namespace: 'api',
});
```

```sh
pnpm exec xmob generate api
```

`getUsers`、`getUser`、`updateUser` を含む `src/api/index.ts` が生成されます。生成に失敗しても以前のファイルは残ります。同じディレクトリのほかのファイルも変更されません。

CLI は `api-codegen.config` に `.ts`、`.js`、`.mjs`、`.json` のいずれかの拡張子が付いたファイルを探します。相対パスはこのファイルが基準です。別の設定を指定するには `--config` または `-c` を使います。

```sh
pnpm exec xmob generate api --config services/users/api.config.ts
pnpm exec xmob generate --help
```

## 生成した関数の呼び出し {#use-the-generated-endpoints}

この例では `getUser({ id: 1 })` が `GET /users/1` を送信します。`save.mutate` でユーザー名を `Lin` に変更すると、クライアントがプロフィールを再取得します。`https://api.example.com` は実際のサーバーの URL に置き換えます。

`id` などのパスパラメーターはオブジェクトのトップレベルで渡します。本文には `body`、クエリ文字列には `query`、ヘッダーには `headers`、`signal` などの `fetch` オプションには `requestParams` を使います。

```ts
import { createInjector } from '@xmob/core';
import { HTTP_CLIENT, HttpClient } from '@xmob/queries-api';
import { api, type User } from './api';

const app = createInjector([
  { provide: HTTP_CLIENT, useValue: new HttpClient({ baseUrl: 'https://api.example.com' }) },
]);
const { getUser, updateUser } = api.users;

try {
  const response = await app.run(() => getUser({ id: 1 }));
  const user: User = response.data;
  console.log(response.status, user.name);

  const detail = app.run(() => getUser.toQuery({ params: { id: 1 } }));
  const save = app.run(() => updateUser.toMutation({ invalidateEndpoints: { tag: 'Users' } }));
  await detail.refetch();
  await save.mutate({ id: 1, body: { name: 'Lin' } });
  console.log(detail.data?.name);
} finally {
  app.destroy();
}
```

`getUser(params)` と `getUser.request(params)` はどちらも `HttpResponse` を返す Promise を返します。`data` はレスポンス本文、`status` と `headers` は HTTP ステータスとヘッダー、`originalResponse` は元の `Response` オブジェクトです。

HTTP エラーの場合、`await getUser(params)` は `error` にエラー本文が入った `HttpResponse` を投げます。`catch` の中で `isHttpBadResponse(error, 404)` を使うと、HTTP 404 とネットワークエラーや検証エラーを区別できます。

`HTTP_CLIENT` のプロバイダーがなければ、直接の呼び出しには実行環境の `fetch` が使われます。`HttpClient` を設定すると `baseUrl`、`baseApiParams`、独自の `fetch` を共有できます。非同期の `interceptor(params)` からは変更したリクエストオプションを返せます。

クライアントはまず `requestParams.baseUrl`、次に自身の `baseUrl` を調べます。どちらも未指定なら仕様書のサーバー URL を使います。

## リアクティブなパラメーターとミューテーション {#reactive-reads-and-writes}

モデル `Profile` のクエリ `name` は、`props.id` が設定または変更されたときにユーザー名を取得します。再取得時も、`HTTP_CLIENT` と `QUERY_CLIENT` から取得した同じクライアントを使います。インジェクターの外では `client` または `queryClient` を渡し、必要なら `httpClient` も指定します。使用後は個別に作成した各クエリとミューテーションの `destroy()` を呼びます。

```ts
import { getUser, updateUser } from './api';

export class Profile {
  constructor(readonly props: { id?: number }) {}

  name = getUser.toQuery({
    params: () => (this.props.id == null ? null : { id: this.props.id }),
    transform: ({ data }) => data.name,
    uniqKey: 'name',
  });

  save = updateUser.toMutation({ invalidateEndpoints: { tag: 'Users' } });
}
```

**取得のタイミング**　`params` から `null`、`undefined`、`false` を返すと、クエリはキャッシュ項目から切り離されます。`enabled: false` では項目の監視を続けながら自動読み込みを止めます。`update(options)` は渡したオプションだけを変更し、`start(params)` はパラメーターを設定して再取得します。

**キャッシュされる値**　`transform` はレスポンス全体を受け取り、新しい値か Promise を返します。この例では `name.data` に名前だけが入り、`name.response` には元のレスポンスが入ります。キャッシュに名前があればレスポンスを待たずに読めます。

**キャッシュ項目の共有**　通常、`transform` 関数ごとに別の項目が作られます。同じ変換をする関数で共有するには、同じ `uniqKey`（例 `uniqKey: 'name'`） を設定します。SSR でもキーを予測できるようになります。

監視対象のフィールドからキーを計算できます。結果に影響するすべての引数を JSON 互換の値として含めます。`requestParams` のうちキーに含まれるのは最終的なベース URL だけです。認証情報は HTTP クライアントの設定に保持します。

**保存後の更新**　ミューテーションが成功すると `invalidateEndpoints` が更新対象を決めます。`{ tag: 'Users' }` を指定すると、`Users` タグの操作に対応するデータを古いものとしてマークし、使用中のクエリを更新します。`endpoint`、`operationId`、`namespace`、`group`、`tag`、`predicate` で絞り込めます。名前の指定には文字列、配列、正規表現が使えます。`'by-tag'` と `'by-group'` は同じ名前空間の関連する操作を選びます。`true` はグループを先に、次にタグを調べます。

**キャンセル**　読み取りを必要とする側がいなくなるとクライアントがキャンセルします。ミューテーションを破棄すると、実行中のリクエストが中断されます。`requestParams.signal` も渡せます。

SSR ではリクエストごとにインジェクターを作ります。`client.setQueryData(getUser.toQueryKey({ id: 1 }), user)` でキャッシュを事前に設定できます。コンポーネントはレンダリング時にエントリーを読み、マウント時に購読します。ブラウザーでも同じベース URL とキーを使います。`transform` の結果には別のキーが必要です。

## `toInfiniteQuery` によるページ単位の読み込み {#load-more-pages}

`toInfiniteQuery` は [`infiniteQuery`](queries.md#load-pages) を使います。フィルターが同じページはすべて 1 つのキャッシュ項目を共有します。この例の `loadMore()` は次のページがあれば読み込み、キャッシュ内のすべてのページのユーザーを 1 つの一覧にまとめます。

```ts
import { getUsers } from './api';

export class Directory {
  users = getUsers.toInfiniteQuery({
    initialPageParam: { offset: 0 },
    mergePageParam: 'query',
    getNextPageParam: (last, _, cursor) =>
      last.length ? { offset: cursor.offset + last.length } : null,
    maxPages: 5,
  });

  async loadMore() {
    if (this.users.hasNextPage) await this.users.fetchNextPage();
    return this.users.data?.pages.flat();
  }
}
```

`mergePageParam: 'query'` はカーソルオブジェクトを URL パラメーターにまとめます。ほかに `'body'`、`'headers'`、最上位の `'params'` を指定できます。数値カーソルなら `(params, offset) => ({ ...params, query: { offset } })` などの関数を渡します。事前にページをキャッシュするときは `toInfiniteQueryKey` を使います。

この例では `offset=0` から始め、受け取ったユーザー数だけ `offset` を増やします。`maxPages: 5` により保持できるのは 5 ページまでです。6 ページ目を取得した後の `loadMore()` の結果には、2 ページ目から 6 ページ目までのユーザーが含まれます。

## ジェネレーターのオプション {#generator-options}

`generateApi` は `defineConfig` と同じオプションを受け取ります。`await generateApi(...)` は生成したファイルのパスを返します。相対パスの基準となるディレクトリは第 2 引数で指定できます。既定は現在のディレクトリです。

```ts
import { generateApi } from '@xmob/queries-api/cli';

await generateApi({
  input: 'https://api.example.com/openapi.json',
  output: './src/api',
  filterEndpoints: ({ raw }) => raw.tags?.includes('Users') ?? false,
  formatEndpointName: (name) => (name === 'patchUser' ? 'updateUser' : name),
});
```

| オプション           | 動作                                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| `input`              | ローカルの JSON または YAML ファイル、HTTP(S) URL、仕様オブジェクト                                      |
| `output`             | 生成される `index.ts` の出力先ディレクトリ                                                               |
| `groupBy: 'tag'`     | 最初のタグをグループ名に使います。タグのない操作は `other` に入ります。                                  |
| `namespace`          | `api.users.getUser` のようにオブジェクト経由でグループや操作を公開します。名前付きインポートも使えます。 |
| `filterEndpoints`    | 操作 ID を文字列、一覧、正規表現で選ぶか、解析済みルートに対する判定関数を指定します。                   |
| `formatEndpointName` | 提案された名前と解析済みルートから一意の TypeScript 識別子を作ります。                                   |
| `zodContracts: true` | 送信前のパラメーターと成功時のレスポンスを検証する Zod スキーマを生成します。                            |

`zodContracts` を有効にする場合は `pnpm add zod@^4.6.7` で Zod をインストールします。生成されたクライアントが Zod をインポートするのはこのモードだけです。バックエンドなしで試すには xmob リポジトリで `pnpm example:api` を実行します。クライアントの生成と型チェックの後、[オフラインの例](../examples/queries-api/main.ts)が実行されます。

`mobx-tanstack-query-api` から移行する場合は `@xmob/queries-api/cli` から設定をインポートし、上記の対応オプションを残してクライアントを再生成します。xmob の `QUERY_CLIENT` と `HTTP_CLIENT` のプロバイダーを登録し、新しく生成したコードのキーでキャッシュを埋めます。

## サーバーなしでリクエストをテストする {#test-endpoints}

開発用依存関係に `vitest` と `msw` を追加します。サーバーの応答を差し替えるには `@xmob/queries-api/testing` の `mockEndpointRequestOnce` を使います。

この例では最初の `getUser` がユーザー `Ada` のデータを返します。テストが失敗しても `finally` が元の動作に戻します。

```ts
import { mockEndpointRequestOnce } from '@xmob/queries-api/testing';
import { expect, test } from 'vitest';
import { getUser } from './api';

test('loads a user', async () => {
  const spy = mockEndpointRequestOnce(getUser, { success: { id: 1, name: 'Ada' } });
  try {
    expect((await getUser({ id: 1 })).data.name).toBe('Ada');
  } finally {
    spy.mockRestore();
  }
});
```

再試行のテストには `mockEndpointRequestSequence` で応答の順序を設定します。送信データは `captureEndpointRequestParams`、`invalidateQueries` の呼び出しは `captureInvalidations` で確認します。

`fetch` 自体をテストするには MSW サーバーに `mswEndpointHandler(getUser, ({ params }) => ({ id: Number(params.id), name: 'Ada' }))` を渡します。HTTP エラーを再現するには `mswEndpointErrorResponse` を使います。
