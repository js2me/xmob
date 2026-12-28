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

## カウンターを 2 つ並べてみる {#create-a-counter}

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

`CounterButton` をインポートし、`<CounterButton />` を 2 つ並べて表示します。片方を何度かクリックしてみてください。押したボタンの数だけが増え、もう片方は 0 のままです。

ボタンごとに `Counter` が 1 つ作られます。`makeAutoObservable(this)` を呼ぶと xmob が `count` を追跡できるようになります。ボタンは JSX で値を読み取り、クリック時に書き換えます。

両方に同じ数を表示するには、共通の親にカウントを持たせ、[親のモデルを注入します](models.md#inject-a-parent-model)。既存の MobX ストアがある場合は [MobX からの移行](migration.md)をご覧ください。

## ファイル確認の例をローカルで動かす {#run-the-repository-examples}

リポジトリには、確認済みのファイルにチェックを付ける小さなアプリがあります。Node.js 24 と Corepack を用意し、リポジトリのルートで次のコマンドを実行すると React 版が起動します。

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev:react
```

ファイルを 1 件チェックすると、残りの件数が 1 つ減ります。**Pending only** を押すと、そのファイルが非表示になります。`pnpm dev:solid` を実行すると、同じ [JSX](../examples/file-list.tsx) と[モデル](../examples/review.ts)を Solid で試せます。

## 次に読むページ {#choose-the-next-step}

- [動かして試す](examples.md)では、インストールせずに両方のフレームワークを試せます。
- [ストア](stores.md)は複数のコンポーネントで使うデータを保持します。TypeScript だけでも使えます。
- [コンポーネントのモデル](models.md)はそのコンポーネントの状態を保持し、子からも参照できるようにします。
- [クエリとミューテーション](queries.md)では、レスポンスをキャッシュし、保存後にキャッシュを更新する方法を扱います。
- [モジュール](modules.md)を使うと、必要なときにプラグインやパネルを読み込み、後で切り離せます。
- [ルーティング](routing.md)では、フィルターを URL に保存し、型付きの値として読み出します。
- [サーバーサイドレンダリング](ssr.md)では、最初の HTML レスポンスと、ブラウザーでマウントした後に実行するコードを扱います。
- [API リファレンス](api.md)で関数のシグネチャ、オプション、戻り値の型を確認できます。
