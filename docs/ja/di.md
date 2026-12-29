# 依存性の注入 {#dependency-injection}

2 つのタブで別のプロジェクトを表示していても、ログインセッションは共有できます。依存性の注入（DI）を使うと、各タブはプロジェクト名とセッションを要求するだけで済みます。**インジェクター** がそれらを探し、**プロバイダー** が返す値や作り方を指定します。

アプリにルートインジェクターを 1 つ、各タブに子インジェクターを 1 つずつ用意します。サーバーではリクエストごとにルートを作ります。この例でタブは自分のインジェクターから `project-a` を、ルートから `Session` を取得します。

```ts
import { createInjector, inject, InjectionToken, Injector } from '@xmob/core';

const Workspace = new InjectionToken<string>('workspace');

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

コンソールに `project-a true` と表示されます。`inject.singleton(Session)` はアプリのルートインジェクターにセッションを登録します。タブを閉じると `model.lifetime.signal` が中断を通知し、セッションは引き続きルートで利用できます。

[コンポーネントのモデル](models.md#choose-a-factory-lifetime)ごとに専用のサービスを用意するには `static providers = [Service]` を宣言します。xmob はフィールドの初期化やコンストラクターの実行前にプロバイダーを登録します。親の登録よりローカルの登録が優先されます。

`static providers` は `createInjector()` と同じ形式の登録を受け取ります。`component()` と `createModel()` の `providers` オプションは静的な登録の後に追加されます。テストで特定のサービスだけを差し替えるのに便利です。

| 登録方法                                                           | 値を作成・解放するのは誰か                                                          |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `Service` または `{ provide: Api, useClass: Service }`             | 登録先のインジェクターが最初の利用時にインスタンスを 1 つ作り、終了時に解放します。 |
| `{ provide: Api, useFactory: () => new Service() }`                | 登録先のインジェクターが同期的に 1 回だけファクトリーを呼び、結果を管理します。     |
| `{ provide: Name, useValue: 'docs' }`                              | 値を渡した側が管理します。                                                          |
| `{ provide: Alias, useExisting: Api }`                             | 2 つのトークンが同じプロバイダーを指し、終了処理は 1 回だけ実行されます。           |
| `new InjectionToken('id', { factory: () => crypto.randomUUID() })` | より近いプロバイダーで上書きしない限り、ルートが既定値を提供します。                |

## 呼び出すたびにモデルを作成する {#owned-models}

今すぐインスタンスを作成するには `inject(Product, { id })` を呼びます。後で作成する場合は `inject.factory(Product)` を保存します。ファクトリーはページのインジェクターを記憶し、`await` の後でも使えます。各商品は専用の購読を持ち、ページのカートを共有します。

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

ページを閉じると xmob がモデル、リクエスト、購読を解放します。先に解放するには `using product = this.createProduct({ id })` を使います。初回の呼び出しでクラスを読み込む方法は[フォームの例](api/inject.md#lazy)を参照してください。

## inject が依存先を探す手順 {#resolve-dependencies}

[ネストした JSX コンポーネント](models.md#inject-a-parent-model)では関数本体で `inject.get(Token)` を呼びます。Vite プラグインにより、最も近いモデルから検索が始まります。取得したオブジェクトをイベントハンドラーや非同期コールバックで使えます。

TypeScript だけで使う場合は、モデルやサービスのフィールド初期化時に `inject` を呼ぶか `scope.run(() => inject.get(Token))` を使います。依存先は `await` の前に取得します。[現在のインジェクター](errors/8.md)を参照できるのは同期呼び出しの間だけです。後から探す場合は `scope` を保持しておき、シグナルを確認してから `scope.get(Token)` を呼びます。

通常は現在のインジェクターから親を順にたどります。`self` は現在のインジェクターだけを調べ、`skipSelf` は親から始めます。`optional: true` を指定すると[プロバイダーがない](errors/11.md)場合に `null` が返ります。[循環依存](errors/10.md)では引き続き例外が発生します。

プロバイダーの追加は最初の検索より前に `scope.provide([...])` で行います。同じトークンでは最後の登録が使われます。一度要求してから差し替えると [xmob 9](errors/9.md) が発生します。親がサービスを作成するときに使えるのは、自身とその祖先の登録だけです。子の登録は見えません。

DI とストアの関数は `@xmob/core` から名前付きでインポートすると、バンドラーが不要なエクスポートを省けます。`@xmob/core/di` でも同じクラス、トークン、現在のインジェクターを利用できます。

### prop を使ってサービスを作る {#register-a-service-from-constructor-inputs}

このパネルには初期 URL 用のクライアントが必要です。コンストラクターでファクトリーを登録してから `inject.get(Client)` を呼びます。パネルがアンマウントされるまで、クライアントは最初の URL を使い続けます。

```ts
import { inject, Injector } from '@xmob/core';

class Client {
  constructor(readonly url: string) {}
}

class Panel {
  readonly client: Client;

  constructor(readonly props: { url: string }) {
    inject
      .get(Injector)
      .provide([{ provide: Client, useFactory: () => new Client(this.props.url) }]);
    this.client = inject.get(Client);
  }
}
```

URL が変わるたびに新しいクライアントが必要なら、[ファクトリーを注入して計算用ゲッターから呼びます](models.md#choose-a-factory-lifetime)。

## destroy の動作 {#release-services}

`destroy()` を呼ぶと `Injector.signal` が中断を通知します。それ以降の検索は [xmob 7](errors/7.md) になります。子インジェクターの終了後、親の終了処理が登録と逆の順に実行されます。途中で例外が出ても残りは実行されます。インジェクターが作成したサービスには `[Symbol.dispose]()` または `ngOnDestroy()` を実装できます。破棄は同期的で、`destroy()` を再度呼んでも安全です。

現在のインジェクターは [`autorun`、`reaction`、`when`](reactions.md) も停止します。それぞれのコールバックでは毎回同期的に `inject.get(token)` を呼べます。インジェクターを選ぶには `injector.run(() => autorun(...))` を使います。`{ manualCleanup: true }` なら停止関数は自分で呼びます。インジェクターより長く購読する場合は、開始時に依存先を取得しておきます。

## テストで時計を差し替える {#override-a-service-in-a-test}

テスト対象のコードは数値を返す関数を使います。その関数に型付きトークン `Clock` を割り当てます。子インジェクターでは固定値を返し、アプリのほかの部分では `Date.now` を使い続けられます。

```ts
import { createInjector, inject, InjectionToken } from '@xmob/core';

const Clock = new InjectionToken<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject.get(Clock)());
console.log(timestamp); // 42
test.destroy();
root.destroy();
```

`new InjectionToken('clock')` を 2 回呼ぶと、名前が同じでも別のキーになります。すべての箇所で同じトークンをインポートするか、独立したバンドル間では[共有トークン](modules.md#independent-bundles)を使います。
