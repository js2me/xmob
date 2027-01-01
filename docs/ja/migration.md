# MobX からの移行 {#migrating-from-mobx}

Vite アプリでは MobX のインポートを残したまま xmob を試せます。まず `compat` で Vite が読み込むモジュールを切り替えます。アプリの動作を確認してから[ソースのインポートを xmob に変更します](#finish-the-migration)。

[移行用のプロンプトをコピーする](#migrate-with-an-ai-agent)

## フレームワーク用アダプターをインストールする {#install-xmob}

フレームワークに合うタブを選び、xmob のパッケージをインストールします。React または Solid のプラグインは Vite の設定に残します。TypeScript が型を検査するため、MobX パッケージも残しておきます。

::: code-group

```sh [Solid]
npm install @xmob/core @xmob/solid
npm install -D @xmob/vite-plugin
```

```sh [React]
npm install @xmob/core @xmob/react
npm install -D @xmob/vite-plugin
```

:::

## Vite でインポート先を切り替える {#mobx-imports}

`vite.config.ts` でフレームワークのプラグインの前に `xmob(...)` を追加します。アプリと依存先で使う MobX パッケージを `compat` に指定します。

::: code-group

```ts [Solid]
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ compat: ['mobx', 'mobx-solid'] }), solid()],
});
```

```ts [React]
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ compat: ['mobx', 'mobx-react-lite'] }), react()],
});
```

:::

Vite は `compat` に指定した名前と完全に一致するインポートだけを切り替えます。パッケージのサブディレクトリからのインポートは変わりません。オプションなしの `xmob()` では元の MobX を読み込みます。

| 現在のインポート  | Vite の読み込み先                         |
| ----------------- | ----------------------------------------- |
| `mobx`            | `@xmob/core/mobx`（旧デコレーターに対応） |
| `mobx-solid`      | `@xmob/solid`                             |
| `mobx-react-lite` | `@xmob/react`                             |

`tsconfig.json` の変更は不要です。TypeScript は引き続きインストール済みの MobX の型宣言を使います。インポートを変更した時点で xmob の型で検査されます。

## ソースを変更する前にアプリをテストする {#run-your-existing-application}

xmob は `observe` をエクスポートしないため、MobX の `observe` を使っている場合は初回起動前に置き換えます。たとえば `store.id` が変わったときにデータを読み込むには [`reaction`](api/reaction.md) を使います。

```diff
- import { observe } from 'mobx';
+ import { reaction } from 'mobx';

- const stop = observe(store, 'id', change => load(change.newValue));
+ const stop = reaction(() => store.id, id => load(id));
```

この段階では `compat` が `mobx` からのインポートを処理します。`observe` の購読を解除していた場所で `stop()` を呼びます。購読直後にもハンドラーを実行するには、`reaction` の第 3 引数に `{ fireImmediately: true }` を渡します。

途中の値も必要かどうか確認します。1 つのアクションで `store.id` が `1` から `2`、さらに `3` に変わると、`observe` は `load(2)` と `load(3)` を呼びます。リアクションはアクションの終了後に `load(3)` だけを呼びます。

続いてアプリの主な操作を確認します。

1. 開発サーバーを再起動します。ストアを読むページを開き、値を変えて画面に反映されるか確認します。
2. 通常のテストと本番ビルドを実行します。
3. サーバーでレンダリングするアプリなら、URL を直接開いてブラウザーでハイドレーションが完了し、クリックに反応するか確認します。

[Vite プラグイン](vite.md#mobx-compatibility)はワーカーや依存先の内部でもインポート先を切り替えます。テストやサーバーとブラウザーの動作が違う場合、Vitest や SSR が別の設定を使っていないか確認します。どの環境でも同じ Vite 設定を使います。

## 変更が必要になり得る箇所 {#compatibility-boundary}

xmob は [MobX API の一部](api.md)を実装しています。まず MobX の非公開関数を呼ぶパッケージや、`instanceof` で特定のクラスを判定するパッケージを確認してください。

- **診断**　開発時は [`configure`](api/configure.md) でアクション外の書き込みに警告を出せます。`enforceActions` は `'never'`（既定）、`'observed'`、`'always'` から選べます。実行中のアプリは [Chrome 用 xmob DevTools](devtools.md)、本番のエラーは[エラーコード](errors/index.md)で調べます。
- **API の制約**　MobX DevTools プロトコル、`spy`、`intercept`、`observe`、グローバルなリアクションスケジューラーの設定には対応していません。
- **デコレーター**　`compat` に `'mobx'` がある間は `makeObservable(this)` を使う旧構文に対応します。無効化する前に `@observable accessor` などの[標準デコレーター](stores.md#standard-decorators)か明示的なアノテーションに置き換えます。
- **データ**　オブジェクトやコレクションの再帰的な変換には循環のないデータが必要です。循環参照や非公開の内部状態を持つ外部オブジェクトには `observable.ref` を使います。変換後に追加した逆参照は `toJS` で保持されます。
- **リアクション**　既定では同期的に実行され、最初の `await` までの読み取りを追跡します。それ以降の更新には [`runInAction`](api/run-in-action.md) を使います。コレクションの反復処理で全体を購読する場合があります。
- **更新順序**　独立したリアクションの実行順は変わることがあります。別のリアクションのために値を計算する場合は[ゲッター](computed.md)に移します。
- **エラー処理**　[`autorun` はコールバックのエラーをログに記録](errors/12.md)し、購読を継続します。本番で元のエラーを受け取るには `onError` を渡します。`reaction` で未処理のエラーが発生すると、その購読は停止します。
- **コンポーネント**　[Vite 用 xmob プラグイン](vite.md)は JSX と TSX ファイル内の同期関数コンポーネントを認識します。React のクラスコンポーネントと独自のコンポーネントファクトリーは個別に確認します。Solid では[リアクティブな式の中でフィールドを読み取ります](solid.md#keep-reads-inside-reactive-expressions)。
- **依存パッケージ**　本番バンドルにランタイムが 2 つ入っていないか確認します。MobX と xmob は独立に変更を追跡します。ライブラリが MobX を内包していたり、サブパスのインポートでエイリアスを経由しなかったりする場合があります。`mobx-view-model` などのパッケージは自身のエントリーポイントを使い続けます。

### アプリとモジュールを別々に配布する場合 {#upgrading-independent-bundles}

現在の `@xmob/core` は依存グラフのプロトコル第 5 版を使います。アプリと[別々にビルドしたモジュール](modules.md#independent-bundles)で状態やサービスを共有する場合は、各ビルドのコアを更新し、一緒にデプロイします。第 5 版のリアクションキューと注入コンテキストは、第 4 版以前のものから独立しています。コアが 1 コピーだけなら今の構成を維持できます。

段階的な更新中は、どちらもプロトコル第 5 版を使っていても、コアのバージョンが異なると購読者の呼び出し順が変わることがあります。単独の書き込みで共有の `computed` を再計算し、監視開始時のフックが古いビルドでデータを変更したりリアクションを開始したりする場合です。両方のバージョンが揃うまでは、最初の書き込みを `transaction(() => source.set(value))` で囲んで再計算を遅らせてください。

インスタンスを seal または freeze する前に `makeObservable` か `makeAutoObservable` を呼びます。xmob はメタデータ用に列挙されないシンボルプロパティを追加します。これは `Reflect.ownKeys` と `Object.getOwnPropertySymbols` で確認できます。列挙可能な文字列キーには `Object.keys`、監視対象の確認には[判定関数](api/is-observable.md)を使います。

### refBox と旧 Signals API を置き換える {#migrating-from-signals}

`refBox(value)` を `observable.box(value, { deep: false })` に置き換え、`@xmob/core` から `observable` をインポートします。既存の `.get()` と `.set(next)` の呼び出しは変更不要です。`@xmob/queries`、`@xmob/queries-api`、`@xmob/routing` も使っている場合はコアと一緒に更新してください。

::: details @xmob/core/signals をインポートしている場合

`@xmob/core/signals` は 1.0 より前に削除されました。`count()` などの呼び出しは下の表に従って置き換えます。共有グラフと注入コンテキストも変更されたので、ホストアプリとマイクロフロントエンドを一緒にビルドし直します。

非公開フック `$mobx`、`_getGlobalState`、`_isComputingDerivation` は `mobx` エイリアスでのみ使えます。自分のコードには[公開の判定関数](api/is-observable.md)を使ってください。

| 以前のコード                              | コアでの書き方                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| `@xmob/core/signals` の `signal(value)`   | `observable.box(value, { deep: false })`                                     |
| `count()`, `count.set(n)`                 | `count.get()`, `count.set(n)`                                                |
| `count.update(n => n + 1)`                | `runInAction(() => count.set(count.get() + 1))`                              |
| `count.asReadonly()`                      | `count.get` を読み取り専用のコールバックとして渡す                           |
| `computed(read, { equal })`               | `computed(read, { equals: equal })` を作り `.get()` で読む                   |
| `effect(cleanup => ...)`, `ref.destroy()` | `const stop = autorun(({ onCleanup }) => ...)` で開始し、`stop()` で解除する |
| `batch(fn)`                               | `transaction(fn)`                                                            |

[計算値](computed.md)は購読者がいる間と、アクションやトランザクションの実行中に結果をキャッシュします。ボックスに独自の比較関数を指定するには `observable.box(value, { deep: false, equals })` を使います。標準の `AbortSignal` を受け取るオプションや Solid 独自のプリミティブは従来どおり使えます。

:::

## mobx-view-model からコンポーネントを移行する {#replacing-a-view-model}

`mobx-view-model` を xmob のコンポーネントモデルに置き換えるなら、まず 1 つだけ移行します。それ以外の場合は[インポートの変更](#finish-the-migration)に進めます。

React と Solid はどちらも `@xmob/core` の `component(Model, view)` を使います。コンポーネントはレンダー関数の外で定義します。モデルのコンストラクターは props を受け取ります。`inject.get` はフィールドの初期化時やコンストラクターで呼べます。

普通のモデルクラス内で `inject.scoped(Service, ...args)` を使ってローカルの共有サービスを登録します。スコープを明示的に設定する場合は [`component`](api/component.md#parameters-and-result) に `{ injector: root, providers: [Images] }` を渡します。第 3 引数には [`fallback`](api/component.md#fallback) も指定できます。

`@inject.model` が残っている場合はデコレーターを削除し、`injector` と `providers` を `component` または `createModel` のオプションに移します。子孫だけが使うサービスには `inject.provide(Service, ...args)` を使います。`inject`、`inject.factory`、`inject.lazy` で作成するモデルでは追加のトークンを最初の参照前にモデルのインジェクターに登録します。

xmob を更新する際は、既存の検索用の `inject(Token)` を `inject.get(Token)` または `inject.optional(Token)` に変更します。`inject(DestroyRef)` は `inject.get(Injector)` に変更します。コア、アダプター、Vite プラグインを一緒に更新してください。

```tsx
import { component, inject } from '@xmob/core';

class Images {
  avatar(id: string) {
    return '/api/avatar/' + encodeURIComponent(id);
  }
}

class Avatar {
  private images = inject.scoped(Images);

  constructor(readonly props: { id: string }) {}

  get url() {
    return this.images.avatar(this.props.id);
  }
}

export const Photo = component(Avatar, (avatar) => <img alt="Account" src={avatar.url} />);
```

`props.id` を変更しても `Avatar` のインスタンスは維持されます。`inject.scoped(Service, props.id)` はコンストラクターに初期値を渡し、以降の呼び出しでは同じサービスを再利用します。最新値が必要なら、更新される props オブジェクトまたはゲッター関数を渡します。ID の変更時にモデル全体を作り直すには React の `key` や Solid の keyed boundary を使います。クリーンアップが必要な処理を再実行するには [クリーンアップ付きの `autorun`](reactions.md#restart-work-when-inputs-change) を使います。[`autorun` のテスト](../tests/solid-di.test.ts) ではリクエストのキャンセルと遅れて届く応答の処理を確認できます。

| これまでの処理                                 | xmob での書き方                                                                               |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `withPropsViewModel` とペイロード              | `component(Model, view)` と `constructor(readonly props: Props)`                              |
| 子から読めるモデルを各コンポーネントに持たせる | マウントごとにモデルが作られ、子は `inject.get(ParentModel)` で取得します。                   |
| サブツリーでサービスを共有する                 | 最も近い共通の親モデルで `inject.scoped(Images)` を呼び出します。                             |
| モジュールのインジェクターを使う               | モジュールのルート `component` に `{ injector: connection.injector }` を渡します。            |
| ブラウザーで一度だけ実行する                   | モデルに [`onMount(signal: AbortSignal)`](api/component.md#lifetime) を定義します。           |
| `unmountSignal`                                | `inject.get(Injector).signal`                                                                 |
| 処理を取り消す、または購読を解除する           | `autorun(({ onCleanup }) => ...)`、`Injector.onDestroy`、`ngOnDestroy` のいずれかを使います。 |
| ID で子を探してメソッドを呼ぶ                  | 最も近い共通の親にサービスを登録し、共有するアクションをそこに置きます。                      |

xmob は同じ props オブジェクトを直接更新します。最新の ID はゲッター、`autorun` のコールバック、JSX の中で `this.props.id` を読み取ってください。コンストラクターでフィールドにコピーすると初期値のままになります。props は浅く追跡され、オブジェクトと関数の参照は維持されます。編集中の値は別の監視可能なフィールドに保存します。

- **React と Solid**　`fallback` を省略すると、サーバーでコンポーネント全体の HTML を描画します。`fallback: null` を指定すると、ブラウザーでのみモデルを作成します。React は描画前に props の変更を反映します。
- **ブラウザー API**　`xmob()` を使うと両フレームワークでモデルのコンストラクターに単独で書いた `fetch`、`setTimeout`、`setInterval` はマウントまで待ちます。独自のクライアント、戻り値を保存する呼び出し、フィールドの初期化時に始めていた処理には [`onMount(signal)`](api/component.md#lifetime) を使います。prop 変更時にやり直すには [`onCleanup` 付きの `autorun`](reactions.md#restart-work-when-inputs-change) を使います。
- **Solid**　現在の Solid の所有者がモデルのインジェクターも所有します。JSX の子要素は遅延評価されるので、親モデルを取得できます。ID の変更時にモデルを作り直すには Solid の `<Show keyed>`、React では `key` を使います。
- **共有サービス**　`component` または `createModel` に渡すインジェクターは作成元が管理します。アプリやリクエストの終了時に `destroy()` を呼んでください。

[`FileList`](../examples/file-list.tsx) と[そのモデル](../examples/review.ts)は[子孫とサービスを共有する](scopes.md)例です。

## xmob から直接インポートする {#finish-the-migration}

Solid では `obs` は非推奨です。`xmob()` を有効にしたらラッパーを外し、[JSX 内でフィールドを直接読み取ります](solid.md#keep-reads-inside-reactive-expressions)。

```diff
- import { obs } from 'mobx-solid';

  function Counter() {
-   const count = obs(() => store.count);
-   return <span>{count()}</span>;
+   return <span>{store.count}</span>;
  }
```

残りの MobX のインポートを、型のインポートや再エクスポートも含めて xmob に切り替えます。ストアは公開エントリーポイント `@xmob/core` からインポートします。

```diff
- import { makeAutoObservable, reaction } from 'mobx';
+ import { makeAutoObservable, reaction } from '@xmob/core';

- import { observer } from 'mobx-react-lite';
+ import { observer } from '@xmob/react';
```

型チェック、テスト、本番ビルドを再実行します。古いパッケージを削除する前に、ほかの依存パッケージがまだインポートしていないか、`peerDependencies` に指定していないか確認します。

ライブラリがまだ `mobx` をインポートしている場合は `xmob({ compat: ['mobx'] })` を残します。最後のライブラリも移行できたら `compat` を外し、[フレームワークのプラグインと一緒に `xmob()` を残します](getting-started.md#add-xmob-to-an-existing-app)。

## AI エージェントを使って移行する {#migrate-with-an-ai-agent}

コーディングエージェントを使う場合は、プロジェクトへのアクセスを許可し、次のプロンプトを貼り付けてください。

::: code-group

```text [Migrate]
Migrate this project from MobX to xmob.

Read the official documentation first.

https://js2me.github.io/xmob/migration.html
https://js2me.github.io/xmob/api.html
https://js2me.github.io/xmob/vite.html

Analyze the project's dependencies, source code, framework,
Vite configuration and test setup before making changes.

1. Identify every MobX dependency, import, re-export,
   decorator and third-party integration.

2. Install @xmob/core, @xmob/vite-plugin and the appropriate
   framework adapter using the existing package manager.

3. Enable compatibility in the existing Vite configuration.
   For Solid use xmob({ compat: ['mobx', 'mobx-solid'] }).
   For React use xmob({ compat: ['mobx', 'mobx-react-lite'] }).

4. Replace MobX observe calls with reaction before testing compat.
   For example, change
   observe(store, 'id', change => load(change.newValue))
   to reaction(() => store.id, id => load(id)).
   Dispose of the reaction at the same point. Use
   { fireImmediately: true } only if the original listener ran
   on subscription. Adapt and test handlers that rely on every
   mutation, since reaction sees only the final value after an action.
   Keep the other imports and MobX packages in place for now.
   Run the existing tests and verify application behavior.

5. In Solid with xmob() tracking enabled, replace deprecated
   obs wrappers with direct JSX reads or Solid's createMemo.
   Replace remaining application imports from mobx with @xmob/core,
   mobx-solid with @xmob/solid and mobx-react-lite with
   @xmob/react. Include type imports and re-exports.

6. Identify unsupported APIs and migrate them using documented
   xmob equivalents. Preserve application behavior, reactivity,
   component lifecycles and cleanup semantics.

7. Remove unnecessary MobX dependencies. Keep compat enabled
   only for third-party dependencies that still require it.

8. Run type checking, tests and production builds. Verify SSR,
   hydration and workers where applicable. Check that the
   application does not bundle multiple reactive runtimes.

Preserve existing business logic, architecture and unrelated
user changes. Do not introduce unnecessary abstractions,
TypeScript path aliases, mocks or weakened tests.

Complete the migration and fix any regressions you introduce.

Report the changes, verification results, remaining MobX
dependencies and any unresolved compatibility issues.
```

:::
