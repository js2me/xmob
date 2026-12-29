# モジュールの読み込みと切り離し {#modular-architecture}

`createModule()` はプラグイン、バックグラウンドタスク、[マイクロフロントエンド](#microfrontends)の接続を管理します。接続ごとに専用のインジェクターがあり、切断時にそのサービスと購読が解放されます。

## ローカルプラグインの接続 {#connect-a-local-plugin}

ローカルプラグインは UI や個別のビルドなしで動作します。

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

`mount` で作成した[購読](reactions.md)はモジュールの[インジェクター](di.md)が管理します。切断すると購読は解除され、モジュール外で定義した `reviewed` の値は残ります。

## モジュールの遅延読み込み {#load-a-feature-on-demand}

`ModuleLoader` はモジュールまたは Promise を返します。`import()` を使うと `connect` の呼び出し時に読み込みが始まります。モジュールから `mount` と、必要に応じてローカルの `providers` をエクスポートします。

[実例](examples.md)の **モジュール** タブと[モジュールのコード](examples.md#connect-a-module)を確認できます。ローカルで試すには `pnpm dev:modules` を実行します。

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

再接続時には新しい `Review` が作られ、ルートインジェクターの `Workspace` は再利用されます。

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

`connect(id, load, providers?)` はすぐに `ModuleConnection` を返します。読み込みの完了前でも切断できます。同じ ID でもう一度接続すると、読み込み中または接続済みのオブジェクトが返ります。新しいバージョンを読み込むには先に古い接続を切ります。

接続ごとに子インジェクターがあります。まず第 3 引数で渡したアプリ側のプロバイダーを登録し、次にモジュールがエクスポートした `providers` を登録します。`connection.ready` が `true` で解決されたら、`connection.injector.get(Token)` で公開サービスを取得できます。

ローダーは `AbortSignal` を受け取ります。`import()` の途中で切断するとシグナルが中断を通知し、`mount` は実行されず、`ready` は `false` で解決されます。ファイル自体は最後までダウンロードされることがあります。起動に失敗すると `ready` は拒否され、xmob が登録済みのリソースを解放し、同じ ID で再試行できるようになります。

`mount` が非同期なら各 `await` の後、UI を操作する前に `signal.aborted` を確認します。リソースを確保したらすぐに `onDestroy` で終了処理を登録します。`mount` から終了処理を直接、または Promise で返すこともできます。切断後に届いた場合はすぐに実行されます。

接続を 1 つ閉じるには `disconnect(id)` または `connection.disconnect()` を使います。`modules.destroy()` は親インジェクターを残してすべての接続を閉じます。親を破棄した場合もその接続が閉じます。

## React コンポーネントのマウント {#attach-a-component}

`review.ts` を `review.tsx` に変更し、中身を次のコードに置き換えます。ホストページに `<div id="review"></div>` を追加します。`mount` の中で `Panel` を宣言すると接続ごとに別の[親インジェクター](models.md#component-options)を使えます。

```tsx
import { component, inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';
import { Workspace } from './workspace.js';

export function mount({ injector }: ModuleContext) {
  class Panel {
    static injector = injector;
    workspace = inject.get(Workspace);
  }

  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>);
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
