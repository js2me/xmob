# クエリとミューテーション {#queries-and-mutations}

`@xmob/queries` では、キーと `QueryClient` が同じクエリはキャッシュのエントリーと実行中のリクエストを共有します。キャッシュはクライアントごとに独立しています。

```sh
npm install @xmob/core @xmob/queries
```

## コンポーネントのモデルでのクエリとミューテーション {#load-a-project}

[コンポーネントモデル](models.md)の `query` と `mutation` は最も近いクライアントを使います。既定ではルートが提供します。コンポーネントツリー間でキャッシュを共有する場合は同じ[親インジェクター](models.md#component-options)を指定します。JSX の読み取りを追跡するには [Vite プラグイン](vite.md)を有効にします。

この例の `ProjectCard` は `props.id` でプロジェクトを取得します。**Archive** を押すと、ミューテーションが `PATCH` を送信し、応答を使ってプロジェクトカードを更新します。開いているプロジェクト一覧も再取得します。

```tsx
import { component } from '@xmob/core';
import { query, mutation } from '@xmob/queries';

type Project = { id: number; name: string; archived: boolean };

async function request(id: number, init: RequestInit): Promise<Project> {
  const response = await fetch(`/api/projects/${id}`, init);
  if (!response.ok) throw new Error(response.statusText);
  return response.json();
}

class ProjectModel {
  constructor(readonly props: { id: number }) {}

  project = query(() => {
    const { id } = this.props;
    return {
      key: ['project', id],
      fn: ({ signal }) => request(id, { signal }),
      staleTime: 30_000,
    };
  });

  archive = mutation(
    (id: number, { signal }) =>
      request(id, {
        signal,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ archived: true }),
      }),
    {
      onSuccess(project, id, { client }) {
        client.setQueryData(['project', id], project);
        return client.invalidateQueries(['projects']);
      },
    },
  );
}

export const ProjectCard = component(ProjectModel, ({ project, archive }) => (
  <section>
    <h2>{project.data?.name}</h2>
    {project.isLoading && <p>Loading…</p>}
    {project.isError && <p>Could not load the project.</p>}
    <button
      disabled={!project.data || project.data.archived || archive.isPending}
      onClick={() => {
        const item = project.data;
        if (item) archive.mutate(item.id).catch(console.error);
      }}
    >
      Archive
    </button>
    {archive.isError && <p>Could not archive the project.</p>}
  </section>
));
```

`onSuccess` では `mutate` に渡した `id` からキャッシュキー `['project', id]`を組み立てます。応答を受け取る時点で `props.id` が別のエントリーを指している可能性があります。

キーには結果に影響するすべての引数を JSON 互換の値の配列で指定します。オブジェクトのフィールドの順序は問いません。認証情報はキーに含めないでください。

## データの読み込みと更新 {#control-loading}

- キーが固定ならオプションをオブジェクトで、props に依存するなら関数で渡します。入力がそろうまでは `null` を返します。キーが分かっていて読み込みだけを一時停止したいなら `enabled: false` を指定します。
- `signal` を `fetch` に渡すと、最後の購読者が離れたときにクライアントがリクエストを取り消せます。キャンセルしたリクエストの応答が後から届いても、新しいデータは上書きされません。
- `staleTime` はデータを最新とみなす期間です。この例では 30 秒、既定値は `0` ミリ秒です。`gcTime` は購読者のいない項目の保持期間で、既定値は `300_000` ミリ秒（5 分）です。
- 初回読み込みの画面には `isLoading`、バックグラウンドを含む更新の表示には `isFetching` を使います。`refetch()` は最新データを要求し、`invalidate()` は現在の項目に古くなった印を付けます。
- キャッシュの更新には `setData(next)` または `setData(previous => next)` を使います。未保存の編集内容は[監視可能なフィールド](stores.md)に持たせます。

**保存処理が重なった場合**　`mutate(variables)` は呼び出しごとに別の Promise と `onSuccess`、`onError`、`onSettled` のコールバックを持ちます。UI に `error` を表示していても Promise の拒否を処理してください。表示される `data` と `error` は最後に呼んだ処理の結果です。`isPending` はすべての呼び出しが終わるまで `true` のままです。`reset()` は表示用の結果を消します。

`destroy()` でミューテーションを破棄すると中断シグナルが送られます。サーバーではすでに変更が適用されている場合があります。

## 一覧を 1 ページずつ読み込む {#load-pages}

`infiniteQuery` は既存の一覧にページを追加します。キーは一覧とフィルターを、`pageParam` は取得するページを指定します。通常のクエリと結果の形式が違うため、ページ分割した一覧には専用のキーを使います。

最初のページは位置 `0` から始まります。`getNextPageParam` が現在の位置に受け取った行数を足して次の位置を求めます。ページが空なら `null` を返します。

```ts
import { createQueryClient, infiniteQuery } from '@xmob/queries';

const client = createQueryClient();
const list = infiniteQuery({
  client,
  key: ['users', 'pages'],
  initialPageParam: 0,
  maxPages: 3,
  async fn({ pageParam, signal }): Promise<string[]> {
    const response = await fetch('/users?offset=' + pageParam, { signal });
    if (!response.ok) throw new Error(response.statusText);
    return response.json();
  },
  getNextPageParam: (last, _, offset) => (last.length ? offset + last.length : null),
  getPreviousPageParam: (_, __, offset) => (offset > 0 ? Math.max(0, offset - 20) : null),
});

try {
  await list.refetch();
  if (list.hasNextPage) await list.fetchNextPage();
  console.log(list.data?.pages.flat());
} finally {
  list.destroy();
  client.destroy();
}
```

各ページ `data.pages[i]` のカーソルは `data.pageParams[i]` にあります。前後どちらかの端に達したら、その方向のカーソル関数から `null` または `undefined` を返します。`fetchPreviousPage()` を呼ぶ前に `hasPreviousPage` を確認します。`isFetchingNextPage` や `isFetchNextPageError` など、状態を示すフラグも方向ごとにあります。

`maxPages: 3` なら 4 ページ目を読み込むと 1 ページ目が外れます。1 ページ目を読み直すと 4 ページ目が外れます。すべて残すには `maxPages` を省略するか 0 にします。

更新は保持している最初のカーソルから始まり、新しく返されたカーソルを順にたどります。すべての更新が成功するまでは以前のページが表示されます。同じキーの同時読み込みではリクエストを共有します。

サーバーに OpenAPI 仕様がある場合は、[クライアントを生成し](queries-api.md)、エンドポイントの `.toInfiniteQuery()` を使えます。

## インジェクターなしでクエリを実行する {#use-an-explicit-client}

`query` と `mutation` に同じ `client` を渡します。モデル内でも明示的に指定したクライアントが優先されます。この例では `add.mutate('Lin')` がローカルの配列に名前を追加し、`invalidateQueries` がサーバーに接続せずに `users.data` を更新します。

```ts
import { createQueryClient, mutation, query } from '@xmob/queries';

const client = createQueryClient({
  defaultOptions: { queries: { staleTime: 30_000, gcTime: 300_000 } },
});
const names = ['Ada'];
const users = query({ client, key: ['users'], fn: async () => [...names] });
const add = mutation(async (name: string) => names.push(name), {
  client,
  onSuccess: () => client.invalidateQueries(['users']),
});

try {
  await add.mutate('Lin');
  console.log(users.data); // ['Ada', 'Lin']
} finally {
  add.destroy();
  users.destroy();
  client.destroy();
}
```

## キャッシュの読み取りと更新 {#work-with-cached-entries}

`getQueryData(key)` はキャッシュした結果を読み取ります。`getQueryState(key)` ならリクエストの状態も分かります。すぐに使うデータは `fetchQuery({ key, fn })` で取得します。次の画面のために先読みする場合は `prefetchQuery({ key, fn })` を呼びます。

複数の項目をまとめて変更するには、キーの先頭部分、判定関数、または両方で絞り込みます。完全に一致するキーだけを対象にするには `exact: true` を指定します。

```ts
import type { QueryClient } from '@xmob/queries';

async function refresh(client: QueryClient, accountId: string) {
  await client.invalidateQueries(['projects', accountId]);
  await client.refetchQueries(['profile', accountId], { exact: true });
  await client.cancelQueries(({ key }) => key[0] === 'search');
  client.removeQueries(['drafts'], { predicate: ({ key }) => key[1] === accountId });
}
```

この例の `refresh` は 4 つの処理を行います。

- `invalidateQueries` はプロジェクトのデータを古いものとしてマークし、購読中のデータを更新します。
- `refetchQueries` は指定したキーのプロフィールだけを、取得が有効な購読者がいる場合に更新します。
- `cancelQueries` は実行中の検索リクエストをすべてキャンセルします。
- `removeQueries` は選択したアカウントの下書きをキャッシュから削除します。

`clear()` はキャッシュ全体を空にします。

## どのコンポーネントがキャッシュを共有するか {#choose-the-cache-lifetime}

コンポーネントを取り除くと、モデルのクエリとミューテーションが解放されます。ほかのコンポーネントは同じキャッシュを引き続き使えます。共有範囲は `QUERY_CLIENT` を提供するインジェクターで決まります。[モジュール](modules.md)やテストでキャッシュを分けるには、子インジェクターにトークンを登録します。

```ts
import { createInjector } from '@xmob/core';
import { createQueryClient, QUERY_CLIENT } from '@xmob/queries';

const root = createInjector();
const panel = root.createChild([
  { provide: QUERY_CLIENT, useFactory: () => createQueryClient() },
]);
const client = panel.get(QUERY_CLIENT);
client.setQueryData(['project', 42], { id: 42, name: 'Demo', archived: false });
panel.destroy();
root.destroy();
```

`panel.destroy()` でパネルのクライアントとキャッシュを解放します。`@xmob/queries` が 1 つならモジュールはホストのクライアントを継承できます。各バンドルが別々のコピーを持つ場合、`QUERY_CLIENT` は異なるオブジェクトです。ホストのクライアントをモジュールに渡し、`{ provide: QUERY_CLIENT, useValue: hostClient }` でモジュール側のトークンに登録してください。

[SSR](ssr.md) ではリクエストごとにルートを作ります。レンダリング前にサーバーのキャッシュを、ハイドレーション前にブラウザーのキャッシュを同じデータで埋めます。コンポーネントはデータをすぐに読めます。自動リクエストはマウントまで待ちます。`useValue` で渡したクライアントは終了時に自分で `client.destroy()` を呼んで破棄します。

独自のキャッシュを使うには `BaseQueryClient` を継承するか `QueryClient` を実装します。`subscribe(options, listener)` では現在の状態を同期的に送り、変更をリスナーに通知し、購読解除の関数を返す必要があります。
