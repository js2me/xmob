# はじめに {#getting-started}

xmob はコードがどのフィールドを読み取ったかを記録します。フィールドの値が変わると、その値を使うコンポーネントを更新します。この例ではクリックした回数を表示するボタンを作成します。

[React](#react)、[Solid](#solid) または [Vue](#vue) を使う場合は、それぞれの Vite の設定に進みます。TypeScript で状態を管理するだけなら、[`@xmob/core`](https://www.npmjs.com/package/@xmob/core) をインストールして[ストアを作成します](stores.md)。

```sh
npm install @xmob/core
```

`@xmob/core` は依存性の注入に対応しています。最小化と gzip 圧縮後のバンドルサイズは [8 KB 未満](testing.md#bundle-size)です。各フレームワーク用のアダプターはこのサイズに含まれません。

## Vite で React、Solid、Vue を設定する {#add-xmob-to-an-existing-app}

フレームワークに合ったパッケージをインストールし、次の例のように `vite.config.ts` に `xmob()` を追加します。xmob はプラグインの一覧からフレームワークを検出し、対応するアダプターを読み込みます。

### React

```sh
npm install @xmob/core @xmob/react
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), react()] });
```

### Solid

```sh
npm install @xmob/core @xmob/solid
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), solid()] });
```

### Vue

```sh
npm install @xmob/core @xmob/vue
npm install -D @xmob/vite-plugin
```

```ts
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import xmob from '@xmob/vite-plugin';

export default defineConfig({ plugins: [xmob(), vue()] });
```

[Vue のガイド](vue.md)では、ファイル一覧を絞り込むコンポーネントを作成します。

## 専用のカウンターを持つボタン {#create-a-counter}

次のコードを `CounterButton.tsx` に保存します。同じファイルを React と Solid のどちらでも使えます。

```tsx
import { component, makeAutoObservable } from '@xmob/core';

class Counter {
  count = 0;

  constructor() {
    makeAutoObservable(this);
  }
}

export const CounterButton = component(Counter, (counter) => (
  <button onClick={() => counter.count++}>{counter.count}</button>
));
```

JSX に `<CounterButton />` を 2 つ配置して、最初のボタンを 2 回押します。最初のボタンには `2` と表示され、もう一方は `0` のままです。

各ボタンには専用の `Counter` があります。`makeAutoObservable(this)` で `count` が監視対象になるため、クリックハンドラーが `count` を増やすとそのボタンだけが更新されます。再レンダリング後も両方の値が保持されます。

インスタンスを共有するには、[共通の親のモデルを取得](models.md#inject-a-parent-model)します。既存の MobX ストアについては[移行ガイド](migration.md)を参照してください。

<div id="run-the-repository-examples"></div>

## 次に読むページ {#choose-the-next-step}

- [動かして試す](examples.md)では、インストールせずに React と Solid を試せます。
- [ストア](stores.md)は複数のコンポーネントで使うデータを保持します。TypeScript だけでも使えます。
- [コンポーネントのモデル](models.md)はそのコンポーネントの状態を保持し、子からも参照できるようにします。
- [クエリとミューテーション](queries.md)では、レスポンスをキャッシュし、保存後にキャッシュを更新する方法を扱います。
- [モジュール](modules.md)は遅延読み込みに対応し、切断時にローカルのサービスと購読を解放します。
- [ルーティング](routing.md)では型付き URL パラメーターの読み書きを説明します。
- [サーバーサイドレンダリング](ssr.md)では、最初の HTML レスポンスと、ブラウザーでマウントした後に実行するコードを扱います。
- [API](api.md) で関数の引数と戻り値を確認する
