/// <reference lib="esnext.disposable" preserve="true" />

import { isFunction, DEV, fail, GraphKey, ScopeKey, state } from './shared.js';
import {
  type Lookup,
  assertAlive,
  disposeAll,
  failInitialization,
  getCurrentInjector,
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

const provider = Symbol.for('@xmob/4/di');
// Keep the property lookup outside the class so bundlers can drop unused tokens.
const sharedSymbol = Symbol.for;

type Cleanup = () => void;

export class DestroyRef {
  static readonly [provider] = true;
  #cleanups = new Set<Cleanup>();
  #controller = new AbortController();
  get signal() {
    return this.#controller.signal;
  }
  get destroyed() {
    return this.#controller.signal.aborted;
  }

  onDestroy(fn: Cleanup): Cleanup {
    if (!this.destroyed) this.#cleanups.add(fn);
    else fn();
    return () => this.#cleanups.delete(fn);
  }

  protected close(scopes: Iterable<Injector>) {
    if (this.destroyed) return;
    this.#controller.abort();
    const resources = [...this.#cleanups, ...scopes];
    this.#cleanups.clear();
    disposeAll(resources);
  }
}

export const Injectable = (options?: { providedIn?: 'root' | null }) => (type: Type<any>) => {
  if (options?.providedIn === 'root')
    (type as Type<any> & { [provider]: Recipe })[provider] = { useClass: type };
};

export class InjectionToken<T> {
  declare readonly type: T;
  declare readonly description: string;
  declare readonly [provider]?: { useFactory: () => T };

  constructor(description: string, options?: { factory: () => T }) {
    this.description = description;
    if (options) this[provider] = { useFactory: options.factory };
  }

  static shared = sharedSymbol as <T>(id: string) => symbol & { readonly type: T };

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
  return (state[GraphKey.Context] ?? fail(8)).get(token, options);
}

export const runInInjectionContext = <T>(injector: Injector, fn: () => T): T =>
  injector.run(fn);

type Recipe =
  Exclude<Provider, Type<any>> | { useFactory: () => any } | { useClass: Type<any> };

// Keep the recipe until resolution starts. A null recipe without an own value
// means the factory is on the stack. A cached undefined is still a value.
interface Binding {
  [ScopeKey.Pending]?: Setup;
  [ScopeKey.Recipe]: Recipe | null;
  value?: any;
}

export class Injector extends DestroyRef implements Disposable {
  #definitions = new Map<Token<any>, Binding>();

  private [ScopeKey.Scopes] = new Set<Injector>();
  /** @internal Work waiting for the first committed view. */
  declare [ScopeKey.Pending]?: Setup;
  declare readonly parent?: Injector;

  constructor(providers?: readonly Provider[], parent?: Injector, deferred?: boolean) {
    super();
    assertAlive(parent);
    this.parent = parent;
    if (DEV) state.devtools?.scope(this, this.#definitions, deferred);
    if (providers) this.provide(providers);
    if (deferred) this[ScopeKey.Pending] = new Set();
    else parent?.[ScopeKey.Scopes].add(this);
  }

  /** Validate the whole batch before replacing any unresolved bindings. */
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
    this.parent?.[ScopeKey.Scopes].delete(this);
    this.#definitions.clear();
    this[ScopeKey.Pending] = undefined;
    this.close(this[ScopeKey.Scopes]);
  }

  createChild(providers?: readonly Provider[]) {
    return createInjector(providers, this);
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

  get<T>(token: Token<T>, options?: InjectOptions & { optional?: false }): T;
  get<T>(token: Token<T>, options?: InjectOptions): T | null;
  get<T>(
    token: Token<T>,
    options: InjectOptions = {},
    queue = state[GraphKey.Context]?.[ScopeKey.Pending] ?? this[ScopeKey.Pending],
  ): T | null {
    assertAlive(this);
    const { optional, self, skipSelf } = options;
    if (!skipSelf) {
      const use = (token as any)[provider] as Recipe | true | undefined;
      if (use === true) return this as unknown as T;
      let entry = this.#definitions.get(token);
      if (!entry && !this.parent && use && Object.hasOwn(token, provider))
        this.#definitions.set(token, (entry = { [ScopeKey.Recipe]: use }));
      if (entry) {
        const factory = entry[ScopeKey.Recipe];
        if (factory) {
          entry[ScopeKey.Recipe] = null;

          // Keep startup with the singleton. Its first requester can be an
          // abandoned render, and another scope can commit the same service.
          const previous = this[ScopeKey.Pending];
          if (queue) this[ScopeKey.Pending] = new Set();
          try {
            entry.value = this.run(() => {
              if ('useValue' in factory) return factory.useValue;
              if ('useExisting' in factory) return inject(factory.useExisting);
              const value =
                'useClass' in factory ? new factory.useClass() : factory.useFactory();
              const close = value?.[Symbol.dispose] ?? value?.ngOnDestroy;
              if (isFunction(close)) this.onDestroy(close.bind(value));
              return value;
            });
            // A failed factory must not retain its abandoned subscriptions.
            entry[ScopeKey.Pending] = this[ScopeKey.Pending];
          } finally {
            if (!('value' in entry)) entry[ScopeKey.Recipe] = factory;
            else assertAlive(this);
            // A factory may have destroyed this scope and cleared its queue.
            this[ScopeKey.Pending] &&= previous;
          }
        }
        if (!('value' in entry)) fail(10, token);
        if (entry[ScopeKey.Pending]) {
          if (queue) queue.add(() => this.#start(entry));
          else this.#start(entry);
        }

        return entry.value;
      }
    }
    if ((!self || skipSelf) && this.parent)
      return (this.parent.get as Lookup)(token, { optional, self }, queue);
    return optional ? null : fail(11, token);
  }

  // Detach the original Set before running it. Tasks can cancel later tasks
  // by deleting them from this same Set while iteration is in progress.
  #start(owner: { [ScopeKey.Pending]?: Setup }) {
    const tasks = owner[ScopeKey.Pending];
    owner[ScopeKey.Pending] = undefined;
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
    if (!this[ScopeKey.Pending]) return;
    if (parent?.destroyed) return this.destroy();
    // React commits children first. Link before starting the parent so a
    // failure there also tears down the child.
    parent?.[ScopeKey.Scopes].add(this);
    parent?.activate();
    try {
      this.#start(this);
    } catch (error) {
      failInitialization(this, error);
    }
  }

  [Symbol.dispose]() {
    this.destroy();
  }
}

export function createInjector(providers?: readonly Provider[], parent?: Injector) {
  return new Injector(providers, parent);
}
