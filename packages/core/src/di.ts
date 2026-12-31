/// <reference lib="esnext.disposable" preserve="true" />

import { isFunction, DEV, fail, GraphKey, ScopeKey, state, hasOwn } from './shared.js';
import {
  type Lookup,
  assertAlive,
  disposeAll,
  failInitialization,
  type Setup,
  type Resources,
} from './context.js';
import { dispose, InjectionToken, provider } from './tokens.js';
import { mountModel } from './mount.js';

export { InjectionToken };
export { getCurrentInjector } from './context.js';
export { inject } from './inject.js';

export type Type<T> = new () => T;
export type Token<T> =
  (abstract new (...args: any[]) => T) | InjectionToken<T> | (symbol & { readonly type: T });
export type Provider<T = any> =
  | Type<T>
  | { provide: Token<T>; useValue: T }
  | { provide: Token<T>; useClass: Type<T> }
  | { provide: Token<T>; useFactory: () => T }
  | { provide: Token<T>; useExisting: Token<T> };

type Cleanup = () => void;

export const Injectable = (options?: { providedIn?: 'root' | null }) => (type: Type<any>) => {
  if (options?.providedIn === 'root')
    (type as Type<any> & { [provider]: Recipe })[provider] = { useClass: type };
};

export interface InjectOptions {
  optional?: boolean;
  self?: boolean;
  skipSelf?: boolean;
}

export const runInInjectionContext = <T>(injector: Injector, fn: () => T): T =>
  injector.run(fn);

type Recipe =
  Exclude<Provider, Type<any>> | { useFactory: () => any } | { useClass: Type<any> };

// A null recipe without an own value marks an active factory; undefined can be cached.
interface Binding {
  [ScopeKey.Start]?: () => void;
  [ScopeKey.Recipe]: Recipe | null;
  value?: any;
}

export class Injector implements Disposable {
  static readonly [provider] = true;
  #cleanups = new Set<Cleanup>();
  #rollback?: Resources;
  #controller = new AbortController();
  #definitions = new Map<Token<any>, Binding>();

  private [ScopeKey.Scopes] = new Set<Injector>();
  /** @internal Work waiting for the first committed view.
   * [**documentation**](https://js2me.github.io/xmob/api/component.html#lifetime)
   */
  declare [ScopeKey.Pending]?: Setup;
  /** @internal Transient constructor currently running in this child.
   * [**documentation**](https://js2me.github.io/xmob/api/inject.html#class-requirements)
   */
  declare [ScopeKey.Constructing]?: Token<object>;
  declare readonly parent?: Injector;

  get signal() {
    return this.#controller.signal;
  }
  get destroyed() {
    return this.#controller.signal.aborted;
  }

