# createModule

`createModule(parent?)` from `@xmob/core/modules` creates a host for plugins and lazy features. Pass an [injector](create-injector.md) to share application services.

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

## Host methods

- `connect(id, load, providers?)` returns a `ModuleConnection` immediately. Reconnecting the same active string ID returns the existing connection.
- `disconnect(id)` closes that connection, if present.
- `destroy()` closes the host and all its connections.

## ModuleLoader and Module

`load(signal)` returns a `Module` or a promise of one. Its optional `providers` register after those passed to `connect`. Its `mount(context)` runs in the connection's injector and can return a cleanup function, directly or via a promise.

The `ModuleContext` provides `injector`, `signal` and `onDestroy(fn)`. Use the signal to cancel asynchronous work.

## ModuleConnection

A connection exposes the context plus `disconnect()` and `ready: Promise<boolean>`. Readiness resolves to `true` after mount and `false` if disconnected before startup completes. A startup error closes the connection and rejects `ready`. A cleanup returned after disconnection runs immediately.

See [loading a module on demand](/modules.md#load-a-feature-on-demand).
