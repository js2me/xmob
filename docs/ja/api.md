---
title: API
description: パッケージごとに xmob の関数を探し、引数と戻り値の型を確認して、TypeScript の例を試せます。
---

# API {#api-by-package}

## @xmob/core

| 関数                                  | 使いどころ                                                         |
| ------------------------------------- | ------------------------------------------------------------------ |
| [`observable`](api/observable.md)     | オブジェクト、コレクション、単一の値の変更を追跡します。           |
| [`computed`](api/computed.md)         | 必要なときに計算し、結果が変わった場合だけ読み取り側に通知します。 |
| [`action`](api/action.md)             | 関数をラップし、すべての変更をリアクションにまとめて反映します。   |
| [`runInAction`](api/run-in-action.md) | `await` の後などに、複数の変更をその場でまとめて行います。         |
| [`autorun`](api/autorun.md)           | 関数をすぐに実行し、読み取った監視対象が変わるたびに再実行します。 |
| [`reaction`](api/reaction.md)         | 式を 1 つ監視し、結果が変わったらエフェクトを実行します。          |
| [`when`](api/when.md)                 | コールバックか Promise で条件が成立するのを一度だけ待ちます。      |

### ストアの設定 {#stores-and-annotations}

- コンストラクターで [`makeAutoObservable`](api/make-auto-observable.md) を呼ぶと、監視対象のフィールド、計算用ゲッター、アクション、flow が自動で決まります。
- メンバーごとに指定するには [`makeObservable`](api/make-observable.md) に列挙します。後でフィールドを追加するには [`extendObservable`](api/extend-observable.md) を使います。
- キーを追加、削除するオブジェクトには [`observable.object`](api/observable.md#observable-object) を使います。値を 1 つ保存するには [`observable.box`](api/observable-box.md) を作成し、`get()` で現在の値を読み、`set(value)` で新しい値を設定します。
- フィールドの追跡方法は [`observable.deep`](api/observable.md#observable-deep)、[`observable.ref`](api/observable.md#observable-ref)、[`observable.shallow`](api/observable.md#observable-shallow)、[`observable.struct`](api/observable.md#observable-struct) から選べます。対応する[デコレーター名](api/observable.md#excluded-fields-and-decorators)は `observableDeep`、`observableRef`、`observableShallow`、`observableStruct` です。
- [`comparer`](api/comparer.md) から比較方法を選ぶか、[`compareDefault`、`compareIdentity`、`compareShallow`、`compareStructural`](api/comparer.md#functions) を直接インポートします。ゲッターの結果を構造で比較するには [`computed.struct` または `computedStruct`](api/computed.md#computed-struct) を使います。

### コレクションとスナップショット {#collections-and-snapshots}

- 順序を持つ項目は [`observable.array`](api/observable-array.md) に保存します。標準の配列メソッドに加えて `remove`、`replace`、`clear` が使えます。
- `ObservableMap` のキーを個別に追跡するには [`observable.map`](api/observable-map.md)、`ObservableSet` に値が含まれるか追跡するには [`observable.set`](api/observable-set.md) を使います。
- [`keys`、`values`、`entries`](api/collection-helpers.md#keys-values-and-entries) は配列を返します。要素の取得や存在確認には [`get` と `has`](api/collection-helpers.md#get-and-has)、変更には [`set`](api/collection-helpers.md#set)、削除には [`remove`](api/collection-helpers.md#remove) を使います。
- [`toJS`](api/to-js.md) で監視対象のデータから通常のオブジェクトやコレクションのスナップショットを作ります。

### 非同期アクションと一括更新 {#async-work-and-batching}

- [`flow`](api/flow.md) はジェネレーターの各ステップをアクションとして実行し、途中でキャンセルできます。[`flowResult`](api/flow.md#flowresult) は Promise の型を TypeScript に伝えます。[`isFlowCancellationError`](api/flow.md#cancellation) は `FlowCancellationError` かどうかを判定します。
- メソッドをコールバックに渡すときに `this` を保持するには [`action.bound` または `actionBound`](api/action.md#action-bound)、[`flow.bound` または `flowBound`](api/flow.md#flow-bound) を使います。
- 読み取りを追跡したまま書き込みをまとめるには [`transaction`](api/transaction.md) を使います。購読から外す読み取りは [`untracked`](api/untracked.md) で囲みます。
- [`configure`](api/configure.md) で開発時にアクション外の変更を検出できます。購読者のいるフィールドを検査するには `enforceActions: 'observed'`、すべての監視対象を検査するには `'always'` を指定します。

### xmob の追跡対象を確認する {#inspect-a-value}

[`isObservable(value)`](api/is-observable.md) は値そのものを調べます。たとえば `store.count` が数値なら `isObservable(store.count)` は `false` を返します。`count` が監視対象かどうかを調べるには [`isObservableProp(store, 'count')`](api/is-observable.md#properties) を使います。

| 検査対象                     | 関数                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| オブジェクト、配列、Map、Set | [`isObservableObject`、`isObservableArray`、`isObservableMap`、`isObservableSet`](api/is-observable.md#containers) |
| `box`または計算値            | [`isBoxedObservable`、`isComputed`](api/is-observable.md#containers)                                               |
| 計算用ゲッター               | [`isComputedProp`](api/is-observable.md#properties)                                                                |
| ラップした関数               | [`isAction`、`isFlow`](api/is-observable.md#functions)                                                             |

### 外部データの追跡 {#custom-tracking}

- [`createAtom` と `Atom`](api/create-atom.md) で外部データの変更を xmob に知らせます。すでに追跡中の値には [`getAtom`](api/create-atom.md#getatom) を使います。
- [`onBecomeObserved` と `onBecomeUnobserved`](api/create-atom.md#onbecomeobserved-and-onbecomeunobserved) を使うと、最初の購読者が現れたときに監視を開始し、最後の購読者が離れたときに停止できます。
- 独自レンダラーでは [`Reaction`](api/reaction-class.md) で読み取りを追跡するタイミングと、次の描画をどう予約するかを決めます。

### コンポーネント {#views}

[`component`](api/component.md) はマウントごとにモデルを作ります。[`observer`](api/observer.md) は React では読み取りを追跡し、Solid では元の関数を返します。どちらも `@xmob/core` からインポートする場合は [Vite に `xmob()` を追加します](vite.md)。

モデルの [`onMount(signal)`](api/component.md#lifetime) はブラウザーでのマウント時に実行されます。アンマウント時にタイマーを止めたり、接続を閉じたりするには、このメソッドから後処理の関数を返します。

### 依存性の注入 {#dependency-injection}

- [`inject(Class, ...args)`](api/inject.md#models) は呼び出すたびにインスタンスを作成します。現在のインジェクターで共有するには `inject.scoped(Class)`、ルートごとに共有するには `inject.singleton(Class)` を使います。
- `inject.factory` は後で呼び出すために現在のインジェクターを保持します。[`inject.lazy`](api/inject.md#lazy) はさらに、最初の呼び出しまでクラスの読み込みを延期します。
- [`createInjector`](api/create-injector.md) にプロバイダーの一覧を渡します。サービス内で [`inject.get(Injector)`](api/create-injector.md#lifetime) を呼ぶと、キャンセルシグナル `signal` を取得したり、`onDestroy` で後処理を登録したりできます。
- [`inject.get`](api/inject.md) は最も近いプロバイダーの値を返します。プロバイダーが見つからないときは `inject.optional` が `null` を返します。トークンの定義やクラスの登録には [`inject.token` と `Injectable`](api/inject.md#injectiontoken-and-injectable) を使います。
- [`getCurrentInjector` と `runInInjectionContext`](api/inject.md#injection-context) で現在のインジェクターを取得したり、別のインジェクターで関数を実行したりできます。`@xmob/core/di` からも同じ関数をインポートできます。

### TypeScript の型 {#typescript-types}

次の型は `@xmob/core` から `import type` でインポートします。各リンク先で関数がその型をどう使うか確認できます。

- **フィールド** · [`CreateObservableOptions`](api/observable.md#options) · [`AnnotationsMap`、`AnnotationMapEntry`](api/make-observable.md#annotations)
- **コンテナー** · [`IObservableValue`](api/observable-box.md) · [`IObservableArray`](api/observable-array.md) · [`IObservableMapInitialValues`](api/observable-map.md) · [`IObservableSetInitialValues`](api/observable-set.md)
- **計算値** · [`IComputedValue`、`IWritableComputedValue`](api/computed.md#signatures-and-return-values) · [`IComputedValueOptions`](api/computed.md#options) · [`IEqualsComparer`](api/comparer.md#functions)
- **エフェクト** · [`IAutorunOptions`](api/autorun.md#options) · [`IReactionOptions`](api/reaction.md#options) · [`IWhenOptions`](api/when.md#options-and-cancellation) · [`CancellablePromise`](api/flow.md)
- **追跡** · [`IReactionDisposer`、`IReactionContext`](api/autorun.md#callback-and-return-value) · [`IReactionPublic`](api/reaction.md#parameters-and-return-value) · [`IAtom`、`Lambda`](api/create-atom.md#iatom)
- **ビュー** · [`ComponentOptions`、`ModelType`](api/component.md#parameters-and-result) · [`OnMount`](api/component.md#lifetime)
- **依存性の注入** · [`Type`、`Provider`](api/create-injector.md#providers) · [`Token`、`InjectOptions`](api/inject.md#parameters-and-return-value)

## @xmob/core/model

テストや独自レンダラーで JSX なしでモデルを検証するには [`createModel`](api/create-model.md) を使います。戻り値の `ModelScope` から `model` と `injector` を取得できます。`update(props)` で props を更新し、テストでは `destroy()` でアンマウントを再現します。

## @xmob/core/modules

[`createModule`](api/create-module.md) で必要なときにモジュールを読み込めます。`connect` にモジュールの ID と読み込み関数 `ModuleLoader` を渡します。読み込み後、xmob は取得した `Module` の `mount` に `ModuleContext` を渡します。`connect` が返す `ModuleConnection` を保存しておき、切断するときに `disconnect()` を呼びます。

## @xmob/queries

- [`query`](api/query.md) でキャッシュを読み、[`infiniteQuery`](api/infinite-query.md) で 1 ページずつ取得し、[`mutation`](api/mutation.md) で書き込みの進行状況を追跡します。
- [`createQueryClient`](api/create-query-client.md) で共有キャッシュを作り、クライアントを `QUERY_CLIENT` に登録します。カスタマイズするには `BaseQueryClient` を継承します。[`hashQueryKey`](api/create-query-client.md#hashquerykey) はクエリキーをキャッシュ識別子に変換します。

## @xmob/queries-api

- [`Endpoint` と `HttpClient`](queries-api.md#use-the-generated-endpoints) で HTTP リクエストを送ります。独自の通信処理は `HTTP_CLIENT` に登録します。
- 生成したエンドポイントの `request` を直接呼ぶか、[`toQuery`、`toMutation`](queries-api.md#reactive-reads-and-writes)、[`toInfiniteQuery`](queries-api.md#load-more-pages) で変換します。関連データは `invalidateEndpoints` で更新します。
- `@xmob/queries-api/cli` の [`defineConfig` と `generateApi`](queries-api.md#generator-options) でジェネレーターを設定して実行します。テスト用の [Vitest モック、リクエスト記録ツール、MSW ハンドラー](queries-api.md#test-endpoints)は `@xmob/queries-api/testing` からインポートします。

## @xmob/routing

- [`createRouter`](api/create-router.md) でルーターを作成するか、モデルで `inject.get(ROUTER)` を呼んで取得します。次に型付きパス、仮想ルート、グループを定義します。
- 履歴の種類の選択や移動のブロックには [`createBrowserHistory`、`createHashHistory`、`createMemoryHistory`、`blockHistoryWhile`](routing.md#choose-and-block-a-history) を使います。
- [`createQueryParams`](routing.md#work-with-query-parameters) でクエリパラメーターを読み取ります。検証が必要なら [Zod スキーマ](routing.md#validate-query-parameters-with-zod)を追加します。

## @xmob/vite-plugin

Vite のプラグインに [`xmob(options?)`](vite.md#options) を追加します。名前付きとデフォルトの両方でエクスポートされています。`XmobOptions` でフレームワークや互換エイリアスを指定します。

## React と Solid のアダプター {#react-and-solid-adapters}

- [`@xmob/react`](react.md#explicit-tracking) は `observer`、`Observer`、`useObserver`、`useLocalObservable`、`enableStaticRendering`、`isUsingStaticRendering` をエクスポートします。
- [`@xmob/solid`](solid.md#keep-reads-inside-reactive-expressions) は `enableObservableTracking` と `disableObservableTracking` をエクスポートします。`obs` は非推奨です。

## @xmob/core/mobx

[MobX 互換エイリアス](migration.md#mobx-imports)はストアの名前空間と連携用フックにこのエントリーポイントを使います。新しいコードでは `@xmob/core` からインポートします。

## @xmob/core/cli

`@xmob/core` をインストールすると `xmob` コマンドが使えます。ファイルを作成するディレクトリで実行してください。

```sh
pnpm exec xmob generate component UserCard
pnpm exec xmob generate model Session
pnpm exec xmob generate --help
```

- `component UserCard` は `user-card/index.tsx` に [React または Solid のコンポーネント](models.md)を、`user-card/model/vm.ts` に `UserCardVM` クラスを作成します。props は `vm.ts` の `UserCardProps` 型に追加します。
- `model Session` は `session/model.ts` に単独で使える `Session` クラスを作成します。必要に応じて [`inject.scoped` や `inject.get`](api/inject.md#models) で依存関係を追加します。

どちらのコマンドも PascalCase と kebab-case の名前に対応し、既存のファイルを保持します。OpenAPI からクライアントを生成するには [`xmob generate api`](queries-api.md#install-and-generate) を使います。

ジェネレーターを追加するには説明とモジュールのパスを `commands.generate` に登録し、そのモジュールから非同期ハンドラー `run({ cwd, args })` をエクスポートします。

Node 用のエントリーポイントは `runCli`、`commands`、`CommandRegistry`、`CommandHandler`、`CommandContext` をエクスポートします。
