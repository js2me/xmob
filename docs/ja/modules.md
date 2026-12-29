# モジュールの読み込みと切り離し {#modular-architecture}

進捗パネルを閉じたら、パネルの購読は止めても、アプリではファイルを数え続けたいところです。`createModule()` を使うとパネル専用のサービスと購読をまとめて 1 回の呼び出しで切り離せます。同じ API をバックグラウンド処理、プラグイン、[マイクロフロントエンド](#microfrontends)にも使えます。

## 進捗をログに出すプラグイン {#connect-a-local-plugin}

まずは同じファイルにプラグインを書きます。確認済みの件数が変わるたびに、その数を出力します。画面や別のビルドがなくても試せます。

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

ログには `0` と `1` が出ます。`log.disconnect()` の後でアプリの件数が `2` になっても、ログには出ません。プラグインが `mount` で[購読](reactions.md)を作ったので、切断時に接続の[インジェクター](di.md)が解除しました。`reviewed` は引き続きアプリが保持しています。

## パネルを開くときだけ読み込む {#load-a-feature-on-demand}

`ModuleLoader` はログの例のようにモジュールをすぐに返すことも、Promise を返すこともできます。`import()` を使えばパネルを別ファイルに置けます。`mount` をエクスポートし、専用のサービスが必要なら `providers` もエクスポートします。

[実例](examples.md)の **モジュール** タブを試すか、ローカルで `pnpm dev:modules` を実行します。[進捗パネルのコード](examples.md#connect-a-module)も確認できます。

### アプリからパネルを開閉する {#connect-from-the-host}

アプリはルートインジェクターに `Workspace` を一度だけ登録します。アプリとパネルがどちらも `workspace.ts` からクラスをインポートするので、同じキーで現在のワークスペースを取得できます。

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

### パネル専用のサービスを用意する {#mount-the-module}

`await openReview()` でプロジェクト名を表示し、`closeReview()` でパネルを取り除きます。開き直すと `Review` は新しくなり、`Workspace` は同じままです。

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

ルートに合わせてパネルを開くには [`afterOpen`](routing.md#load-data-or-connect-a-module) で接続します。モジュールでは[アプリのクエリキャッシュを再利用する](queries.md#choose-the-cache-lifetime)か、専用のクライアントを登録できます。

## 読み込み中にパネルを閉じた場合 {#readiness-and-cancellation}

`connect(id, load, providers?)` はすぐに `ModuleConnection` を返します。読み込みの完了前でも切断できます。同じ ID でもう一度接続すると、読み込み中または接続済みのオブジェクトが返ります。新しいバージョンを読み込むには先に古い接続を切ります。

接続ごとに子インジェクターがあります。まず第 3 引数で渡したアプリ側のプロバイダーを登録し、次にモジュールがエクスポートした `providers` を登録します。`connection.ready` が `true` で解決されたら、`connection.injector.get(Token)` で公開サービスを取得できます。

ローダーは `AbortSignal` を受け取ります。`import()` の途中で切断するとシグナルが中断を通知し、`mount` は実行されず、`ready` は `false` で解決されます。ファイル自体は最後までダウンロードされることがあります。起動に失敗すると `ready` は拒否され、xmob が登録済みのリソースを解放し、同じ ID で再試行できるようになります。

`mount` が非同期なら各 `await` の後、UI を操作する前に `signal.aborted` を確認します。リソースを確保したらすぐに `onDestroy` で終了処理を登録します。`mount` から終了処理を直接、または Promise で返すこともできます。切断後に届いた場合はすぐに実行されます。

接続を 1 つ閉じるには `disconnect(id)` または `connection.disconnect()` を使います。`modules.destroy()` は親インジェクターを残してすべての接続を閉じます。親を破棄した場合もその接続が閉じます。

## React でパネルを描画する {#attach-a-component}

`review.ts` を `review.tsx` に変更し、中身を次のコードに置き換えます。ホストページには `<div id="review"></div>` を追加します。[`component`](models.md) にモジュールのインジェクターを渡すことで、`Panel` がアプリの `Workspace` を取得できます。

```tsx
import { component, inject } from '@xmob/core';
import type { ModuleContext } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';
import { Workspace } from './workspace.js';

class Panel {
  workspace = inject.get(Workspace);
}

export function mount({ injector }: ModuleContext) {
  const Page = component(Panel, (panel) => <h1>{panel.workspace.name}</h1>, { injector });
  const root = createRoot(document.getElementById('review')!);
  root.render(<Page />);
  return () => root.unmount();
}
```

パネルを切り離すと終了処理が `root.unmount()` を呼びます。ほかのモジュールは動き続けます。

## マイクロフロントエンド {#microfrontends}

別途デプロイしたパネルも `connect` で接続し、`mount` をエクスポートします。アプリは Module Federation のランタイムや独自のレジストリからパネルを読み込めます。URL の選択、キャッシュの対象、再試行の処理はアプリが担当します。

### 別々のビルド間でサービスを共有する {#independent-bundles}

各ビルドがそれぞれ `Workspace` クラスを含んでいると、2 つのコンストラクターは別の[注入トークン](di.md#resolve-dependencies)になります。`new InjectionToken('name')` を 2 回呼んでもキーは異なります。バージョンを含む文字列と値の型をそろえ、両ビルドで同じ共有トークンを宣言してください。

```ts
import { InjectionToken } from '@xmob/core';

export const SharedWorkspace = InjectionToken.shared<{ name: string }>('review/v1/workspace');
export const Target = InjectionToken.shared<HTMLElement>('review/v1/target');
```

`connect` の第 3 引数で、アプリの既存のワークスペースとパネルを描画する DOM 要素を渡します。

- `{ provide: SharedWorkspace, useExisting: Workspace }` を登録します。パネルでは `workspace = inject.get(SharedWorkspace)` で読み取ります。
- `{ provide: Target, useValue: container }` を登録します。`mount` の中で `createRoot(inject.get(Target))` を呼びます。

可能ならコア、各フレームワーク、アダプターはそれぞれ 1 つのコピーを共有します。同じ JavaScript レルム内で互換性のある xmob 同士は、バージョン付きのシンボルを使って追跡と現在の同期的な注入コンテキストを共有します。ルートインジェクターはそれぞれ独立しています。別のウィンドウ、ワーカー、互換性のないバージョンとの間ではメッセージやデータのスナップショットをやり取りします。

現在のコアは依存グラフのプロトコル第 4 版を使います。フィールドのメタデータを各インスタンスに保存し、読み取りのたびに依存関係のマップを再利用します。古いプロトコルはリアクションのキューと注入コンテキストが別です。監視対象やインジェクターを共有する場合は[両方をまとめてビルドし直し、デプロイしてください](migration.md#upgrading-independent-bundles)。

[結合テスト](../tests/microfrontends.test.ts)では [React アプリ](../tests/fixtures/host.tsx)と [Solid パネル](../tests/fixtures/remote.tsx)を別々にビルドします。どちらかで共有カウンターを増やし、パネルを接続し直してみてください。共有カウンターの値は残り、パネル専用のカウンターは 0 から始まります。
