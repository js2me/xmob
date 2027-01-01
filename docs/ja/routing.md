# ルーティングとナビゲーション {#routing-and-navigation}

`@xmob/routing` では現在のルート、パス、クエリパラメーターが監視対象です。別のプロジェクトに移動するとき、コンポーネントのマウント前に[プロジェクトのデータを取得](#load-data-or-connect-a-module)できます。

```sh
npm install @xmob/core @xmob/routing
```

URL パラメーターを検証、変換する場合は [Zod](https://zod.dev/) を別途インストールします。ルートと生の文字列の読み取りだけなら不要です。

```sh
npm install 'zod@^4.1.1'
```

## ルートの定義とパラメーターの指定 {#declare-routes}

アプリのルーターを作り、起動時に必要なルートを宣言します。描画前に `router.start()` の完了を待ちます。アドレスバーの URL を確認するので、ブックマークから開いても最初から正しいページが表示されます。`start()` をもう一度呼ぶと最初の起動結果が返ります。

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

`user.open` でユーザー `42` のファイル一覧の 2 ページ目を開きます。続く `user.update` はページ番号だけを変更します。URL `/users/42?tab=files&page=3` にはユーザー ID と選択したタブが残ります。

- `open` は履歴にエントリーを追加します。`update` は現在のエントリーを置き換え、指定していないパスとクエリのパラメーター、フラグメント、状態を保持します。前の履歴を残すには `replace: false`、以前のクエリパラメーターを破棄するには `mergeQuery: false` を指定します。
- `createUrl` は移動せずに URL を作ります。結果を `router.history.createHref(url)` に渡すと `#` による移動でも使えるリンクになります。すでに URL がある場合は `router.navigate({ url, query, hash, state, replace })` で移動します。
- `back()`、`forward()`、`go(delta)` はルーターと履歴の両方で使えます。結果は `await` で取得します。移動が反映されると `true`、拒否、キャンセル、別の移動による置き換えの場合は `false` です。エラーが起きると Promise が拒否されます。
- グループ内のルートや子孫が 1 つでも開いている間、グループも開いたままです。この例では `pages.open()` が `index` で指定した `home` を開きます。指定がなければ `index: true` を探し、次に開ける最初のサブグループを探します。移動先がなければ `canNavigate` は `false` です。

## URL とネストしたルートの照合 {#matching-and-nested-paths}

ルーターはパス全体に一致するすべてのルートとその親を開きます。`/users/new` では `/users/new` と `/users/:id` の両方が `router.matches` に入ることがあります。先頭が一致するだけではページは開きません。

最初の例では `/users/42/unknown` に対応するルートがないため、`router.isNotFound` が `true` になり、アプリは 404 ページを表示できます。[仮想ルート](#virtual-routes)は開いたままにできます。

表示するページは `isOpened` で選び、メニューの該当箇所は `isPathMatched` で強調します。一致したパスは `path`、デコード済みパラメーターは `params` で確認します。ツリー内の位置は `parent`、`children`、`hasOpenedChildren` で分かります。非アクティブなパスのパラメーターは `null` です。

移動せずに完全一致を調べるには `matchPath(path?)` を使います。この例の `baseUrl` は共通の接頭辞 `/app` を指定します。関数 `params` は文字列の `id` を数値の `projectId` に変換します。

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

子は親のパスパラメーターとクエリスキーマを継承します。パスから得る元の値は文字列か文字列の配列です。`params` 関数で変換するか、`false` または `null` を返して一致を取り消せます。この例では `new` が数字ではないので、`/app/projects/new` に対して `project` は開きません。

起動後もルートを追加できます。ツリーを変更した後は `await router.ready` で現在の URL の再確認を待ちます。枝を削除するには `route.destroy()` を呼ぶか、宣言時に `signal` を渡し、後で中断します。

## ページを開く前にアクセス権を確認する {#guard-a-transition}

`/account` を開く前に `beforeOpen` でセッションを確認します。サーバーが `401` を返すと `/login` にリダイレクトします。検証に成功すると `afterOpen` が `/api/activity` への接続を開きます。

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

リダイレクトは既定で現在の履歴項目を置き換えます。リダイレクトがループすると移動の Promise が拒否されます。

ルーターはまず子から親へ `beforeClose` を呼び、次に開くか更新するルートで親から子へ `beforeOpen` を呼びます。同じ階層では登録順です。どのガードでも `false` を返せば移動全体を取り消せます。

ガードには遷移先と `AbortSignal` が渡されます。ガードがキャンセルを無視しても新しい遷移が優先されます。戻る、進むの操作ではチェックの完了前に URL が変わる場合があります。拒否された場合はルーターが以前のエントリーを復元します。

URL とルートの状態は同時に更新されます。`afterOpen` に渡る新しいシグナルは `afterUpdate` が呼ばれても有効です。ルートを離れるとき、ルーターはキャンセルを通知します。この例では `abort` ハンドラーが `source.close()` を呼びます。続いてルーターは`afterOpen` が返した終了処理を実行して `afterClose` を呼びます。この段階でフックがエラーを返すと呼び出し側に伝わりますが、移動はすでに完了しています。

あるルートだけを制御するには、リアクティブな判定関数 `checkOpened` を指定します。ほかの一致したルートは開いたままです。

## クエリパラメーター {#work-with-query-parameters}

`router.query.data` で元のパラメーターを参照できます。ルーターなしで使うには `createQueryParams` に履歴を渡します。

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

`tag.set` で URL に `tag` の値を 2 つ追加し、`query.update` でページ番号を変更します。フラグメント `#items` は維持されます。

- `query.set` はクエリ文字列を置き換え、`query.update` はフィールドをマージし、`query.delete` はフィールドを削除します。既定ではどれも履歴に項目を追加します。`tag.set` は現在の項目を置き換えます。`replace` で動作を選べます。
- リンクを作るには `query.createUrl(patch, path?)` または `field.createUrl(value)` を使います。クエリを更新してもフラグメントは保持され、ナビゲーションガードが実行されます。
- 変換前の値は文字列です。キーが複数回あれば文字列の配列、なければ `undefined` です。削除するには `null`、`undefined`、`[]` のどれかを書き込みます。`parseSearchString` と `buildSearchString` は `URLSearchParams` を使います。

### Zod によるパラメーターの解析と検証 {#validate-query-parameters-with-zod}

独立したフィールドには Zod スキーマのマップを `query` に渡します。開始日と終了日など複数のフィールドをまとめて検証する場合は `z.object` を使います。この例では `.refine` が開始日が終了日以前であることを確認します。TypeScript はルートの状態、ガード、書き込みに使う型を推論します。フィールドのスキーマは `query.param` でも使えます。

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

`page.rawValue` には URL の文字列 `'2'` が入ります。`page.value` にはスキーマ `pageNumber` で変換した数値 `2` が入ります。

- 単一値のフィールドは最初の値を読みます。`z.coerce.number()` は数値を、`z.stringbool()` は `false` や `0` といったフラグを解析します。配列のフィールドはすべての値を受け取り、`tag=books` だけでも `['books']` になります。
- ないキーは `undefined` になります。`.optional()` で省略可にするか、`.default(value)` で既定値を指定するか、`.catch(value)` で不正な入力を置き換えます。未処理の検証エラーがあると、ガードの実行や履歴の変更前に移動が拒否されます。単独のフィールドでは `.value` の読み取り時に検証します。
- 一致した各ルートが独自の同期スキーマを実行します。子は変換済みのフィールドを継承し、上書きできます。`z.object`の場合は追加の検証条件や未知のキーの扱いも適用されます。
- URL に書き戻すとき、ルーターは変換済みの値で `.encode()` を呼びます。日付は ISO 文字列になります。JSON など独自の形式では [`z.codec()`](https://zod.dev/codecs) で`decode` と `encode`を定義します。一方向の `.transform()` は URL を読めますが、書き戻すと例外が発生します。

## 仮想ルート {#virtual-routes}

仮想ルートでは専用のパスなしでダイアログを開けます。この例では `filters` は URL パラメーター `dialog=filters` に連動し、`preview` は `open()` と `close()` で制御します。

`checkOpened` では `route.query` に遷移先のパラメーターが入り、`router.query.data` は現在の URL を示します。`checkOpened` は副作用のない同期関数にします。ダイアログを閉じないようにするには `beforeClose` から `false` を返します。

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

`hasUnsavedFilters` が `true` の間は `router.back()` が `false` を返し、ダイアログは開いたままです。保存後に戻るとダイアログが閉じます。ブラウザーの履歴で移動した場合は、新しい履歴を追加せず、`open` と `close` のハンドラーも呼びません。これらは同名のメソッドを明示的に呼んだときだけ実行されます。

## 履歴と未保存の変更 {#choose-and-block-a-history}

既定ではクライアントでブラウザーのパスを、サーバーでメモリ上の履歴を使います。`#/settings` のようなリンクには `createHashHistory()` を使います。`iframe` ではブラウザー用のどちらの履歴ファクトリーにもその `window` を渡せます。メモリ上の履歴の途中から始めるには `initialEntries` と `initialIndex` を設定します。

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

`dirty.get()` が `true` を返す間は、`/settings` を開こうとすると `blocker` が実行されます。ユーザーが変更の破棄に同意すれば `dirty.set(false)` でブロックを解除し、`tx.retry()` で移動をやり直します。`retry()` の前に解除しないと、また同じ確認が行われます。ブロック中にタブを閉じると、ブラウザー標準の警告も有効になります。

`history.block` は移動を捕捉し、ブロックを解除する関数を返します。`blockHistoryWhile` を止めるには `stop()` を呼ぶか、`AbortSignal` を渡して後でキャンセルを通知します。ブロック状態の表示には `isBlocked`、`blockersCount`、`lastBlockedTx` を読みます。完了した移動を記録するには `history.listen` で `action` と `location` を読み取ります。

`router.destroy()` を呼ぶとルーターが自分で作った履歴も破棄します。外から `history` を渡した場合は自分で `history.destroy()` を呼びます。「戻る」「進む」で正しい項目に移れるよう、1 つの履歴ではルーターを 1 つだけ動かし、履歴 API 経由でアドレスを変更します。

## サーバーリクエストごとにルーターを作る {#request-scoped-routing-and-di}

同じルートのモデルは `ROUTER` トークンでルーターを共有します。サーバーではリクエストごとに[インジェクター](di.md)を作り、受け取った URL で履歴を初期化します。ルーターはインジェクターが解放します。自分で渡した履歴は別途解放してください。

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

`/projects/42` を渡すと `resolvePage` は `{ projectId: '42', notFound: false }` を返します。`root.destroy()` がルーターを解放します。`history` で渡した履歴は別途解放します。

[SSR](ssr.md) ではレンダリングが完了してからルートインジェクターを破棄します。ブラウザーでもハイドレーション前に同じルートを宣言します。

## ルートを開くときのデータやモジュールの読み込み {#load-data-or-connect-a-module}

[クエリキー](queries.md)に `project.params?.id` を含めると、プロジェクトごとに別の項目が作られます。プロジェクトを切り替えると `query` がそのデータを取得します。ルートが閉じると設定関数が `null` を返し、xmob が購読を解除します。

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

`afterOpen` で [`modules.connect` を呼んでモジュールを接続](modules.md#load-a-feature-on-demand)します。`connection.disconnect` を返すとルートが閉じるときにルーターがモジュールを切り離します。読み込みの完了前に閉じた場合、xmob は `mount` を呼びません。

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
