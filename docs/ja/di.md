# 依存性の注入 {#dependency-injection}

**インジェクター**はトークンで依存先を検索します。**プロバイダー**は値またはその作成方法を指定します。子インジェクターは親のプロバイダーを継承し、ローカルで上書きできます。

`component` はモデルのインジェクターを自動で作成し、破棄します。テストなどで依存先の寿命を自分で管理するには [`createInjector`](api/create-injector.md) を使います。

インスタンスの寿命はクラスの登録先で決まります。`tab.destroy()` の後もルートの `Session` インスタンスは利用できます。[SSR](ssr.md#per-request-state) ではリクエストごとにルートを作成します。

```ts
import { createInjector, inject, Injector } from '@xmob/core';

const Workspace = inject.token<string>('workspace');

class Session {
  id = crypto.randomUUID();
}

class Tab {
  workspace = inject.get(Workspace);
  session = inject.singleton(Session);
  lifetime = inject.get(Injector);
}

const root = createInjector();
const tab = root.createChild([Tab, { provide: Workspace, useValue: 'project-a' }]);
const model = tab.get(Tab);

console.log(model.workspace, model.session === root.get(Session));
tab.destroy();
console.log(model.lifetime.signal.aborted);
root.destroy();
```

## サービスの登録先 {#register-providers}

[コンポーネントのモデル](models.md#choose-a-factory-lifetime)ごとに `Service` を作成するには、フィールドの初期化時かコンストラクターで `inject.scoped(Service)` を呼びます。現在のインジェクターにプロバイダーがなければ登録して取得します。子孫のモデルは `inject.get(Service)` で同じインスタンスを共有できます。 子孫コンポーネントのみがサービスを必要とする場合は、`inject.provide(Service, ...args)` で遅延登録します。

スコープを明示的に設定する場合、`component` と `createModel` のオプションに `injector` と `providers` を渡します。`providers` には `createInjector()` と同じ形式で指定でき、モデルの初期化前に登録されます。テストで依存先を差し替えるには [`createModel`](api/create-model.md#parameters) のオプションを使います。

| 登録方法                                                     | 値を作成・解放するのは誰か                                                          |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `Service` または `{ provide: Api, useClass: Service }`       | 登録先のインジェクターが最初の利用時にインスタンスを 1 つ作り、終了時に解放します。 |
| `{ provide: Api, useFactory: () => new Service() }`          | 登録先のインジェクターが同期的に 1 回だけファクトリーを呼び、結果を管理します。     |
| `{ provide: Name, useValue: 'docs' }`                        | 値を渡した側が管理します。                                                          |
| `{ provide: Alias, useExisting: Api }`                       | 2 つのトークンが同じプロバイダーを指し、終了処理は 1 回だけ実行されます。           |
| `inject.token('id', { factory: () => crypto.randomUUID() })` | より近いプロバイダーで上書きしない限り、ルートが既定値を提供します。                |

## 呼び出すたびにモデルを作成する {#owned-models}

`Product` のインスタンスごとに購読は独立しています。`ProductPage` の `Cart` を共有するには、`Product` で `inject.get(Cart)` を使います。`Product` で `inject.scoped(Cart)` を呼ぶとインスタンスごとに専用の `Cart` が作られます。

```ts
import { inject } from '@xmob/core';

class Cart {
  items: number[] = [];
}

class Product {
  cart = inject.get(Cart);
  constructor(readonly props: { id: number }) {}
}

class ProductPage {
  cart = inject.scoped(Cart);
  first = inject(Product, { id: 1 });
  createProduct = inject.factory(Product);

  select(id: number) {
    return this.createProduct({ id });
  }
}
```

ファクトリーは `ProductPage` のインジェクターを保持するので、`await` の後でも使えます。各 `Product` インスタンスには固有の子インジェクターがあります。親を破棄するとモデルとそのリクエストや購読が解放されます。早めに解放するには [`using`](api/inject.md#lazy) を使います。

## inject が依存先を探す手順 {#resolve-dependencies}

[ネストした JSX コンポーネント](models.md#inject-a-parent-model)では関数本体で `inject.get(Token)` を呼びます。Vite プラグインにより、最も近いモデルから検索が始まります。取得したオブジェクトをイベントハンドラーや非同期コールバックで使えます。

TypeScript だけで使う場合は、モデルやサービスのフィールド初期化時に `inject` を呼ぶか `scope.run(() => inject.get(Token))` を使います。依存先は `await` の前に取得します。[現在のインジェクター](errors/8.md)を参照できるのは同期呼び出しの間だけです。後から探す場合は `scope` を保持しておき、シグナルを確認してから `scope.get(Token)` を呼びます。

通常は現在のインジェクターから親を順にたどります。`self` は現在のインジェクターだけを調べ、`skipSelf` は親から始めます。`optional: true` を指定すると[プロバイダーがない](errors/11.md)場合に `null` が返ります。[循環依存](errors/10.md)では引き続き例外が発生します。

プロバイダーの追加は最初の検索より前に `scope.provide([...])` で行います。同じトークンでは最後の登録が使われます。一度要求してから差し替えると [xmob 9](errors/9.md) が発生します。親がサービスを作成するときに使えるのは、自身とその祖先の登録だけです。子の登録は見えません。

DI とストアの関数は `@xmob/core` から名前付きでインポートすると、バンドラーが不要なエクスポートを省けます。`@xmob/core/di` でも同じクラス、トークン、現在のインジェクターを利用できます。

### prop を使ってサービスを作る {#register-a-service-from-constructor-inputs}

コンストラクターの引数を `inject.scoped` に直接渡します。インジェクターは最初の `Client` インスタンスをキャッシュします。`props.url` が変わってもインスタンスは再作成されません。

```ts
import { inject } from '@xmob/core';

class Client {
  constructor(readonly url: string) {}
}

class Panel {
  readonly client: Client;

  constructor(readonly props: { url: string }) {
    this.client = inject.scoped(Client, this.props.url);
  }
}
```

URL が変わるたびに新しいクライアントが必要なら、[ファクトリーを注入して計算用ゲッターから呼びます](models.md#choose-a-factory-lifetime)。

## destroy の動作 {#release-services}

`destroy()` を呼ぶと `Injector.signal` が中断を通知します。それ以降の検索は [xmob 7](errors/7.md) になります。子インジェクターの終了後、親の終了処理が登録と逆の順に実行されます。途中で例外が出ても残りは実行されます。インジェクターが作成したサービスには `[Symbol.dispose]()` または `ngOnDestroy()` を実装できます。破棄は同期的で、`destroy()` を再度呼んでも安全です。

現在のインジェクターは [`autorun`、`reaction`、`when`](reactions.md) も停止します。それぞれのコールバックでは毎回同期的に `inject.get(token)` を呼べます。インジェクターを選ぶには `injector.run(() => autorun(...))` を使います。`{ manualCleanup: true }` なら停止関数は自分で呼びます。インジェクターより長く購読する場合は、開始時に依存先を取得しておきます。

## テストでのプロバイダーの差し替え {#override-a-service-in-a-test}

子インジェクターで `Clock` を上書きすれば、グローバルの `Date.now` を変更せずにテストを分離できます。

```ts
import { createInjector, inject } from '@xmob/core';

const Clock = inject.token<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject.get(Clock)());
console.log(timestamp); // 42
test.destroy();
root.destroy();
```

`inject.token('clock')` を 2 回呼ぶと、名前が同じでも別のキーになります。すべての箇所で同じトークンをインポートするか、独立したバンドル間では[共有トークン](modules.md#independent-bundles)を使います。
