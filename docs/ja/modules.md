# モジュールの読み込みと切り離し {#modular-architecture}

`createModule()` はプラグイン、バックグラウンドタスク、[マイクロフロントエンド](#microfrontends)の接続を管理します。接続ごとに専用のインジェクターがあり、切断時にそのサービスと購読が解放されます。

## ローカルプラグインの接続 {#connect-a-local-plugin}

プラグイン `review-log` は確認済みのファイル数をコンソールに出力します。UI や個別のビルドは不要です。

```ts
import { autorun, observable } from '@xmob/core';
import { createModule } from '@xmob/core/modules';

const reviewed = observable.box(0);
const modules = createModule();
const log = modules.connect('review-log', () => ({
  mount() {
    autorun(() => console.log(reviewed.get()));
  },
}));

await log.ready; // Prints 0.
reviewed.set(1); // Prints 1.
log.disconnect();
reviewed.set(2); // The count changes silently.
modules.destroy();
```

`log.disconnect()` はモジュールの[インジェクター](di.md)を破棄し、`mount` で作成した[購読](reactions.md)を解除します。`reviewed.set(2)` の後、カウンターは `2` になりますが、プラグインはもう値を出力しません。

## モジュールの遅延読み込み {#load-a-feature-on-demand}

`ModuleLoader` はモジュールまたは Promise を返します。`import()` を使うと `connect` の呼び出し時に読み込みが始まります。モジュールから `mount` と、必要に応じてローカルの `providers` をエクスポートします。

[2 つのカウンターの例](examples.md#connect-a-module)でモジュールの再接続を試せます。ローカルで実行するには `pnpm dev:modules` を使います。

### ホストアプリからの接続 {#connect-from-the-host}

ルートインジェクターの `Workspace` を共有するには、アプリとモジュールで同じコンストラクターをトークンとして使います。同じビルド内なら、同じファイルからクラスをインポートします。

```ts
// workspace.ts
export class Workspace {
  name = 'project-a';
}
```

```ts
// host.ts
import { createInjector } from '@xmob/core';
import { createModule } from '@xmob/core/modules';
import { Workspace } from './workspace.js';

const root = createInjector([Workspace]);
const modules = createModule(root);

export function openReview() {
  return modules.connect('review', () => import('./review.js')).ready;
}

export function closeReview() {
  modules.disconnect('review');
}

export function shutdown() {
  root.destroy();
}
```

<div id="mount-the-remote"></div>

### モジュール内のプロバイダー {#mount-the-module}

`openReview()` はモジュール `review` を読み込み、モジュールはサービス `Review` を登録して `project-a` と表示します。`closeReview()` が要素を削除し、`Review` を解放します。再接続するとモジュールは新しい `Review` と以前の `Workspace` を取得します。

```ts
// review.ts
import { inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { Workspace } from './workspace.js';

class Review {
  workspace = inject.get(Workspace);
}

export const providers = [Review];

export function mount({ onDestroy }: ModuleContext) {
  const view = document.createElement('section');
  view.textContent = inject.get(Review).workspace.name;
  document.body.append(view);
  onDestroy(() => view.remove());
}
```

接続をルートのライフサイクルに合わせるには、[`afterOpen`](routing.md#load-data-or-connect-a-module) でモジュールを接続し、`connection.disconnect` を返します。モジュールは[アプリのクエリキャッシュを再利用](queries.md#choose-the-cache-lifetime)することも、専用のクライアントを登録することもできます。

## 接続の完了とキャンセル {#readiness-and-cancellation}

`connect(id, load, providers?)` はすぐに `ModuleConnection` を返します。読み込みの完了前でも切断できます。同じ `id` でもう一度接続すると、読み込み中または接続済みのオブジェクトが返ります。新しいバージョンを読み込むには先に古い接続を切ります。

接続ごとに子インジェクターがあります。まず `connect` の第 3 引数で渡したプロバイダーを登録し、読み込みが終わるとモジュールの `providers` を登録します。同じトークンに対してモジュールがアプリ側のプロバイダーを置き換えられるのは、最初に値を取得するまでです。

読み込み中に `connection.injector.get(Token)` でアプリ側のプロバイダーから値を取得すると、置き換え時に [xmob 9](errors/9.md) が発生します。モジュールは起動せず、`await connection.ready` が例外を投げます。

- `await connection.ready` が `true` を返したら、`connection.injector.get(Token)` でサービスを取得できます。
- `import()` の途中で切断すると、ローダーは `AbortSignal` でキャンセル通知を受け取ります。ファイルが読み込まれても `mount` は実行されず、`await connection.ready` は `false` を返します。
- 読み込みや起動に失敗すると xmob がリソースを解放し、`await connection.ready` は例外を投げます。その後は同じ `id` で再接続できます。

`mount` が非同期なら各 `await` の後、UI を操作する前に `signal.aborted` を確認します。リソースを確保したらすぐに `onDestroy` で終了処理を登録します。`mount` から終了処理を直接、または Promise で返すこともできます。切断後に届いた場合はすぐに実行されます。

接続を 1 つ閉じるには `disconnect(id)` または `connection.disconnect()` を使います。`modules.destroy()` は親インジェクターを残してすべての接続を閉じます。親を破棄した場合もその接続が閉じます。

## React コンポーネントのマウント {#attach-a-component}

`review.ts` を `review.tsx` に変更し、中身を次のコードに置き換えます。ホストページに `<div id="review"></div>` を追加します。`mount` の中で `component` を呼び出し、接続の[親インジェクター](models.md#component-options)を渡します。

```tsx
import { component, inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';
import { Workspace } from './workspace.js';

export function mount({ injector }: ModuleContext) {
  class Panel {
    workspace = inject.get(Workspace);
  }

  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>, { injector });
  const root = createRoot(document.getElementById('review')!);
  root.render(<Page />);
  return () => root.unmount();
}
```

## マイクロフロントエンド {#microfrontends}

個別にデプロイしたモジュールも `mount` をエクスポートし、`connect` で接続します。ホストは Module Federation や独自のレジストリを利用でき、URL、キャッシュ、再試行を管理します。

### 別々のビルド間でサービスを共有する {#independent-bundles}

各ビルドが個別に `Workspace` クラスを含む場合、コンストラクターは別々の[注入トークン](di.md#resolve-dependencies)になります。`inject.token('name')` の呼び出しも毎回異なるトークンを作ります。両方のビルドで `inject.token.shared` に同じバージョン付き文字列と値の型を指定します。

```ts
import { inject } from '@xmob/core';

export const SharedWorkspace = inject.token.shared<{ name: string }>('review/v1/workspace');
export const Target = inject.token.shared<HTMLElement>('review/v1/target');
```

`connect` の第 3 引数に既存の `Workspace` インスタンスとマウント先の DOM 要素のプロバイダーを渡します。

- `{ provide: SharedWorkspace, useExisting: Workspace }` を指定すると、`inject.get(SharedWorkspace)` は同じインスタンスを返します。
- `{ provide: Target, useValue: container }` を登録します。`mount` の中で `createRoot(inject.get(Target))` を呼びます。

可能ならコア、各フレームワーク、アダプターはそれぞれ 1 つのコピーを共有します。同じ JavaScript レルム内で互換性のある xmob 同士は、バージョン付きのシンボルを使って追跡と現在の同期的な注入コンテキストを共有します。ルートインジェクターはそれぞれ独立しています。別のウィンドウ、ワーカー、互換性のないバージョンとの間ではメッセージやデータのスナップショットをやり取りします。

現在のコアは依存グラフのプロトコル第 4 版を使います。フィールドのメタデータを各インスタンスに保存し、読み取りのたびに依存関係のマップを再利用します。古いプロトコルはリアクションのキューと注入コンテキストが別です。監視対象やインジェクターを共有する場合は[両方をまとめてビルドし直し、デプロイしてください](migration.md#upgrading-independent-bundles)。

[結合テスト](../tests/microfrontends.test.ts)では [React アプリ](../tests/fixtures/host.tsx)と [Solid モジュール](../tests/fixtures/remote.tsx)を別々にビルドします。再接続するとモジュール内の状態は初期化され、共有状態は維持されます。
