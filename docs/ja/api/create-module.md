# createModule

`@xmob/core/modules` の `createModule(parent?)` を使うと、必要なときにプラグインを読み込み、後で終了できます。サービスを共有するには `parent` にアプリの[インジェクター](create-injector.md)を渡します。

```ts
import { createModule } from '@xmob/core/modules';

const host = createModule();
const panel = host.connect('review', () => ({
  mount() {
    console.log('Opened');
    return () => console.log('Closed');
  },
}));

console.log(await panel.ready); // true
host.disconnect('review'); // Closed
host.destroy();
```

この例では `mount` が `Opened` と出力し、後処理の関数を返します。`host.disconnect('review')` を呼ぶとこの関数が `Closed` と出力します。

## モジュールの接続と切断 {#host-methods}

- `connect(id, load, providers?)` はすぐに `ModuleConnection` を返します。接続中に同じ文字列 `id` で呼び直すと、同じ接続が返されます。
- `disconnect(id)` は指定した ID の接続が開いていれば閉じます。
- `destroy()` はホストを終了し、すべての接続を閉じます。

## ModuleLoader と Module {#moduleloader-and-module}

`load(signal)` から `Module` またはそれを返す Promise を返します。xmob はまず `connect` に渡したプロバイダーを登録し、読み込みが終わるとモジュールの `providers` を登録します。

同じトークンに対してモジュールが `connect` のプロバイダーを置き換えられるのは、最初に値を取得するまでです。読み込み中に `connection.injector.get(Token)` でその値を取得すると、モジュールのプロバイダーを登録する際に [xmob 9](/ja/errors/9.md) が発生し、`await connection.ready` が例外を投げます。`await connection.ready` が `true` を返してからサービスを取得してください。

登録が成功すると、接続のインジェクターで `mount(context)` を実行します。`mount` からは後処理用の関数を直接、または Promise 経由で返します。

`ModuleContext` ではサービスの検索に `injector`、非同期処理のキャンセルに `signal`、後処理の登録に `onDestroy(fn)` を使います。

## ModuleConnection

接続にはコンテキストのほか、`disconnect()` と `ready: Promise<boolean>` があります。`connection.ready` を待つと起動が完了したかどうか分かります。

- `true` ならモジュールがマウントされました。
- `false` なら起動が完了する前に接続が切れました。
- 起動に失敗すると xmob は接続を閉じ、`await connection.ready` は例外を投げます。

接続が閉じた後で `mount` が後処理用の関数を返した場合、xmob はその場で関数を呼びます。

動的インポートの例は[必要なときに機能を読み込む](/ja/modules.md#load-a-feature-on-demand)を参照してください。
