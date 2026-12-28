# ルーティングとナビゲーション {#routing-and-navigation}

新しいタブで `/users/42?tab=files&page=2` を開くと、ユーザー 42 のファイル一覧の 2 ページ目が表示されるはずです。`@xmob/routing` ではパス、フィルター、現在のルートを監視できるので、コンポーネントのマウント前でもモデルが必要なデータを読み込めます。

```sh
npm install @xmob/core @xmob/routing
```

ルーターだけでクエリ文字列をそのまま読み取れます。最初の例ではさらに [Zod](https://zod.dev/) で `page` を数値に変換し、タブ名を検証します。この検証が必要なら Zod を別途インストールしてください。

```sh
npm install 'zod@^4.1.1'
```

## ユーザーのファイル一覧を開く {#declare-routes}

アプリのルーターを作り、起動時に必要なルートを宣言します。描画前に `await router.start()` を実行してください。アドレスバーの URL を確認するので、ブックマークから開いても最初から正しいページが表示されます。`start()` をもう一度呼ぶと最初の起動結果が返ります。

```ts
import { autorun } from '@xmob/core';
import { createRouter } from '@xmob/routing';
import { z } from 'zod';

const router = createRouter();
const home = router.route('/');
const users = router.route('/users');
const user = users.extend('/:id', {
  query: {
    tab: z.enum(['profile', 'files']).optional(),
    page: z.coerce.number().int().positive().catch(1),
  },
});
const pages = router.group({ home, users }, { index: home });

await router.start();
const stop = autorun(() => {
  if (router.isNotFound) console.log('Page not found');
  if (user.isOpened) console.log(user.params?.id, user.query.tab, user.query.page);
});

await user.open({ params: { id: 42 }, query: { tab: 'files', page: 2 } });
await user.update({ query: { page: 3 } });
// /users/42?tab=files&page=3

const url = user.createUrl({ params: { id: 15 } });
console.log(url, router.history.createHref(url));
await pages.open(); // Home
stop();
router.destroy();
```

- `open` は履歴に項目を追加します。この例の `update` は `page` だけを `3` に変更します。ユーザー ID、`files` タブ、ハッシュ、履歴の状態は残ります。変更前の履歴も残すには `replace: false` を、以前のフィルターを引き継がない場合は `mergeQuery: false` を指定します。
- `createUrl` は移動せずに URL を作ります。結果を `history.createHref(url)` に渡すとハッシュ履歴でも使えるリンクになります。すでに URL がある場合は `router.navigate({ url, query, hash, state, replace })` で移動します。
- `back()`、`forward()`、`go(delta)` はルーターと履歴の両方で使えます。結果を await してください。移動が反映されると `true`、拒否、キャンセル、別の移動による置き換えの場合は `false` です。エラーが起きると Promise が拒否されます。
- グループ内のルートや子孫が 1 つでも開いている間、グループも開いたままです。`home` をインデックスに指定したため `pages.open()` でホームに移動します。指定がなければ `index: true` を探し、次に開ける最初のサブグループを探します。移動先がなければ `canNavigate` は `false` です。

## URL とネストしたルートの照合 {#matching-and-nested-paths}

ルーターはパス全体に一致するすべてのルートとその親を開きます。`/users/new` では `/users/new` と `/users/:id` の両方が `router.matches` に入ることがあります。先頭が一致するだけではページは開きません。上記のルートしかなければ `/users/42/unknown` は 404 になります。そのページでも仮想ルートは開いたままにできます。

表示するページは `isOpened` で選び、メニューの該当箇所は `isPathMatched` で強調します。一致したパスは `path`、デコード済みパラメーターは `params` で確認します。ツリー内の位置は `parent`、`children`、`hasOpenedChildren` で分かります。非アクティブなパスのパラメーターは `null` です。

移動せずに完全一致を調べるには `matchPath(path?)` を使います。次の例では `meta` でタイトルも設定し、ID を数値に変換します。

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter({ baseUrl: '/app' });
const project = router.route('/projects/:id', {
  params: ({ id }) => /^\d+$/.test(id) && { projectId: Number(id) },
  meta: { title: 'Project' },
});
const files = project.extend('/files{/*path}');

console.log(project.matchPath('/app/projects/7')?.params.projectId); // 7
console.log(files.createUrl({ params: { id: 7, path: ['src', 'index.ts'] } }));
// /app/projects/7/files/src/index.ts
```

パスは [path-to-regexp v8](https://github.com/pillarjs/path-to-regexp) の構文を使います。TypeScript はパターンからパラメーターを推論します。

- `:id` は必須のセグメントです。`{/:tab}` ならタブは省略できます。
- `*path` は `['src', 'index.ts']` のように複数のセグメントを取得します。
- 省略可能なグループは `/calendar{/:year{/:month}}` のようにネストしたり、`/files/:name{.:ext}` のように末尾だけを囲んだりできます。

子は親のパスパラメーターとクエリスキーマを継承します。パスから得る元の値は文字列か文字列の配列です。`params` 関数で変換するか、`false` または `null` を返して一致を取り消せます。

起動後もルートを追加できます。ツリーを変更した後は `await router.ready` で現在の URL の再確認を待ちます。枝を削除するには `route.destroy()` を呼ぶか、宣言時に `signal` を渡し、後で中断します。

## ページを開く前にアクセス権を確認する {#guard-a-transition}

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter();
router.route('/login');
const account = router.route('/account', {
  async beforeOpen({ signal }) {
    const response = await fetch('/api/session', { signal });
    if (response.status === 401) return { url: '/login', replace: true };
    if (!response.ok) throw new Error(response.statusText);
  },
  afterOpen({ signal }) {
    const source = new EventSource('/api/activity');
    signal.addEventListener('abort', () => source.close(), { once: true });
  },
});

await router.start();
console.log(account.isOpening, account.isOpened, account.isClosing);
```

`/account` を開く前にルーターがセッションを確認します。`401` が返ると `/login` に移動します。リダイレクトは既定で現在の履歴項目を置き換えます。リダイレクトがループすると移動の Promise が拒否されます。

ルーターはまず子から親へ `beforeClose` を呼び、次に開くか更新するルートで親から子へ `beforeOpen` を呼びます。同じ階層では登録順です。どのガードでも `false` を返せば移動全体を取り消せます。

ガードには移動先の候補と `AbortSignal` が渡されます。ユーザーが別の移動を始めると、ガードがキャンセルを無視しても新しい移動が優先されます。「戻る」「進む」では確認中にアドレスバーが変わることがあります。確認に失敗すればルーターが元の履歴項目に戻します。

URL とルートの状態は同時に更新されます。`afterOpen` に渡る新しいシグナルは `afterUpdate` が呼ばれても有効です。ルートを離れるとき、ルーターはシグナルを中断し、`afterOpen` が返した終了処理を実行して `afterClose` を呼びます。例ではシグナルでイベントストリームを閉じます。この段階でフックがエラーを返すと呼び出し側に伝わりますが、移動はすでに完了しています。

あるルートだけを制御するには、リアクティブな判定関数 `checkOpened` を指定します。ほかの一致したルートは開いたままです。

## フィルターを URL に保存する {#work-with-query-parameters}

`router.query` で変換前のパラメーターを取得できます。フィルターだけなら `createQueryParams` と履歴を組み合わせます。この例は `tag` の値を 2 つ追加し、フラグメント `#items` を残してページを切り替えます。

```ts
import { createMemoryHistory, createQueryParams } from '@xmob/routing';

const history = createMemoryHistory({ initialEntries: ['/catalog?page=2#items'] });
const query = createQueryParams({ history });
const tag = query.param('tag');

await tag.set(['books', 'music']);
console.log(tag.value); // ['books', 'music']
await query.update({ page: 3 });
console.log(history.locationUrl); // /catalog?page=3&tag=books&tag=music#items
await query.delete(['tag']);
history.destroy();
```

- `query.set` はクエリ文字列を置き換え、`query.update` はフィールドをマージし、`query.delete` はフィールドを削除します。既定ではどれも履歴に項目を追加します。個別フィールドの `set` は現在の項目を置き換えます。`{ replace }` で動作を選べます。
- リンクを作るには `query.createUrl(patch, path?)` または `field.createUrl(value)` を使います。クエリを更新してもフラグメントは保持され、ナビゲーションガードが実行されます。
- 変換前の値は文字列です。キーが複数回あれば文字列の配列、なければ `undefined` です。削除するには `null`、`undefined`、`[]` のどれかを書き込みます。`parseSearchString` と `buildSearchString` は `URLSearchParams` を使います。

### Zod でフィルターを解析・検証する {#validate-query-parameters-with-zod}

URL の `page=2` は文字列 `"2"` として読み取られます。Zod スキーマで数値 `2` に変換できます。上の例のように各フィールドのスキーマをまとめて `query` に渡します。日付の組など複数のフィールドを一緒に検証する場合は Zod オブジェクトを使います。TypeScript がルートの状態、ガード、書き込みで使う変換後の型を推論します。フィールドのスキーマは `query.param` でも使えます。

```ts
import { createMemoryHistory, createRouter } from '@xmob/routing';
import { z } from 'zod';

const history = createMemoryHistory({ initialEntries: ['/catalog?page=2&tag=books'] });
const router = createRouter({ history });
const pageNumber = z.coerce.number().int().positive().catch(1);
const catalog = router.route('/catalog', {
  query: z
    .object({
      page: pageNumber,
      tag: z.array(z.string()).default([]),
      archived: z.stringbool().default(false),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    })
    .refine(({ from, to }) => !from || !to || from <= to),
});

await router.start();
const page = router.query.param('page', pageNumber);
console.log(page.value, page.rawValue); // 2, "2"
console.log(catalog.query.tag); // ['books']
await page.set(3);
await catalog.update({ query: { archived: true } });
// /catalog?page=3&tag=books&archived=true

router.destroy();
history.destroy();
```

- 単一値のフィールドは最初の値を読みます。`z.coerce.number()` は数値を、`z.stringbool()` は `false` や `0` といったフラグを解析します。配列のフィールドはすべての値を受け取り、`tag=books` だけでも `['books']` になります。
- ないキーは `undefined` になります。`.optional()` で省略可にするか、`.default(value)` で既定値を指定するか、`.catch(value)` で不正な入力を置き換えます。未処理の検証エラーがあると、ガードの実行や履歴の変更前に移動が拒否されます。単独のフィールドでは `.value` の読み取り時に検証します。
- 一致した各ルートが独自の同期スキーマを実行します。子は変換済みのフィールドを継承し、上書きできます。Zod オブジェクトの場合は追加の検証条件や未知のキーの扱いも適用されます。
- URL に書き戻すとき、ルーターは変換済みの値で `.encode()` を呼びます。日付は ISO 文字列になります。JSON など独自の形式では [`z.codec()`](https://zod.dev/codecs) で双方向の変換を定義します。一方向の `.transform()` は URL を読めますが、書き戻すと例外が発生します。

## ダイアログ用の仮想ルート {#virtual-routes}

専用のパスがないダイアログでも「戻る」で閉じたいことがあります。ここでは `filters` が `?dialog=filters` に従い、`preview` は ID だけをメモリに保持します。独自の `open` と `close` は明示的に呼んだときに動きます。URL が別の操作で変わった場合、ダイアログは履歴に書き込まずに追従します。

`checkOpened` の中では引数の `route.query` を読みます。移動後のフィルターが入っているので、未保存の編集があれば `beforeClose` で「戻る」を拒否し、ダイアログと URL を一致させられます。ほかの場所では `router.query` が現在の URL を示します。`checkOpened` は同期関数とし、内部で状態を変えないでください。

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter();
let hasUnsavedFilters = false;
const filters = router.virtual({
  checkOpened: (route) => route.query.dialog === 'filters',
  beforeClose: () => !hasUnsavedFilters,
  open: () => router.query.update({ dialog: 'filters' }),
  close: () => router.query.delete(['dialog']),
});
const preview = router.virtual<{ id: number }>();

await router.start();
await filters.open();
hasUnsavedFilters = true;
await router.back(); // false, the dialog stays open
hasUnsavedFilters = false;
await router.back(); // true
await preview.open({ params: { id: 42 } });
await preview.close();
router.destroy();
```

## 履歴と未保存の変更 {#choose-and-block-a-history}

既定ではクライアントでブラウザーのパスを、サーバーでメモリ上の履歴を使います。`#/settings` のようなリンクには `createHashHistory()` を使います。iframe ではブラウザー用のどちらの履歴ファクトリーにもその `window` を渡せます。メモリ上の履歴の途中から始めるには `initialEntries` と `initialIndex` を設定します。

```ts
import { observable } from '@xmob/core';
import { blockHistoryWhile, createBrowserHistory, createRouter } from '@xmob/routing';

const history = createBrowserHistory();
const router = createRouter({ history });
const dirty = observable.box(false);
const stop = blockHistoryWhile(dirty.get, {
  history,
  blocker(tx) {
    if (window.confirm('Discard your edits?')) {
      dirty.set(false);
      void tx.retry().catch(console.error);
    }
  },
});

await router.start();
dirty.set(true);
await router.navigate({ url: '/settings' });
stop();
router.destroy();
history.destroy();
```

`dirty` が true の間は `blockHistoryWhile` が移動前に確認を求めます。`retry()` を呼ぶ前にブロックを解除しないと、また止められます。ブロック中にタブを閉じると、ブラウザー標準の警告も有効になります。

`history.block` は移動を捕捉し、ブロックを解除する関数を返します。`blockHistoryWhile` には解除用の `AbortSignal` も渡せます。ブロック状態の表示には `isBlocked`、`blockersCount`、`lastBlockedTx` を読みます。完了した移動を記録するには `history.listen` で `action` と `location` を読み取ります。

ルーターが自分で作った履歴はルーターが破棄します。外から渡した場合は自分で破棄してください。「戻る」「進む」で正しい項目に移れるよう、1 つの履歴ではルーターを 1 つだけ動かし、API 経由で書き込みます。

## サーバーリクエストごとにルーターを作る {#request-scoped-routing-and-di}

同じルートのモデルは `ROUTER` トークンで同じルーターを取得できます。サーバーではリクエストごとに新しい[インジェクター](di.md)を用意してファクトリーを登録します。履歴の初期値はリクエストの URL です。ルーターはインジェクターが解放します。この例では履歴を別に作ったので、履歴も明示的に解放します。

```ts
import { createInjector } from '@xmob/core';
import { ROUTER, createMemoryHistory, createRouter } from '@xmob/routing';

export async function resolvePage(url: string) {
  const root = createInjector([
    {
      provide: ROUTER,
      useFactory: () =>
        createRouter({ history: createMemoryHistory({ initialEntries: [url] }) }),
    },
  ]);
  const router = root.get(ROUTER);
  const project = router.route('/projects/:id');
  try {
    await router.start();
    return { projectId: project.params?.id, notFound: router.isNotFound };
  } finally {
    root.destroy();
    router.history.destroy();
  }
}
```

[SSR](ssr.md) ではレンダリングが完了してからルートインジェクターを破棄します。ブラウザーでもハイドレーション前に同じルートを宣言します。

## ルートを開いたらプロジェクトやパネルを読み込む {#load-data-or-connect-a-module}

次の[クエリ](queries.md)は開いているプロジェクトの ID を読みます。プロジェクトを切り替えるとキーが変わります。ページを離れると関数は `null` を返し、購読が解除されます。キャンセルとキャッシュはクエリクライアントが処理します。

```ts
import { createRouter } from '@xmob/routing';
import { createQueryClient, query } from '@xmob/queries';

const router = createRouter();
const client = createQueryClient();
const project = router.route('/projects/:id');
const details = query(() => {
  const id = project.params?.id;
  if (!project.isOpened || !id) return null;
  return {
    client,
    key: ['project', id],
    fn: async ({ signal }) => {
      const response = await fetch('/api/projects/' + encodeURIComponent(id), { signal });
      if (!response.ok) throw new Error(response.statusText);
      return response.json();
    },
  };
});

await router.start();
export function shutdown() {
  details.destroy();
  client.destroy();
  router.destroy();
}
```

ルートを開いたときに[モジュール](modules.md#load-a-feature-on-demand)を読み込むには、`afterOpen` で接続して `connection.disconnect` を返します。読み込みが終わる前にユーザーが移動すれば、パネルはマウントされません。

```ts
import { createModule, type ModuleLoader } from '@xmob/core/modules';
import { createRouter } from '@xmob/routing';

export function createWorkspace(load: ModuleLoader) {
  const modules = createModule();
  const router = createRouter();
  router.route('/review', {
    afterOpen() {
      const connection = modules.connect('review', load);
      void connection.ready.catch(console.error);
      return connection.disconnect;
    },
  });
  return {
    start: () => router.start(),
    destroy() {
      router.destroy();
      modules.destroy();
    },
  };
}
```