  onDestroy(fn: Cleanup): Cleanup {
    if (this.destroyed) fn();
    else if (!this.#cleanups.has(fn)) {
      this.#cleanups.add(fn);
      this.#rollback?.push(() => {
        if (this.#cleanups.delete(fn)) fn();
      });
    }
    return () => this.#cleanups.delete(fn);
  }

  constructor(providers?: readonly Provider[], parent?: Injector, deferred?: boolean) {
    assertAlive(parent);
    this.parent = parent;
    if (DEV) state.devtools?.scope(this, this.#definitions, deferred);
    if (providers) this.provide(providers);
    if (deferred) this[ScopeKey.Pending] = new Set();
    else parent?.[ScopeKey.Scopes].add(this);
  }

  /** Validate the whole batch before replacing any unresolved bindings.
   * [**documentation**](https://js2me.github.io/xmob/api/create-injector.html#providers)
   */
  provide(providers: readonly Provider[]) {
    assertAlive(this);
    const batch = providers.map((provider) =>
      !isFunction(provider) ? provider : { useClass: provider, provide: provider },
    );
    for (const item of batch) {
      if (this.#definitions.get(item.provide)?.[ScopeKey.Recipe] === null)
        fail(9, item.provide);
    }
    for (const factory of batch)
      this.#definitions.set(factory.provide, { [ScopeKey.Recipe]: factory });
  }

  destroy() {
    if (this.destroyed) return;
    this.parent?.[ScopeKey.Scopes].delete(this);
    this.#definitions.clear();
    this[ScopeKey.Pending] = undefined;
    this.#controller.abort();
    const resources = [...this.#cleanups, ...this[ScopeKey.Scopes]];
    this.#cleanups.clear();
    disposeAll(resources);
  }

  createChild(providers?: readonly Provider[]) {
    const child = createInjector(providers, this);
    this.#rollback?.push(child);
    return child;
  }

  run<T>(fn: () => T): T {
    assertAlive(this);
    const previous = state[GraphKey.Context];
    state[GraphKey.Context] = this;
    try {
      return fn();
    } finally {
      state[GraphKey.Context] = previous;
    }
  }

  /** @internal Register a fallback without resolving it.
   * [**documentation**](https://js2me.github.io/xmob/api/inject.html#model)
   */
  [ScopeKey.Register]<T>(token: Token<T>, register: Type<T>) {
    (this.get as Lookup)(token, {}, null, register);
  }

  get<T>(token: Token<T>, options?: InjectOptions & { optional?: false }): T;
  get<T>(token: Token<T>, options?: InjectOptions): T | null;
  get<T>(
    token: Token<T>,
    options: InjectOptions = {},
    queue: Setup | null | undefined = state[GraphKey.Context]?.[ScopeKey.Pending] ??
      this[ScopeKey.Pending],
    register?: Type<T>,
  ): T | null {
    assertAlive(this);
    const { self, optional, skipSelf } = options;
    if (!skipSelf) {
      const use = (token as any)[provider] as Recipe | true | undefined;
      if (use === true) return this as unknown as T;
      let entry = this.#definitions.get(token);
      if (!entry && use && !this.parent && hasOwn(token, provider))
        this.#definitions.set(token, (entry = { [ScopeKey.Recipe]: use }));
      // Explicit bindings take priority over scoped/singleton fallbacks.
      if (!entry && register)
        this.#definitions.set(token, (entry = { [ScopeKey.Recipe]: { useClass: register } }));
      if (entry) {
        if (queue === null) return null;
        if (!('value' in entry))
          this.#resolve(entry, entry[ScopeKey.Recipe] || fail(10, token), queue);
        if (queue && entry[ScopeKey.Start]) queue.add(entry[ScopeKey.Start]);
        else entry[ScopeKey.Start]?.();

        return entry.value;
      }
    }
    if ((!self || skipSelf) && this.parent)
      return (this.parent.get as Lookup)(token, { self, optional }, queue);
    return optional ? null : fail(11, token);
  }

  /** Attach a prepared scope only when its owner commits.
   * [**documentation**](https://js2me.github.io/xmob/api/create-model.html#parameters)
   */
  activate() {
    const parent = this.parent;
    if (!this[ScopeKey.Pending]) return;
    if (parent?.destroyed) return this.destroy();
    // Link the child before parent activation so failure also tears it down.
    parent?.[ScopeKey.Scopes].add(this);
    parent?.activate();
    try {
      const tasks = this[ScopeKey.Pending];
      this[ScopeKey.Pending] = undefined;
      this.#start(tasks);
    } catch (error) {
      failInitialization(this, error);
    }
  }

  [dispose]() {
    this.destroy();
  }

  #resolve(entry: Binding, factory: Recipe, queue?: Setup) {
    entry[ScopeKey.Recipe] = null;
    // Roll back construction/startup resources without undoing resolved nested providers.
    const resources: Resources = [];
    const attempt = (work: () => void, outer = this.#rollback) => {
      this.#rollback = resources;
      try {
        work();
        assertAlive(this);
      } catch (error) {
        delete entry.value;
        entry[ScopeKey.Recipe] = factory;
        failInitialization(resources, error);
      } finally {
        this.#rollback = outer;
      }
    };

    const previous = this[ScopeKey.Pending];
    const tasks = queue && (this[ScopeKey.Pending] = new Set<() => void>());
    try {
      attempt(() => {
        entry.value = this.run(() => {
          if ('useValue' in factory) return factory.useValue;
          if ('useExisting' in factory) return this.get(factory.useExisting);
          const value = 'useClass' in factory ? new factory.useClass() : factory.useFactory();
          const close = value?.[dispose] ?? value?.ngOnDestroy;
          if (isFunction(close)) this.onDestroy(close.bind(value));
          return value;
        });
        // Publish before onMount to allow self-lookup.
        if ('useClass' in factory) mountModel(this, entry.value);
      });
    } finally {
      // Do not resurrect a scope the factory closed.
      this[ScopeKey.Pending] &&= previous;
    }
    // A service can outlive a discarded requesting view and start at another commit.
    if (tasks?.size) {
      const start = (entry[ScopeKey.Start] = () => {
        if (entry[ScopeKey.Start] !== start) return;
        entry[ScopeKey.Start] = undefined;
        attempt(() => this.#start(tasks));
      });
    }
  }

  // Iterate the live set so tasks can cancel later tasks.
  #start(tasks?: Setup) {
    if (tasks) {
      for (const fn of tasks) {
        if (this.destroyed) return;
        fn();
      }
    }
  }
}

export function createInjector(providers?: readonly Provider[], parent?: Injector) {
  return new Injector(providers, parent);
}
