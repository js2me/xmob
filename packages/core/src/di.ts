/// <reference lib="esnext.disposable" preserve="true" />

import {
  type Context,
  contextKey,
  getCurrentInjector,
  pending,
  type Setup,
} from './context.js';

export { getCurrentInjector };

export type Type<T> = new () => T;
export type Token<T> =
  (abstract new (...args: any[]) => T) | InjectionToken<T> | (symbol & { readonly type: T });
export type Provider<T = any> =
  | Type<T>
  | { provide: Token<T>; useValue: T }
  | { provide: Token<T>; useClass: Type<T> }
  | { provide: Token<T>; useFactory: () => T }
  | { provide: Token<T>; useExisting: Token<T> };

export const Injectable = (options?: { providedIn?: 'root' | null }) => (type: Type<any>) => {
  if (options?.providedIn === 'root')
    Object.defineProperty(type, providedInRoot, { value: true });
};

const providedInRoot = Symbol.for('@xmob/di/root/v1');

type Cleanup = () => void;

const scopeToken = Symbol.for('@xmob/di/scope/v1');
export class DestroyRef {
  static readonly [scopeToken] = true;
  #cleanups = new Set<Cleanup>();
  #controller = new AbortController();
  get signal() {
    return this.#controller.signal;
  }
  get destroyed() {
    return this.signal.aborted;
  }

  onDestroy(fn: Cleanup): Cleanup {
    if (!this.destroyed) this.#cleanups.add(fn);
    else fn();
    return () => this.#cleanups.delete(fn);
  }

  protected close(children: Iterable<Injector>) {
    if (this.destroyed) return;
    this.#controller.abort();
    const errors = [];
    for (const resource of [...this.#cleanups, ...children].reverse()) {
      try {
        if (typeof resource !== 'function') resource.destroy();
        else resource();
      } catch (error) {
        errors.push(error);
      }
    }
    this.#cleanups.clear();
    if (errors.length) throw AggregateError(errors);
  }
}

export class InjectionToken<T> {
  declare readonly type: T;
  declare readonly description: string;
  declare readonly options?: { factory: () => T };

  constructor(description: string, options?: { factory: () => T }) {
    this.description = description;
    this.options = options;
  }

  static shared = Symbol.for as <T>(id: string) => symbol & { readonly type: T };

  toString() {
    return this.description;
  }
}

export interface InjectOptions {
  optional?: boolean;
  self?: boolean;
  skipSelf?: boolean;
}

export function inject<T>(token: Token<T>, options?: InjectOptions & { optional?: false }): T;
export function inject<T>(token: Token<T>, options?: InjectOptions): T | null;
export function inject<T>(token: Token<T>, options?: InjectOptions): T | null {
  const scope = getCurrentInjector();
  if (!scope) throw Error('No context');
  return scope.get(token, options);
}

export const runInInjectionContext = <T>(injector: Injector, fn: () => T): T => {
  assertAlive(injector);
  const previous = getCurrentInjector();
  (globalThis as Context)[contextKey] = injector;
  try {
    return fn();
  } finally {
    (globalThis as Context)[contextKey] = previous;
  }
};

function assertAlive(owner?: DestroyRef) {
  if (owner?.destroyed) throw Error('Already destroyed');
}

function fail(message: string, token: Token<any>): never {
  throw Error(message + String((token as Function).name ?? token));
}

// The third argument carries a pending render through ancestor lookups, even outside run().
type Lookup = <T>(token: Token<T>, options: InjectOptions, queue?: Setup) => T | null;
type Recipe =
  Exclude<Provider, Type<any>> | { useFactory: () => any } | { useClass: Type<any> };

// Keep the recipe until resolution starts. A null recipe without an own value
// means the factory is on the stack. A cached undefined is still a value.
interface Binding {
  [pending]?: Setup;
  use: Recipe | null;
  value?: any;
}

export class Injector extends DestroyRef implements Disposable {
  private definitions = new Map<Token<any>, Binding>();

  // Older remotes call parent.instances.has(token) and then .get(token).
  // Route those calls through this injector so both versions share the cache.
  protected get instances() {
    return this;
  }

  private has(token: Token<any>) {
    let entry = this.definitions.get(token);
    if (!entry && !this.parent) {
      const factory =
        typeof token === 'object' && token.options
          ? { useFactory: token.options.factory }
          : Object.hasOwn(token, providedInRoot) && { useClass: token as Type<any> };
      if (factory) this.definitions.set(token, (entry = { use: factory }));
    }
    return entry;
  }

