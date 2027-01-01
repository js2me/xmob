# 依存性の注入 {#dependency-injection}

「カートに追加」ボタンから、props を介さずに商品カタログのカートを使うにはどうすればよいでしょうか。カタログのモデルで [`inject.scoped(Cart)`](api/inject.md#model) を呼んでカートを作成します。子コンポーネント `AddToCart` は [`inject.get(Cart)`](models.md#inject-a-parent-model) で同じインスタンスを取得できます。

```tsx
import { component, inject, observable } from '@xmob/core';

class Cart {
  count = observable.box(0);
}

class CatalogModel {
  cart = inject.scoped(Cart);
}

function AddToCart() {
  const cart = inject.get(Cart);
  return <button onClick={() => cart.count.set(cart.count.get() + 1)}>カートに追加</button>;
}

export const Catalog = component(CatalogModel, (model) => (
  <section>
    <AddToCart />
    <output>カート内の商品数: {model.cart.count.get()}</output>
  </section>
));
```

ページに `<Catalog />` を 2 つ配置し、最初のカタログのボタンを 2 回押します。最初のカタログには **カート内の商品数: 2** と表示され、もう一方は **カート内の商品数: 0** のままです。カタログごとに別のカートがあるためです。

## サービスの有効期間 {#release-services}

カートはカタログが存在する間だけ有効です。[`component`](api/component.md) を使うと、xmob はマウント時にモデルのインジェクターを作成し、アンマウント時に破棄します。自分で `destroy()` を呼ぶ必要はありません。

- `AddToCart` ボタンだけを取り除くと、商品数は 2 のままです。
- `Catalog` 全体をアンマウントすると、xmob はモデルとカートを解放します。次にマウントしたときの商品数は 0 です。
- ページを移動してもカートを保持するには、画面に残る[共通の親にカートを登録します](scopes.md#project-state)。

既定では、モデル内で作成した [`autorun`、`reaction`、`when`](reactions.md) は xmob が自動で停止します。[`onMount`](api/component.md#lifetime) でタイマーを開始した場合は、そのメソッドからタイマーを止める関数を返します。アンマウント時に xmob がこの関数を呼びます。

## サービスの登録先 {#register-providers}

**インジェクター**は**トークン**というキーでサービスを検索します。カートの例ではクラス `Cart` がトークンです。**プロバイダー**はサービスの作成方法や、すでにある値のどれを返すかを指定します。

- 親とその子孫が同じサービスを使うなら、親のモデルで `inject.scoped(Service)` を呼びます。`CatalogModel` もこの方法でカートを取得しています。
- 子孫だけがサービスを使うなら、親のコンストラクターで [`inject.provide(Service, ...args)`](api/inject.md#model) を呼びます。子孫が初めて要求したときにインジェクターがサービスを作成します。
- アプリの既存のインジェクターを使う場合やテストでサービスを差し替える場合は、`component` または `createModel` に [`injector` または `providers`](models.md#component-options) を渡します。xmob はモデルのフィールドを初期化する前にプロバイダーを登録します。

| 登録方法                                                     | 値の作成と解放                                                                                       |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `Service` または `{ provide: Api, useClass: Service }`       | インジェクターが最初の要求時にインスタンスを作成し、終了時に解放します。                             |
| `{ provide: Api, useFactory: () => new Service() }`          | インジェクターが同期的に 1 回だけファクトリーを呼び、結果を保持して終了時に解放します。              |
| `{ provide: Name, useValue: 'docs' }`                        | インジェクターは指定された値を返します。値を渡した側が解放します。                                   |
| `{ provide: Alias, useExisting: Api }`                       | どちらのトークンでも同じサービスを取得できます。インジェクターは 1 回だけ解放します。                |
| `inject.token('id', { factory: () => crypto.randomUUID() })` | ルートインジェクターが最初の要求時にファクトリーを呼びます。子インジェクターで別の値を指定できます。 |

## 呼び出すたびにモデルを作成する {#owned-models}

`inject(Product, { id })` を呼ぶたびに、`id` が同じでも新しい商品モデルが作られます。すべての商品で 1 つのカートを共有するには、`ProductPage` で `inject.scoped(Cart)` を呼んでカートを作成します。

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

ファクトリーは `ProductPage` のインジェクターを保持するので、`await` の後でも使えます。各 `Product` インスタンスには固有の子インジェクターがあります。親を破棄すると xmob はモデルとそのリクエストや購読を解放します。早めに解放するには [`using`](api/inject.md#lazy) を使います。

## inject が依存先を探す手順 {#resolve-dependencies}

[ネストした JSX コンポーネント](models.md#inject-a-parent-model)では関数本体で `inject.get(Token)` を呼びます。Vite プラグインを使うと、xmob は最も近いモデルのインジェクターから検索を始めます。イベントハンドラーや非同期関数では取得済みのオブジェクトを使います。

通常の TypeScript では、モデルやサービスのフィールドを初期化するときに `inject.get(Token)` を呼びます。インジェクターを明示的に選ぶには `scope.run(() => inject.get(Token))` を使います。

[現在のインジェクター](errors/8.md)を参照できるのは同期呼び出しの間だけです。`await` の前に依存先を取得するか、`scope` を保持します。`await` の後は `scope.signal.aborted` を確認し、インジェクターがまだ有効なら `scope.get(Token)` を呼びます。

既定では現在のインジェクターからルートまで親を順にたどります。子孫のプロバイダーは検索対象に含まれません。

- `{ self: true }` を指定すると現在のインジェクターだけを調べます。
- `{ skipSelf: true }` を指定すると親から検索を始めます。
- `{ optional: true }` を指定すると[プロバイダーがない](errors/11.md)場合に `null` が返ります。[循環依存](errors/10.md)では引き続き例外が発生します。

プロバイダーの追加には `scope.provide([...])` を使います。トークンを初めて要求するまでは最後の登録が優先されます。値を取得した後に差し替えようとすると [xmob 9](errors/9.md) が発生します。

`@xmob/core` から必要な関数を名前付きでインポートすると、バンドラーが不要なコードを省けます。`@xmob/core/di` でも同じクラス、トークン、現在のインジェクターを利用できます。

### prop をサービスに渡す {#register-a-service-from-constructor-inputs}

サービスのコンストラクターの引数を `inject.scoped` に直接渡します。この例では `Panel` が `props.url` のアドレスを使ってクライアントを作成します。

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

`props.url` が変わってもインジェクターは同じ `Client` を返します。URL ごとに別のクライアントが必要なら、[`inject.get` でファクトリーを取得して計算用ゲッターから呼びます](models.md#choose-a-factory-lifetime)。

## テストでプロバイダーを差し替える {#override-a-service-in-a-test}

テストで常に同じ時刻を取得するには、子インジェクターで `Clock` を上書きします。この例ではコンポーネントを使わないので、テスト内で [`createInjector()`](api/create-injector.md) を呼んでルートインジェクターを作成します。

```ts
import { createInjector, inject } from '@xmob/core';

const Clock = inject.token<() => number>('clock');
const root = createInjector([{ provide: Clock, useValue: Date.now }]);
const test = root.createChild([{ provide: Clock, useValue: () => 42 }]);

const timestamp = test.run(() => inject.get(Clock)());
console.log(timestamp); // 42
root.destroy();
```

テストの最後に [`root.destroy()`](api/create-injector.md#injector-methods) を呼ぶだけで、xmob はルートインジェクターと一緒に子インジェクター `test` も破棄します。

`inject.token('clock')` を 2 回呼ぶと別のキーになります。同じトークンをインポートするか、[独立したバンドル間では `inject.token.shared` を使います](modules.md#independent-bundles)。
