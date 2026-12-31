import type { Injector, InjectOptions, Provider, Token, Type } from './di.js';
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
type Stage = (providers?: readonly Provider[]) => Injector;
type Loader<C extends Model> = () => Promise<C | { default: C }>;
type Constructor = new (...args: any[]) => any;

export interface ModelDependencies {
  /** Parent injector for component mounts and createModel. Its creator owns its lifetime. */
  injector?: Injector;
  /** Local providers registered before the model's fields and constructor run. */
  providers?: readonly Provider[];
}

// Share metadata across bundles while keeping each class and its injector collectible.
const modelKey = Symbol.for('@xmob/4/model');
type ModelClass = abstract new (...args: any[]) => object;
type Configured = { [modelKey]?: Readonly<ModelDependencies> };

/** The callable injection API retains the constructor's parameter tuple and instance type. */
export interface Injection {
  <C extends Model>(Class: C, ...args: ConstructorParameters<C>): Owned<C>;
  /** Configure model dependencies with `@inject.model({ injector: root, providers: [Cart] })`. */
  model(options?: ModelDependencies): (Class: ModelClass) => void;
  /** Create a typed key. Use token.shared for a key shared across bundles. */
  token: typeof token;
  /** Resolve the nearest registered provider without creating a local binding. */
  get: Injector['get'];
  /** Read the nearest binding, returning null only for a missing provider. */
  optional<T>(token: Token<T>, options?: Omit<InjectOptions, 'optional'>): T | null;
  /** Share one service with the current injector and its consumers. */
  scoped<T>(Class: Type<T>): T;
  scoped<C extends Constructor>(Class: C, ...args: ConstructorParameters<C>): InstanceType<C>;
  /** Resolve the class once per root, including a separate root for each SSR request. */
  singleton<T>(Class: Type<T>): T;
  /** Capture the owner now and create a fresh model on every call. */
  factory<C extends Model>(Class: C): (...args: ConstructorParameters<C>) => Owned<C>;
  /** Load a default export or selected constructor on first use. */
  lazy<C extends Model>(
    load: Loader<C>,
  ): (...args: ConstructorParameters<C>) => Promise<Owned<C>>;
}

/** @internal Read dependencies without constructing the model. */
export const getModelDependencies = (Class: ModelClass) => (Class as Configured)[modelKey];

// A field belongs to its declaring model. A speculative JSX call stays detached
// until the renderer commits that particular view.
function create<C extends Model>(
  parent: Injector,
  Class: C & Configured,
  args: ConstructorParameters<C>,
  stage?: Stage,
): Owned<C> {
  // Constructor inputs allow recursive structures such as a tree of nodes.
  if (!args.length) {
    for (let scope: Injector | undefined = parent; scope; scope = scope.parent) {
      if (scope[ScopeKey.Constructing] === Class) fail(10, Class);
    }
  }
  const providers = Class[modelKey]?.providers;
  const owner = stage ? stage(providers) : parent.createChild(providers);
  if (!args.length) owner[ScopeKey.Constructing] = Class;
  const queue = !stage && parent[ScopeKey.Pending];
  if (queue) owner[ScopeKey.Pending] = new Set();
  try {
    owner.provide([{ provide: Class, useFactory: () => new Class(...args) }]);
    // Enter the child before resolving: a caller may be running in a different
    // pending context from the one that supplied this factory.
    const model = owner.run(() => owner.get(Class));
    // The injector has already captured any original disposer. 'using' closes
    // this one child and subsequent parent cleanup cannot dispose it twice.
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

/** @internal A JSX read can stage provider startup until its own view commits. */
export function bindInjection(
  context: () => Injector,
  queue?: Setup,
  afterRead?: () => void,
  stage?: Stage,
): Injection {
  function read<T>(
    token: Token<T>,
    options?: InjectOptions,
    register?: Type<T>,
    owner = context(),
  ) {
    const value = (owner.get as Lookup)(token, options, queue, register);
    afterRead?.();
    return value;
  }

  return Object.assign(
    <C extends Model>(Class: C, ...args: ConstructorParameters<C>) =>
      create(context(), Class, args, stage),
    {
      model(options?: ModelDependencies): (Class: ModelClass) => void {
        return (Class: ModelClass & Configured) => {
          // A subclass inherits omitted options without changing its parent.
          Class[modelKey] = { ...Class[modelKey], ...options };
        };
      },
      token,
      get: read as Injector['get'],
      optional<T>(token: Token<T>, options?: Omit<InjectOptions, 'optional'>) {
        return read(token, { ...options, optional: true });
      },
      scoped(Class: Constructor, ...args: any[]) {
        // Keep the original class as the lookup token and use the existing
        // class provider path so mount, rollback and cleanup stay intact.
        return read(Class, {}, function () {
          return new Class(...args);
        } as unknown as Type<any>);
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
          // Only cache the constructor. Settle cancellation with void so an unresolved
          // import cannot retain the abort reason's stack and the closed owner.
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
          // A cancellation always aborts the signal before settling the race.
          owner.signal.throwIfAborted();
          return create(owner, Class!, args);
        };
      },
    },
  );
}

/** Create a new model owned by the current injector. Use inject.get for provider lookup. */
export const inject: ReturnType<typeof bindInjection> = /* @__PURE__ */ bindInjection(
  () => getCurrentInjector() || fail(8),
);
