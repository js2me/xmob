# サーバーサイドレンダリングとハイドレーション {#server-rendering-and-hydration}

ステータスバッジの `Ready · 0s` は、サーバーが送る HTML に最初から含められます。ブラウザーでは React や Solid がそのテキストから始め、既存の HTML にコンポーネントを結び付け、タイマーを動かします。この手順をハイドレーションと呼びます。サーバーは実際の接続を開く前にバッジを描画できます。

## サーバーで実行できる処理 {#choose-when-code-runs}

| 処理                                                           | 記述する場所                                                                                    |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 初期状態の設定やラベルの計算                                   | サーバーでも使えるフィールド、コンストラクター、ゲッター                                        |
| マウント時にリクエストやタイマーを 1 回開始                    | `xmob()` を使い、コンストラクターに `fetch`、`setTimeout`、`setInterval` を独立した文として書く |
| 独自クライアントの起動、DOM イベントの監視、タイマー ID の保持 | モデルの `onMount(signal)` メソッド                                                             |
| prop の変更時にリクエストをやり直す                            | [終了処理付きの `autorun`](reactions.md#restart-work-when-inputs-change)                        |

## バッジのタイマーとリクエストが始まるタイミング {#automatic-requests-and-timers}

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

コンストラクターはサーバーでも実行されますが、[Vite プラグイン](vite.md#constructor-calls)が `fetch` のチェーン全体と `setInterval` の呼び出しをブラウザーでのマウントまで延期します。バッジを取り除くと、xmob はタイマーを止め、リクエストが進行中なら中断します。

`fetch` に独自のシグナルを渡すと、xmob は `AbortSignal.any` でインジェクターのシグナルとまとめます。どちらでもリクエストを取り消せます。`.catch()` と `.finally()` は実行されるので、さらに非同期処理が続く場合は、状態を更新する前にキャンセルされていないか確認してください。

## onMount で接続を開く {#custom-startup-with-onmount}

`EventSource` などのブラウザー API には、モデルに `onMount()` または `onMount(signal: AbortSignal)` を定義します。通常のメソッドで十分です。必要なら `OnMount` インターフェースで TypeScript にシグネチャを検査させられます。サービスを使う場合は最初の `await` より前に `inject.get(token)` を呼びます。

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

アンマウント時はクリーンアップの前にシグナルが中断されます。`addEventListener` に渡しておくと、接続を閉じる間にリスナーがイベントを受け取るのを防げます。

非同期の `onMount` も終了処理を返せます。待機中にアンマウントされた場合、xmob は返された関数をすぐに実行します。遅れて届いた結果を使う前に `signal.aborted` を確認してください。

`onMount` はコンポーネントのモデル自体に定義します。中ではプロバイダーのサービスを利用できます。prop が変わってもモデルは同じで、`onMount` は再実行されません。URL の変更時に再接続するなら `autorun` の中で URL を読み取ります。

## リクエストごとに状態を分ける {#per-request-state}

2 人が同時に別のプロジェクトを開くことがあります。別のユーザーのプロジェクト名がヘッダーに出ないように、リクエストごとにルートインジェクターを用意します。サーバーでもブラウザーでもルートローダーからプロジェクト名を受け取り、`createPage` を呼べます。

```tsx
// page.tsx
import { InjectionToken, component, createInjector, inject } from '@xmob/core';

const Project = new InjectionToken<string>('project');

class Header {
  project = inject.get(Project);
}

export function createPage(project: string) {
  const injector = createInjector([{ provide: Project, useValue: project }]);
  const Page = component(Header, (model) => <h1>{model.project}</h1>, { injector });
  return { Page, destroy: () => injector.destroy() };
}
```

### React のサーバー側 {#react-server}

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

フレームワークの通常のデータ転送方法で `renderPage` と `attachPage` に同じプロジェクト名を渡します。ストリーミングでは `renderToString` の例の `finally` で破棄すると早すぎます。Suspense の最後の再試行までインジェクターを保持し、レスポンスの完了時または中断時に破棄します。Solid での初期化は [Solid のハイドレーションの例](solid.md#hydrate-server-html)を参照してください。

## レンダリングが 2 回行われる場合 {#render-retries}

`component()` の同期レンダリング中に同じ[計算用ゲッター](computed.md#when-the-cache-is-shared)を 2 回読むと結果を共有できます。サーバーでの再レンダリングやハイドレーション時には新しいオブジェクトになることがあります。参照の違いがマークアップに影響しないように、オブジェクトの中身から HTML を組み立ててください。`keepAlive` を有効にしても、サーバーでのレンダリングやモデルの準備の後に購読は残りません。

コンストラクター、ゲッター、プロバイダーのファクトリーは試行ごとに実行されることがあります。両アダプターとも、モデルやサービスの準備中に作った `autorun`、`reaction`、`when` の開始を待ちます。レンダリング結果が破棄された場合は開始しません。共有サービスを使うコンポーネントがマウントされると、サービスは登録先のインジェクターで一度だけ有効になります。

既存の React モデルがコンストラクターで DOM を使うなら、`fallback` を指定してブラウザーでだけモデルを作れます。`fallback: null` でも同じ動作です。サーバーからコンポーネント全体の HTML を取得する場合はこのオプションを省略します。
