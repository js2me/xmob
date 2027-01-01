# Vite プラグイン {#vite-plugin}

Vite 6、7、8 では `@xmob/vite-plugin` を開発用依存関係に追加します。[React、Solid または Vue の設定](getting-started.md#add-xmob-to-an-existing-app)から始めてください。SSR やブラウザーテストを含め、コンポーネントを実行するすべてのビルドに `xmob()` を追加します。アプリでは動くのにテストで [`xmob() needs Vite`](errors/1.md) が出る場合は、テストが読み込む設定を確認してください。

## プラグインのオプション {#options}

| オプション         | 既定値  | 仕組み                                                                                                                                  |
| ------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `framework`        | 自動    | 有効な Vite プラグインから Solid または Vue を検出し、既定では React を使います。`'react'`、`'solid'`、`'vue'` を明示的に指定できます。 |
| `framework: false` | —       | インポートのエイリアスだけを適用します。JSX の追跡、モデルの関連付け、コンストラクターの変換は行いません。                              |
| `compat`           | `false` | 読み込み先を変更するパッケージ名の一覧を渡します。次の 3 つをすべて有効にするには `true` を渡します。                                   |

たとえば JSX を使わない TypeScript ライブラリなら `mobx` だけを指定できます。

```ts
import { defineConfig } from 'vite';
import xmob from '@xmob/vite-plugin';

export default defineConfig({
  plugins: [xmob({ framework: false, compat: ['mobx'] })],
});
```

## 読み込み先を変更できる MobX インポート {#mobx-compatibility}

[移行中](migration.md#mobx-imports)も React や Solid のプラグインは残します。React には `xmob({ compat: ['mobx', 'mobx-react-lite'] })`、Solid には `xmob({ compat: ['mobx', 'mobx-solid'] })` を使います。上の例ではエイリアスだけが必要なので `framework: false` にしています。

| 現在のインポート  | Vite が読み込むモジュール | 移行後の直接インポート |
| ----------------- | ------------------------- | ---------------------- |
| `mobx`            | `@xmob/core/mobx`         | `@xmob/core`           |
| `mobx-solid`      | `@xmob/solid`             | `@xmob/solid`          |
| `mobx-react-lite` | `@xmob/react`             | `@xmob/react`          |

名前が完全に一致するときだけ適用されます。`mobx` を有効にしても `mobx-view-model` やサブディレクトリからのインポートは変わりません。`mobx` エイリアスが公開するのはストア API と連携用フックです。名前空間を動的に参照しても DI は含まれないため、DI 関数は `@xmob/core` から直接インポートします。

Vite は開発時、本番ビルド、ワーカーでインポート先を変更します。SSR と Vitest では、プラグインは `package.json` の `peerDependencies` や `optionalDependencies` を含む依存関係をたどります。MobX を使うパッケージとその親を Vite のビルド対象に残し、必要に応じて CommonJS のエントリーポイントを最適化します。ビルドとテストで設定を共有してください。

Node で直接実行する場合、依存関係を `external` に指定する場合、MobX を内包したライブラリを使う場合は、MobX が二重に読み込まれていないか確認します。Vite の処理を通らないインポートは書き換えられません。TypeScript は[ソースのインポートを変える](migration.md#finish-the-migration)までインストール済みのパッケージの型宣言を参照します。

## JSX の読み取りを追跡する仕組み {#tracking-jsx}

**React**　`.tsx` と `.jsx` では、プラグインが PascalCase の同期コンポーネント、デフォルトエクスポート、`memo`、`forwardRef`、一般的な JSX の返し方、タグとして使うローカル関数を認識します。クラスコンポーネント、ジェネレーター、非同期関数は対象外です。テキストだけを返す関数は [`observer` でラップします](react.md#explicit-tracking)。

プラグインは `Heading(text: string)` のようなヘルパーにはフックを追加しません。直接の呼び出し、`const` で定義したローカルの別名、`map`、`flatMap`、`Array.from`、`React.Children.map` に渡すコールバックを認識します。JSX タグとしての使用や `createElement`、`memo`、`forwardRef` での使用を優先して判定します。テストでもコンポーネントは React でレンダリングします。

プラグインはファイルごとに解析します。オブジェクトを受け取り、別のファイルからしか呼び出さないヘルパーは、コンポーネントと判定されることがあります。フックが追加されないように、`renderHeading` のような名前を付けるか、宣言の直前に `/** @xmob-helper */` を記述してください。インポートしたヘルパーの呼び出し結果だけを返すコンポーネントは、`observer` でラップしてください。ヘルパー内で読み取ったデータの変更を追跡できます。

**Solid**　プラグインが xmob を外部データソースとして Solid に登録します。Solid がどの表示を更新するか判断できるよう、[リアクティブな式](solid.md#keep-reads-inside-reactive-expressions)の中でフィールドを読みます。

Solid のアダプターにポリフィルが必要なら、JSX のエントリーファイルの先頭に `import './polyfills'` などの副作用だけを目的とするインポートを書きます。値を取り込むインポートより前に置くと、プラグインはポリフィルの後でアダプターを読み込みます。型だけのインポートは途中にあっても構いません。

`@xmob/core` から `component` や `observer` を静的にインポートすると、そのビルドのレンダラーに結び付きます。名前の変更、`import * as` によるインポート、再エクスポートにも対応しています。型のインポートはそのままです。別々にビルドした React アプリと Solid アプリでも同じページで状態を共有できます。

### JSX から inject を呼ぶ {#injection-in-jsx-functions}

同期の `.tsx` または `.jsx` コンポーネントで [`const model = inject.get(Model)`](models.md#inject-a-parent-model) を実行すると、最も近い親の `component` から検索します。`inject` は `@xmob/core` または `@xmob/core/di` からインポートします。別名や名前空間でも使えます。プラグインは通常の JSX 関数と `observer`、`component` のビューでの直接呼び出しを処理します。フレームワークのコンテキストはレンダリングごとに 1 回だけ読むので、条件付きで検索しても React フックの順序は保たれます。

`inject(Class, ...args)` は呼び出すたびにインスタンスを作成します。JSX では React がレンダリング結果を置き換えるか Solid が式を破棄すると解放されます。再レンダリングしても状態を保つにはモデルのフィールドで作成します。クリック時にモデルを開くには、ビューの本体で `inject.factory(Class)` または [`inject.lazy`](api/inject.md#lazy) を保存し、ハンドラーから呼び出します。

コンポーネント本体でサービスを取得し、イベントハンドラーに渡します。別のヘルパー、イベントハンドラー、非同期コールバックの中で `inject` を呼ぶ場合は[通常の依存性注入のルール](di.md#resolve-dependencies)が適用されます。

## コンストラクター内でマウントまで待つ呼び出し {#constructor-calls}

モデルやサービスの準備中、プラグインはコンストラクター内の単独の `fetch`、`setTimeout`、`setInterval` の呼び出しをマウントまで延期します。戻り値を保存する場合との違いを見てみましょう。

| コンストラクター内のコード                                             | 実行のタイミング                                  |
| ---------------------------------------------------------------------- | ------------------------------------------------- |
| `fetch(url).then(read).catch(report)`                                  | 引数の評価と Promise チェーンを含めてマウント時   |
| `void window.fetch(url)`                                               | マウント時                                        |
| `setTimeout(show, 500)` または `globalThis.setInterval(refresh, 1000)` | マウント時                                        |
| `this.timer = setTimeout(show, 500)`                                   | 即時。コンストラクターがタイマー ID を使うため。  |
| `const response = fetch(url)`                                          | 即時。コンストラクターが Promise を保持するため。 |
| `api.fetch()` または `fetch` という名前のローカル関数                  | コードに書いたタイミング                          |
| フィールドの初期化、ヘルパーメソッド、ネストしたコールバック           | コードに書いたタイミング                          |

呼び出しを囲む `if` はコンストラクター内で実行されます。モデルやサービスの準備とは別に `new Store()` を呼んだ場合、呼び出しは記述どおりに実行されます。ブラウザーのグローバル変数は変更されません。独自クライアントやハンドルを共有する一連の処理は [`onMount(signal)`](api/component.md#lifetime) で開始し、終了処理の関数を返します。

## プラグインが処理するファイル {#files-and-bundling}

React または Solid モードでは、プラグインは標準デコレーターを含むアプリの JavaScript と TypeScript を変換します。Vue モードではコンパイル済みの `.vue` テンプレートに `@xmob/vue` を組み込みます。`vue` からの `computed`、`watch`、`watchEffect` の静的インポートはクライアントビルドでのみ処理します。

`node_modules`、仮想モジュール、型宣言ファイル、`?raw`、`?url`、`?worker`、`?sharedworker` を含むインポートは対象外です。`compat` によるインポート先の変更は別に適用されます。`component` を使うライブラリのビルド時にもプラグインを有効にしてください。

Vite はコア、選んだアダプター、UI フレームワークを 1 コピーずつ使います。開発時は仮想ランタイムの依存関係をまとめて準備します。本番ビルドではストアを読むだけの通常の JSX コンポーネントなら、モデルや DI のコードをバンドルから省けます。
