# はじめに {#getting-started}

xmob はコードがどのフィールドを読み取ったかを記録します。フィールドの値が変わると、その値を使うコンポーネントを更新します。

UI フレームワークを使わない TypeScript プロジェクトなら、[`@xmob/core`](https://www.npmjs.com/package/@xmob/core) だけで始められます。インストールしたら[ストアの最初の例](stores.md)を試してください。React または Solid を使う場合は、下の該当する手順に進んでください。

```sh
npm install @xmob/core
```

## Vite で React または Solid を設定する {#add-xmob-to-an-existing-app}

フレームワークに合ったパッケージをインストールします。`vite.config.ts` で React または Solid のプラグインの前に `xmob()` を追加してください。xmob は後続のプラグインを見て、読み込むアダプターを決めます。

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

## コンポーネントのインスタンスごとのモデル {#create-a-counter}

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

`CounterButton` を 2 つマウントすると、独立した `Counter` が 2 つ作られます。再レンダリング時にもそれぞれの状態は維持されます。

インスタンスを共有するには、[共通の親のモデルを取得](models.md#inject-a-parent-model)します。既存の MobX ストアについては[移行ガイド](migration.md)を参照してください。

<div id="run-the-repository-examples"></div>

## 次に読むページ {#choose-the-next-step}

- [動かして試す](examples.md)では、インストールせずに両方のフレームワークを試せます。
- [ストア](stores.md)は複数のコンポーネントで使うデータを保持します。TypeScript だけでも使えます。
- [コンポーネントのモデル](models.md)はそのコンポーネントの状態を保持し、子からも参照できるようにします。
- [クエリとミューテーション](queries.md)では、レスポンスをキャッシュし、保存後にキャッシュを更新する方法を扱います。
- [モジュール](modules.md)は遅延読み込みに対応し、切断時にローカルのサービスと購読を解放します。
- [ルーティング](routing.md)では型付き URL パラメーターの読み書きを説明します。
- [サーバーサイドレンダリング](ssr.md)では、最初の HTML レスポンスと、ブラウザーでマウントした後に実行するコードを扱います。
- [API リファレンス](api.md)で関数のシグネチャ、オプション、戻り値の型を確認できます。
