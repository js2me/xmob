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
import { fail, isFunction, ScopeKey } from './shared.js';

type Model = (new (...args: any[]) => object) & { readonly providers?: readonly Provider[] };
type Owned<C extends Model> = InstanceType<C> & Disposable;
type Stage = (providers?: readonly Provider[]) => Injector;
type Loader<C extends Model> = () => Promise<C | { default: C }>;

const current = () => getCurrentInjector() ?? fail(8);

// A field belongs to its declaring model. A speculative JSX call stays detached
// until the renderer commits that particular view.
function create<C extends Model>(
  parent: Injector,
  Class: C,
  args: ConstructorParameters<C>,
  stage?: Stage,
): Owned<C> {
  // Constructor inputs allow recursive structures such as a tree of nodes.
  if (!args.length) {
    for (let scope: Injector | undefined = parent; scope; scope = scope.parent) {
      if (scope[ScopeKey.Constructing] === Class) fail(10, Class);
    }
  }
  const owner = stage ? stage(Class.providers) : parent.createChild(Class.providers);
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
    Object.defineProperty(model, dispose, {
      configurable: true,
      enumerable: false,
      value: () => owner.destroy(),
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

function lazy<C extends Model>(owner: Injector, load: Loader<C>) {
  let pending: Promise<C> | undefined;
  async function resolve() {
    const loading = load();
    let unlink!: () => void;
    try {
      // A hung import retains the race result. Settle with a sentinel so it
      // cannot retain the abort reason's stack (and the entire closed owner).
      const canceled = new Promise<void>((resolve) => {
        unlink = owner.onDestroy(resolve);
      });
      const module = await Promise.race([loading, canceled]);
      if (!module) throw owner.signal.reason;
      return isFunction(module) ? module : module.default;
    } finally {
      unlink();
    }
  }
  return async (...args: ConstructorParameters<C>): Promise<Owned<C>> => {
    assertAlive(owner);
    // Share only the module. A failed import can be retried on the next call.
    const Class = await (pending ??= resolve().catch((error) => {
      pending = undefined;
      throw error;
    }));
    owner.signal.throwIfAborted();
    return create(owner, Class, args);
  };
}

/** @internal A JSX read can stage provider startup until its own view commits. */
export function bindInjection(
  context: () => Injector,
  queue?: Setup,
  afterRead?: () => void,
  stage?: Stage,
) {
  function construct<C extends Model>(Class: C, ...args: ConstructorParameters<C>) {
    return create(context(), Class, args, stage);
  }
  function read<T>(
    owner: Injector,
    token: Token<T>,
    options?: InjectOptions,
    register?: Type<T>,
  ) {
    const value = (owner.get as Lookup)(token, options, queue, register);
    afterRead?.();
    return value;
  }
  function get<T>(token: Token<T>, options?: InjectOptions & { optional?: false }): T;
  function get<T>(token: Token<T>, options?: InjectOptions): T | null;
  function get<T>(token: Token<T>, options?: InjectOptions): T | null {
    return read(context(), token, options);
  }

  return Object.assign(construct, {
    /** Create a typed key. Use token.shared for a key shared across bundles. */
    token,
    /** Resolve the nearest registered provider without creating a local binding. */
    get,
    /** Read the nearest binding, returning null only for a missing provider. */
    optional<T>(token: Token<T>, options?: Omit<InjectOptions, 'optional'>) {
      return get(token, { ...options, optional: true });
    },
    /** Share one service with the current injector and its consumers. */
    scoped<T>(Class: Type<T>): T {
      return read(context(), Class, undefined, Class) as T;
    },
    /** Resolve the class once per root, including a separate root for each SSR request. */
    singleton<T>(Class: Type<T>): T {
      let root = context();
      assertAlive(root);
      while (root.parent) root = root.parent;
      return read(root, Class, undefined, Class) as T;
    },
    /** Capture the owner now and create a fresh model on every call. */
    factory<C extends Model>(Class: C) {
      const owner = context();
      return (...args: ConstructorParameters<C>) => create(owner, Class, args);
    },
    /** Load a default export or selected constructor on first use. */
    lazy<C extends Model>(load: Loader<C>) {
      return lazy(context(), load);
    },
  });
}

/** Create a new model owned by the current injector. Use inject.get for provider lookup. */
export const inject: ReturnType<typeof bindInjection> = /* @__PURE__ */ bindInjection(current);
