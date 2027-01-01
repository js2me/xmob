# サーバーサイドレンダリングとハイドレーション {#server-rendering-and-hydration}

ハイドレーションでは React または Solid がサーバーで生成した HTML にコンポーネントを接続します。初回のレンダリング結果が一致するように、サーバーとブラウザーで同じ初期データを使います。

## サーバーで実行できる処理 {#choose-when-code-runs}

| 処理                                                           | 記述する場所                                                                                    |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 状態の初期化や派生値の計算                                     | サーバーでも使えるフィールド、コンストラクター、ゲッター                                        |
| マウント時にリクエストやタイマーを 1 回開始                    | `xmob()` を使い、コンストラクターに `fetch`、`setTimeout`、`setInterval` を独立した文として書く |
| 独自クライアントの起動、DOM イベントの監視、タイマー ID の保持 | モデルの [`onMount(signal)`](api/component.md#lifetime) メソッド                                |
| prop の変更時にリクエストをやり直す                            | [終了処理付きの `autorun`](reactions.md#restart-work-when-inputs-change)                        |

## リクエストとタイマーの遅延実行 {#automatic-requests-and-timers}

`Badge` は最初に `Ready · 0s` と表示します。ブラウザーでマウントするとステータスを取得し、経過秒数を数え始めます。

```tsx
import { component, makeAutoObservable } from '@xmob/core';

class Status {
  label = 'Ready';
  seconds = 0;

  constructor() {
    makeAutoObservable(this);
    fetch('/api/status')
      .then((response) => {
        if (!response.ok) throw new Error('Status unavailable');
        return response.text();
      })
      .then((text) => {
        this.label = text;
      })
      .catch((error) => {
        if (error.name !== 'AbortError') this.label = 'Offline';
      });
    setInterval(() => this.seconds++, 1000);
  }
}

export const Badge = component(Status, (status) => (
  <output>
    {status.label} · {status.seconds}s
  </output>
));
```

コンストラクターはサーバーでも実行されます。[Vite プラグイン](vite.md#constructor-calls)は `fetch` のチェーン全体と `setInterval` の呼び出しをブラウザーでのマウントまで延期します。アンマウント時にタイマーが停止し、処理中のリクエストはキャンセルされます。

`fetch` に独自のシグナルを渡すと、xmob は `AbortSignal.any` でインジェクターのシグナルとまとめます。どちらのシグナルでもリクエストを取り消せます。キャンセル時も `.catch()` と `.finally()` が実行されます。この例では `error.name` を調べ、`AbortError` の場合はステータスを `Offline` に変更しないようにしています。

データの取得後にさらに非同期処理が続く場合は、コンストラクターで [`const { signal } = inject.get(Injector)`](api/create-injector.md#lifetime) を使ってシグナルを保存し、モデルを更新する前に `signal.aborted` を確認します。

## onMount で接続を開く {#custom-startup-with-onmount}

この例ではオンラインのユーザー数を表示します。[`onMount(signal)`](api/component.md#lifetime) が `EventSource` でサーバーとの接続を開き、メッセージを購読します。このメソッドはサーバーでは実行されません。

```tsx
import { component, observable, type OnMount } from '@xmob/core';

class Presence implements OnMount {
  online = observable.box(0);

  onMount(signal: AbortSignal) {
    const events = new EventSource('/api/presence');
    events.addEventListener('message', (event) => this.online.set(Number(event.data)), {
      signal,
    });
    return () => events.close();
  }
}

export const PeopleOnline = component(Presence, (model) => (
  <output>{model.online.get()} online</output>
));
```

アンマウント時に xmob はまずキャンセルを通知します。`addEventListener` に `signal` を渡してあるため、ブラウザーはメッセージのリスナーを解除します。次に xmob が `onMount` の返した関数を呼び、`events.close()` で接続を閉じます。

非同期の `onMount` も終了処理を返せます。待機中にアンマウントされた場合、xmob は返された関数をすぐに実行します。遅れて届いた結果を使う前に `signal.aborted` を確認してください。

`onMount` はコンポーネントのモデル自体に定義します。中ではプロバイダーのサービスを利用できます。prop が変わってもモデルは同じで、`onMount` は再実行されません。URL の変更時に再接続するなら [`autorun`](reactions.md#restart-work-when-inputs-change) の中で URL を読み取ります。

## リクエストごとに状態を分ける {#per-request-state}

`createPage` 内で `root` を作成し、`Page` の定義時に親インジェクターとして渡すと、リクエストごとに異なる `Project` の値を使えます。モジュールのトップレベルで `root` を作成すると、すべてのリクエストで共有されます。

```tsx
// page.tsx
import { component, createInjector, inject } from '@xmob/core';

const Project = inject.token<string>('project');

export function createPage(project: string) {
  const root = createInjector([{ provide: Project, useValue: project }]);

  class Header {
    project = inject.get(Project);
  }

  const Page = component(Header, (model) => <h1>{model.project}</h1>, { injector: root });
  return { Page, destroy: () => root.destroy() };
}
```

### React のサーバー側 {#react-server}

リクエストごとに `createPage` を呼びます。`renderToString` が HTML を返した場合も、例外を投げた場合も、`finally` がインジェクターを解放します。

```tsx
import { renderToString } from 'react-dom/server';
import { createPage } from './page';

export function renderPage(project: string) {
  const { Page, destroy } = createPage(project);
  try {
    return renderToString(<Page />);
  } finally {
    destroy();
  }
}
```

### React のクライアント側 {#react-client}

サーバーの `renderPage` と同じ `project` を `attachPage` に渡します。

```tsx
import { hydrateRoot } from 'react-dom/client';
import { createPage } from './page';

export function attachPage(container: HTMLElement, project: string) {
  const { Page, destroy } = createPage(project);
  const root = hydrateRoot(container, <Page />);
  return () => {
    root.unmount();
    destroy();
  };
}
```

サーバーが HTML を分割して送信する場合、React が `Suspense` 内でレンダリングをやり直すことがあります。応答が完了するまでインジェクターを保持し、送信の完了時かクライアントによるキャンセル時に `destroy()` を呼びます。[Solid ではレンダリングとハイドレーションに別の関数を使います](solid.md#hydrate-server-html)。

## レンダリングが 2 回行われる場合 {#render-retries}

`component` の同期レンダリング中に同じ[計算用ゲッター](computed.md#when-the-cache-is-shared)を 2 回読むと結果を共有できます。サーバーでの再レンダリングやハイドレーション時には新しいオブジェクトになることがあります。参照の違いがマークアップに影響しないように、オブジェクトの中身から HTML を組み立ててください。`keepAlive` を有効にしても、サーバーでのレンダリングやモデルの準備の後に購読は残りません。

コンストラクター、ゲッター、プロバイダーのファクトリーは試行ごとに実行されることがあります。両アダプターとも、モデルやサービスの準備中に作った `autorun`、`reaction`、`when` の開始を待ちます。レンダリング結果が破棄された場合は開始しません。共有サービスを使うコンポーネントがマウントされると、サービスは登録先のインジェクターで一度だけ有効になります。

コンストラクターが DOM にアクセスする場合は [`fallback`](api/component.md#fallback) を指定します。React と Solid はサーバーで代替コンテンツを描画します。`fallback: null` を指定するとブラウザーでマウントするまで何も表示しません。
