/// <reference lib="esnext.disposable" preserve="true" />

import {
  context,
  contextKey,
  getCurrentInjector,
  pending,
  failInitialization,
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

export class InjectionToken<T> {
  declare readonly type: T;

  constructor(
    readonly description: string,
    readonly options?: { factory: () => T },
  ) {}

  static shared<T>(id: string): symbol & { readonly type: T } {
    return Symbol.for(id) as symbol & { readonly type: T };
  }
  toString() {
    return this.description;
  }
}

const providedInRoot = Symbol.for('@xmob/di/root/v1');
export function Injectable(options: { providedIn?: 'root' | null } = {}) {
  return (type: Type<any>) => {
    if (options.providedIn === 'root')
      Object.defineProperty(type, providedInRoot, { value: true });
  };
}

type Cleanup = () => void;

const scopeToken = Symbol.for('@xmob/di/scope/v1');
export class DestroyRef {
  static readonly [scopeToken] = true;
  private controller = new AbortController();
  private cleanups = new Set<Cleanup>();
  get signal() {
    return this.controller.signal;
  }
  get destroyed() {
    return this.signal.aborted;
  }

  onDestroy(fn: Cleanup): Cleanup {
    if (this.destroyed) fn();
    else this.cleanups.add(fn);
    return () => {
      this.cleanups.delete(fn);
    };
  }

  protected close(children: Iterable<Injector>) {
    if (this.destroyed) return;
    this.controller.abort();
    const errors = [];
    for (const resource of [...this.cleanups, ...children].reverse()) {
      try {
        if (typeof resource === 'function') resource();
        else resource.destroy();
      } catch (error) {
        errors.push(error);
      }
    }
    this.cleanups.clear();
    if (errors.length) throw new AggregateError(errors, 'Injector cleanup failed');
  }
}

export function runInInjectionContext<T>(injector: Injector, fn: () => T): T {
  if (injector.destroyed) throw new Error('Injector destroyed');
  const previous = context[contextKey];
  context[contextKey] = injector;
  try {
    return fn();
  } finally {
    context[contextKey] = previous;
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
  if (!scope) throw new Error('inject() requires an injection context');
  return scope.get(token, options);
}

function describe(token: Token<any>) {
  return typeof token === 'function' ? token.name : String(token);
}

const resolving = Symbol();
export class Injector extends DestroyRef implements Disposable {
  private definitions = new Map<Token<any>, Provider>();
  private instances = new Map<Token<any>, any>();
  private children = new Set<Injector>();
  private initializers?: Map<Token<any>, () => void>;
  [pending]?: Setup;

  constructor(
    providers: readonly Provider[] = [],
    readonly parent?: Injector,
    deferred = false,
  ) {
    super();
    if (parent?.destroyed) throw new Error('Parent injector destroyed');
    this.provide(providers);
    if (deferred) this[pending] = new Set();
    else parent?.children.add(this);
  }

  /** Attach a prepared scope only when its owner commits. */
  activate() {
    const starts = this[pending];
    if (!starts || this.destroyed) return;
    try {
      // React commits the deepest layout effects first.
      if (this.parent?.[pending]) this.parent.activate();
      if (this.parent?.destroyed) return this.destroy();
      this.parent?.children.add(this);
      this[pending] = undefined;
      for (const start of starts) {
        if (!this.destroyed) start();
      }
    } catch (error) {
      failInitialization(this, error);
    }
  }

  /** Install lazy providers before the corresponding services have been resolved. */
  provide(providers: readonly Provider[]) {
    if (this.destroyed) throw new Error('Injector destroyed');
    const additions = new Map<Token<any>, Provider>();
    for (const provider of providers) {
      const token = typeof provider === 'function' ? provider : provider.provide;
      if (this.instances.has(token)) throw new Error('Already resolved: ' + describe(token));
      additions.set(token, provider);
    }
    additions.forEach((provider, token) => this.definitions.set(token, provider));
  }

  createChild(providers?: readonly Provider[]) {
    return new Injector(providers, this);
  }
  run<T>(fn: () => T): T {
    return runInInjectionContext(this, fn);
  }

  get<T>(token: Token<T>, options?: InjectOptions & { optional?: false }): T;
  get<T>(token: Token<T>, options?: InjectOptions): T | null;
  get<T>(token: Token<T>, options: InjectOptions = {}): T | null {
    if (this.destroyed) throw new Error('Injector destroyed');
    const queue = getCurrentInjector()?.[pending] ?? this[pending];
    let scope: Injector | undefined = options.skipSelf ? this.parent : this;
    while (scope) {
      if (scope.destroyed) throw new Error('Injector destroyed');
      if (typeof token === 'function' && scopeToken in token) return scope as T;
      if (scope.instances.has(token)) {
        const instance = scope.instances.get(token);
        if (instance === resolving) throw new Error('Circular dependency: ' + describe(token));
        const start = scope.initializers?.get(token);
        if (start) {
          if (queue) queue.add(start);
          else start();
        }
        return instance;
      }
      let provider = scope.definitions.get(token);
      if (!provider && !scope.parent) {
        if (typeof token === 'function' && Object.hasOwn(token, providedInRoot))
          provider = token as Type<T>;
        if (typeof token === 'object' && token.options)
          provider = { provide: token, useFactory: token.options.factory };
      }
      if (provider) return scope.resolve(token, provider, queue);
      if (options.self) break;
      scope = scope.parent;
    }
    if (options.optional) return null;
    throw new Error('No provider for ' + describe(token));
  }

  private resolve(token: Token<any>, provider: Provider, queue?: Setup) {
    // A lazy ancestor service can first be requested by an abandoned render.
    // Retain its startup with the singleton until a real consumer commits.
    const previous = this[pending];
    const starts = queue && (this[pending] = new Set());
    this.instances.set(token, resolving);
    try {
      const value = this.run(() => {
        if (typeof provider === 'function') return new provider();
        if ('useValue' in provider) return provider.useValue;
        if ('useExisting' in provider) return this.get(provider.useExisting);
        if ('useClass' in provider) return new provider.useClass();
        return provider.useFactory();
      });
      if (
        typeof provider === 'function' ||
        'useClass' in provider ||
        'useFactory' in provider
      ) {
        const dispose = value?.[Symbol.dispose] ?? value?.ngOnDestroy;
        if (typeof dispose === 'function') this.onDestroy(() => dispose.call(value));
      }
      if (this.destroyed) throw new Error('Injector destroyed');
      if (queue && starts?.size) {
        const start = () => {
          if (!this.initializers?.delete(token)) return;
          for (const run of starts) {
            if (!this.destroyed) run();
          }
        };
        (this.initializers ??= new Map()).set(token, start);
        queue.add(start);
      }
      this.instances.set(token, value);
      return value;
    } catch (error) {
      this.instances.delete(token);
      throw error;
    } finally {
      this[pending] = previous;
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.parent?.children.delete(this);
    try {
      this.close(this.children);
    } finally {
      this.definitions.clear();
      this.instances.clear();
      this.children.clear();
      this.initializers?.clear();
      this[pending] = undefined;
    }
  }

  [Symbol.dispose]() {
    this.destroy();
  }
}

export const createInjector = (providers?: readonly Provider[], parent?: Injector) =>
  new Injector(providers, parent);
