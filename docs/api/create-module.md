# createModule

Use `createModule(parent?)` from `@xmob/core/modules` to load a plugin on demand and close it later. Pass the application’s [injector](create-injector.md) as `parent` to share services.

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

Here `mount` prints `Opened` and returns a cleanup function. When you call `host.disconnect('review')`, that function prints `Closed`.

## Connect and disconnect modules {#host-methods}

- `connect(id, load, providers?)` immediately returns a `ModuleConnection`. Calls with the same string `id` reuse the connection while the module loads or runs.
- `disconnect(id)` closes the connection for that ID if it’s open.
- `destroy()` closes all connections and prevents new ones. The parent injector remains available.

## ModuleLoader and Module

Return a `Module` or a promise of one from `load(signal)`. xmob registers the providers from `connect` first, then the module’s `providers` once it loads.

For the same token, the module can replace the provider from `connect` only before its first use. If `connection.injector.get(Token)` resolves that provider during loading, registering the module’s provider throws [xmob 9](/errors/9.md) and `await connection.ready` throws. Wait for `await connection.ready` to return `true` before requesting the service.

Once registration succeeds, xmob calls `mount(context)` in the connection’s injector. Return a cleanup function from `mount`, directly or through a promise.

In `ModuleContext`, use `injector` to look up services, `signal` to cancel async work and `onDestroy(fn)` to register cleanup.

## ModuleConnection

The connection includes the context, `disconnect()` and `ready: Promise<boolean>`. Wait for `connection.ready` to see whether startup completed.

- `true` means the module mounted.
- `false` means someone disconnected it before startup finished.
- If startup fails, xmob closes the connection and `await connection.ready` throws the error.

If `mount` returns a cleanup function after the connection has closed, xmob calls it immediately.

For an example with a dynamic import, see [Load a feature on demand](/modules.md#load-a-feature-on-demand).
