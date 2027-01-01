import type { Injector, InjectOptions, Token, Type } from './di.js';
import {
  assertAlive,
  failInitialization,
  getCurrentInjector,
  type Lookup,
  type Setup,
} from './context.js';
import { mountModel } from './mount.js';
import { dispose, token } from './tokens.js';
import { fail, isFunction, ScopeKey, defineProperty } from './shared.js';

type Model = new (...args: any[]) => object;
type Owned<C extends Model> = InstanceType<C> & Disposable;
type Stage = () => Injector;
type Loader<C extends Model> = () => Promise<C | { default: C }>;

type Constructor = new (...args: any[]) => any;

/** The callable injection API retains the constructor's parameter tuple and instance type.
 * [**documentation**](https://js2me.github.io/xmob/api/inject.html#models)
 */
export interface Injection {
  <C extends Model>(Class: C, ...args: ConstructorParameters<C>): Owned<C>;
  /** Create a typed key. Use token.shared for a key shared across bundles.
   * [**documentation**](https://js2me.github.io/xmob/api/inject.html#injectiontoken-and-injectable)
   */
  token: typeof token;
  /** Resolve the nearest registered provider without creating a local binding.
   * [**documentation**](https://js2me.github.io/xmob/api/inject.html#lookup)
   */
  get: Injector['get'];
  /** Read the nearest binding, returning null only for a missing provider.
   * [**documentation**](https://js2me.github.io/xmob/api/inject.html#parameters-and-return-value)
   */
  optional<T>(token: Token<T>, options?: Omit<InjectOptions, 'optional'>): T | null;
  /** Share one service in the current injector; arguments apply on first construction.
   * [**documentation**](https://js2me.github.io/xmob/api/inject.html#model)
   */
  scoped<T>(Class: Type<T>): T;
  scoped<C extends Constructor>(Class: C, ...args: ConstructorParameters<C>): InstanceType<C>;
  /** Register a local class provider without constructing it.
   * [**documentation**](https://js2me.github.io/xmob/api/inject.html#model)
   */
  provide<T>(Class: Type<T>): void;
  provide<C extends Constructor>(Class: C, ...args: ConstructorParameters<C>): void;
  /** Resolve the class once per root, including a separate root for each SSR request.
   * [**documentation**](https://js2me.github.io/xmob/api/inject.html#models)
   */
  singleton<T>(Class: Type<T>): T;
  /** Capture the owner now and create a fresh model on every call.
   * [**documentation**](https://js2me.github.io/xmob/api/inject.html#models)
   */
  factory<C extends Model>(Class: C): (...args: ConstructorParameters<C>) => Owned<C>;
  /** Load a default export or selected constructor on first use.
   * [**documentation**](https://js2me.github.io/xmob/api/inject.html#lazy)
   */
  lazy<C extends Model>(
    load: Loader<C>,
  ): (...args: ConstructorParameters<C>) => Promise<Owned<C>>;
}

const construct = <T, Args extends any[]>(
  Class: new (...args: Args) => T,
  args: Args,
): Type<T> & (() => T) =>
  function () {
    return new Class(...args);
  } as Type<T> & (() => T);

// Keep speculative JSX injections detached until the view commits.
function create<C extends Model>(
  parent: Injector,
  Class: C,
  args: ConstructorParameters<C>,
  stage?: Stage,
): Owned<C> {
  // Allow recursive models with constructor inputs, e.g. tree nodes.
  const empty = !args.length;
  if (empty) {
    for (let scope: Injector | undefined = parent; scope; scope = scope.parent) {
      if (scope[ScopeKey.Constructing] === Class) fail(10, Class);
    }
  }
  const owner = stage ? stage() : parent.createChild();
  if (empty) owner[ScopeKey.Constructing] = Class;
  const queue = !stage && parent[ScopeKey.Pending];
  if (queue) owner[ScopeKey.Pending] = new Set();
  try {
    owner.provide([{ provide: Class, useFactory: construct(Class, args) }]);
    // Resolve in the child, not the caller's potentially different pending context.
    const model = owner.run(() => owner.get(Class));
    // The child owns the original disposer; using closes it without double cleanup.
    defineProperty(model, dispose, {
      value: () => owner.destroy(),
      configurable: true,
      enumerable: false,
    });
    mountModel(owner, model);
    if (queue) {
      const start = () => {
        unlink();
        owner.activate();
      };
      const unlink = owner.onDestroy(() => queue.delete(start));
      queue.add(start);
    }
    return model as Owned<C>;
  } catch (error) {
    failInitialization(owner, error);
  } finally {
    owner[ScopeKey.Constructing] = undefined;
  }
}

/** @internal A JSX read can stage provider startup until its own view commits.
 * [**documentation**](https://js2me.github.io/xmob/api/component.html#lifetime)
 */
export function bindInjection(
  context: () => Injector,
  queue?: Setup,
  afterRead?: () => void,
  stage?: Stage,
): Injection {
  const read = <T>(
    token: Token<T>,
    options?: InjectOptions,
    register?: Type<T>,
    owner = context(),
  ) => {
    const value = (owner.get as Lookup)(token, options, queue, register);
    afterRead?.();
    return value;
  };

  return Object.assign(
    <C extends Model>(Class: C, ...args: ConstructorParameters<C>) =>
      create(context(), Class, args, stage),
    {
      token,
      get: read as Injector['get'],
      optional<T>(token: Token<T>, options?: Omit<InjectOptions, 'optional'>) {
        return read(token, { ...options, optional: true });
      },
      scoped(Class: Constructor, ...args: any[]) {
        return read(Class, {}, construct(Class, args));
      },
      provide(Class: Constructor, ...args: any[]): void {
        (context().get as Lookup)(Class, {}, null, construct(Class, args));
      },
      singleton<T>(Class: Type<T>): T {
        let root = context();
        assertAlive(root);
        while (root.parent) root = root.parent;
        return read(Class, {}, Class, root) as T;
      },
      factory<C extends Model>(Class: C) {
        const owner = context();
        return (...args: ConstructorParameters<C>) => create(owner, Class, args);
      },
      lazy<C extends Model>(load: Loader<C>) {
        const owner = context();
        let pending: Promise<C | undefined> | undefined;
        return async (...args: ConstructorParameters<C>): Promise<Owned<C>> => {
          assertAlive(owner);
          let unlink!: () => void;
          // Cache the constructor; cancel with void to avoid retaining the owner or error stack.
          const Class = await (pending ??= Promise.race([
            load(),
            new Promise<void>((resolve) => {
              unlink = owner.onDestroy(resolve);
            }),
          ])
            .then((module) => (isFunction(module) ? module : module?.default))
            .finally(unlink)
            .catch((error) => {
              pending = undefined;
              throw error;
            }));
          // Cancellation aborts the signal before resolving the race.
          owner.signal.throwIfAborted();
          return create(owner, Class!, args);
        };
      },
    },
  );
}

/** Create a new model owned by the current injector. Use inject.get for provider lookup.
 * [**documentation**](https://js2me.github.io/xmob/api/inject.html#models)
 */
export const inject: ReturnType<typeof bindInjection> = /* @__PURE__ */ bindInjection(
  () => getCurrentInjector() || fail(8),
);