  private children = new Set<Injector>();
  declare [pending]?: Setup;
  declare readonly parent?: Injector;

  constructor(providers?: readonly Provider[], parent?: Injector, deferred?: boolean) {
    super();
    assertAlive(parent);
    this.parent = parent;
    if (providers) this.provide(providers);
    if (deferred) this[pending] = new Set();
    else parent?.children.add(this);
  }

  /** Validate the whole batch before replacing any unresolved bindings. */
  provide(providers: readonly Provider[]) {
    assertAlive(this);
    const batch = providers.map((provider) =>
      typeof provider !== 'function' ? provider : { useClass: provider, provide: provider },
    );
    for (const item of batch) {
      if (this.definitions.get(item.provide)?.use === null)
        fail('Already resolved ', item.provide);
    }
    for (const factory of batch) this.definitions.set(factory.provide, { use: factory });
  }

  destroy() {
    this.parent?.children.delete(this);
    this.definitions.clear();
    this[pending] = undefined;
    this.close(this.children);
  }

  createChild(providers?: readonly Provider[]) {
    return createInjector(providers, this);
  }

  run<T>(fn: () => T): T {
    return runInInjectionContext(this, fn);
  }

  get<T>(token: Token<T>, options?: InjectOptions & { optional?: false }): T;
  get<T>(token: Token<T>, options?: InjectOptions): T | null;
  get<T>(
    token: Token<T>,
    options: InjectOptions = {},
    queue = getCurrentInjector()?.[pending] ?? this[pending],
  ): T | null {
    assertAlive(this);
    const { optional, self } = options;
    if (!options.skipSelf) {
      if ((token as any)[scopeToken]) return this as unknown as T;
      const entry = this.has(token);
      if (entry) {
        const factory = entry.use;
        if (factory) {
          entry.use = null;

          // Keep startup with the singleton. Its first requester can be an
          // abandoned render, and another scope can commit the same service.
          const previous = this[pending];
          if (queue) this[pending] = new Set();
          try {
            entry.value = this.run(() => {
              if ('useValue' in factory) return factory.useValue;
              if ('useExisting' in factory) return inject(factory.useExisting);
              const value =
                'useClass' in factory ? new factory.useClass() : factory.useFactory();
              const close = value?.[Symbol.dispose] ?? value?.ngOnDestroy;
              if (typeof close === 'function') this.onDestroy(close.bind(value));
              return value;
            });
            // A failed factory must not retain its abandoned subscriptions.
            entry[pending] = this[pending];
          } finally {
            if (!('value' in entry)) entry.use = factory;
            else assertAlive(this);
            // A factory may have destroyed this scope and cleared its queue.
            this[pending] &&= previous;
          }
        }
        if (!('value' in entry)) fail('Circular ', token);
        if (entry[pending]) {
          if (queue) queue.add(() => this.#start(entry));
          else this.#start(entry);
        }

        return entry.value;
      }
    }
    if ((!self || options.skipSelf) && this.parent)
      return (this.parent.get as Lookup)(token, { optional, self }, queue);
    if (!optional) fail('No provider ', token);
    return null;
  }

  // Detach the original Set before running it. Tasks can cancel later tasks
  // by deleting them from this same Set while iteration is in progress.
  #start(owner: { [pending]?: Setup }) {
    const tasks = owner[pending];
    owner[pending] = undefined;
    if (tasks) {
      for (const fn of tasks) {
        if (this.destroyed) return;
        fn();
      }
    }
  }

  /** Attach a prepared scope only when its owner commits. */
  activate() {
    const parent = this.parent;
    if (!this[pending]) return;
    if (parent?.destroyed) return this.destroy();
    // React commits children first. Link before starting the parent so a
    // failure there also tears down the child.
    parent?.children.add(this);
    parent?.activate();
    try {
      this.#start(this);
    } catch (error) {
      try {
        this.destroy();
      } catch (cleanupError) {
        throw AggregateError([error, cleanupError]);
      }
      throw error;
    }
  }

  [Symbol.dispose]() {
    this.destroy();
  }
}

export function createInjector(providers?: readonly Provider[], parent?: Injector) {
  return new Injector(providers, parent);
}
