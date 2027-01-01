import { createInjector, type Injector, type Provider } from './di.js';

type Cleanup = () => void;
type MaybeAsync<T> = T | Promise<T>;

export interface ModuleContext {
  injector: Injector;
  signal: AbortSignal;
  onDestroy(cleanup: Cleanup): Cleanup;
}

export interface Module {
  providers?: readonly Provider[];
  mount(context: ModuleContext): MaybeAsync<void | Cleanup>;
}

export type ModuleLoader = (signal: AbortSignal) => MaybeAsync<Module>;

export interface ModuleConnection extends ModuleContext {
  /** False means the module was disconnected before it became ready.
   * [**documentation**](https://js2me.github.io/xmob/api/create-module.html#moduleconnection)
   */
  ready: Promise<boolean>;
  disconnect(): void;
}

/** Connects application modules with one active connection per ID.
 * [**documentation**](https://js2me.github.io/xmob/api/create-module.html#host-methods)
 */
export function createModule(parent?: Injector) {
  const host = createInjector([], parent);
  const connections = new Map<string, ModuleConnection>();

  function connect(
    id: string,
    load: ModuleLoader,
    providers: readonly Provider[] = [],
  ): ModuleConnection {
    const existing = connections.get(id);
    if (existing) return existing;

    const scope = host.createChild(providers);
    const { signal } = scope;
    let rollingBack = false;
    let finish!: (mounted: boolean) => void;
    let fail!: (error: unknown) => void;
    const ready = new Promise<boolean>((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });

    const connection: ModuleConnection = {
      ready,
      injector: scope,
      signal,
      onDestroy: (fn) => scope.onDestroy(fn),
      disconnect: () => scope.destroy(),
    };

    connections.set(id, connection);
    signal.addEventListener(
      'abort',
      () => {
        if (connections.get(id) === connection) connections.delete(id);
        if (!rollingBack) finish(false);
      },
      { once: true },
    );

    async function start() {
      try {
        const module = await load(signal);
        if (signal.aborted) return;
        if (module.providers) scope.provide(module.providers);
        const result = scope.run(() => module.mount(connection));
        const cleanup = !result || typeof result === 'function' ? result : await result;
        // Release UI returned after the connection closes.
        if (cleanup) scope.onDestroy(cleanup);
        finish(!signal.aborted);
      } catch (error) {
        if (signal.aborted) return;
        rollingBack = true;
        try {
          scope.destroy();
          fail(error);
        } catch (cleanupError) {
          fail(new AggregateError([error, cleanupError], 'Module startup and cleanup failed'));
        }
      }
    }

    void start();
    return connection;
  }

  return {
    connect,
    disconnect: (id: string) => connections.get(id)?.disconnect(),
    destroy: () => host.destroy(),
  };
}
