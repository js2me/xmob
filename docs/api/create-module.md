# createModule

Use `createModule(parent?)` from `@xmob/core/modules` to load a plugin on demand and close it later. Pass the application’s [injector](create-injector.md) as `parent` to share services. Here the review panel logs `Opened` when it mounts and `Closed` when you disconnect it.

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

## Connect and disconnect modules {#host-methods}

- `connect(id, load, providers?)` returns a `ModuleConnection` immediately. Call it again with the same string ID while the connection is active and you’ll get that connection back.
- `disconnect(id)` closes the connection for that ID if it’s open.
- `destroy()` shuts down the host and closes every connection.

## ModuleLoader and Module

Return a `Module` or a promise of one from `load(signal)`. xmob registers the module’s optional `providers` after the ones passed to `connect`. It then runs `mount(context)` in the connection’s injector. Return a cleanup function from `mount`, directly or through a promise.

In `ModuleContext`, use `injector` to look up services, `signal` to cancel async work and `onDestroy(fn)` to register cleanup.

## ModuleConnection

The connection includes the context, `disconnect()` and `ready: Promise<boolean>`. Await `ready` to find out whether startup completed.

- `true` means the module mounted.
- `false` means someone disconnected it before startup finished.
- If startup fails, xmob closes the connection and `ready` rejects with the error.

If `mount` returns a cleanup function after the connection has closed, xmob calls it immediately.

For an example with a dynamic import, see [Load a feature on demand](/modules.md#load-a-feature-on-demand).
