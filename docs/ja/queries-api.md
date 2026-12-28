# API クライアントの生成 {#generating-an-api-client}

`@xmob/queries-api` は OpenAPI または Swagger ファイルから、操作ごとに TypeScript 関数を生成します。ここでは `getUser` を生成し、まず 1 回呼んで HTTP レスポンスを確認します。次に[結果をキャッシュして更新する](queries.md)モデルで使います。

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

`src/api/index.ts` が生成されたか確認してください。生成に失敗しても前回成功したファイルは残ります。同じディレクトリのほかのファイルも変更されません。

CLI は `api-codegen.config` に `.ts`、`.js`、`.mjs`、`.json` のいずれかの拡張子が付いたファイルを探します。相対パスはこのファイルが基準です。別の設定を指定するには `--config` または `-c` を使います。

```sh
pnpm exec xmob generate api --config services/users/api.config.ts
pnpm exec xmob generate --help
```

## ユーザーを取得して名前を変更する {#use-the-generated-endpoints}

サンプルではパスにユーザー ID を含めるので `getUser({ id: 1 })` と呼びます。新しい名前は `body` に入れます。URL パラメーターは `query`、ヘッダーは `headers`、`signal` などの Fetch オプションは `requestParams` に渡します。`https://api.example.com` は実際のサーバー URL に置き換えてください。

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

`getUser(params)` も `getUser.request(params)` も `HttpResponse` を返す Promise です。ユーザーは `data`、HTTP の情報は `status` と `headers`、Fetch の元のレスポンスは `originalResponse` から読み取ります。ステータスが成功を示さない場合、Promise は `error` を含む `HttpResponse` で拒否されます。catch 内で `isHttpBadResponse(error, 404)` を使うと、ユーザーが見つからない場合と通信や検証の失敗を区別できます。

`HTTP_CLIENT` のプロバイダーがなければ、直接の呼び出しには実行環境の `fetch` が使われます。`HttpClient` を設定すると `baseUrl`、`baseApiParams`、独自の `fetch` を共有できます。非同期の `interceptor(params)` からは変更したリクエストオプションを返せます。リクエストに指定した `baseUrl` がクライアントやスキーマの URL より優先されます。

## モデルでユーザー ID を追跡する {#reactive-reads-and-writes}

`Profile` は `props.id` がそろうのを待ち、ユーザー名だけを公開します。クエリやミューテーションは作成時に HTTP クライアントと最寄りの `QUERY_CLIENT` を記憶し、更新時も同じものを使います。インジェクターの外では `client` か `queryClient` を渡し、必要に応じて `httpClient` も渡します。単独で作ったクエリやミューテーションは使い終わったらそれぞれ `destroy()` を呼びます。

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

**キャッシュされる値**　`transform` はレスポンス全体を受け取り、Promise も返せます。結果が `data` になります。`response` に入るのはこのクエリが最後に取得した変換前のレスポンスです。キャッシュにヒットすると `response` より先に `data` が得られることがあります。

**キャッシュ項目の共有**　通常、`transform` 関数ごとに別の項目が作られます。同じ変換をする関数で共有するには、`'name'` など同じ `uniqKey` を設定します。SSR でもキーを予測できるようになります。

アカウント固有のデータならキーにアカウント ID を含めます。監視可能なフィールドから関数でキーを組み立てることもできます。JSON で表現できる値を使い、認証情報は通信設定に置きます。`requestParams` のうちキーに影響するのは実際に使われるベース URL だけです。

**保存後の更新**　ミューテーションが成功すると `invalidateEndpoints` が実行されます。ここでは `Users` タグの付いたクエリを古いとマークします。`endpoint`、`operationId`、`namespace`、`group`、`tag`、`predicate` で絞り込めます。名前の指定には文字列、配列、正規表現が使えます。`'by-tag'` と `'by-group'` は同じ名前空間の関連する操作を選びます。`true` はグループを先に、次にタグを調べます。

**キャンセル**　読み取りを必要とする側がいなくなるとクライアントがキャンセルします。ミューテーションを破棄すると、実行中のリクエストが中断されます。`requestParams.signal` も渡せます。

SSR ではリクエストごとにインジェクターを作ります。ユーザー情報全体を渡すには、その中で `client.setQueryData(getUser.toQueryKey({ id: 1 }), user)` を呼びます。コンポーネントはレンダリング時にこの項目を読み、マウント時に購読します。ブラウザーでも同じベース URL とキーを使います。上の名前のような変換後の結果には、変換に対応した別のキーが必要です。

## 「もっと読み込む」ボタンを追加する {#load-more-pages}

`toInfiniteQuery` は [`infiniteQuery`](queries.md#load-pages) を使います。フィルターが同じページはすべて 1 つのキャッシュ項目を共有します。この名簿では `offset` が次のページの開始位置をサーバーに伝えます。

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

## ジェネレーターのオプション {#generator-options}

`generateApi` は `defineConfig` と同じオプションを受け取り、生成したファイルのパスを返します。相対パスの基準となるディレクトリは第 2 引数で指定できます。既定は現在のディレクトリです。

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

契約を有効にする場合は `pnpm add zod@^4.6.7` で Zod をインストールします。生成されたクライアントが Zod をインポートするのはこのモードだけです。バックエンドなしで試すには xmob リポジトリで `pnpm example:api` を実行します。クライアントの生成と型チェックの後、[オフラインの例](../examples/queries-api/main.ts)が実行されます。

`mobx-tanstack-query-api` から移行する場合は `@xmob/queries-api/cli` から設定をインポートし、上記の対応オプションを残してクライアントを再生成します。xmob の `QUERY_CLIENT` と `HTTP_CLIENT` のプロバイダーを登録し、新しく生成したコードのキーでキャッシュを埋めます。

## サーバーなしでリクエストをテストする {#test-endpoints}

`vitest` と `msw` を開発用依存関係に追加します。次のテストは `@xmob/queries-api/testing` を使って 1 回だけ Ada を返します。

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

再試行のテストには `mockEndpointRequestSequence` で応答の順序を設定します。送信データは `captureEndpointRequestParams`、キャッシュの変更は `captureInvalidations` で確認します。

`fetch` 自体をテストするには MSW サーバーに `mswEndpointHandler(getUser, ({ params }) => ({ id: Number(params.id), name: 'Ada' }))` を渡します。HTTP エラーを再現するには `mswEndpointErrorResponse` を使います。
