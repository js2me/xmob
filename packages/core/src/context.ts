import { fail, GraphKey, isFunction, state } from './shared.js';
import type { InjectOptions, Injector, Token, Type } from './di.js';

export type Setup = Set<() => void>;

// Iterate the live set so tasks can cancel later tasks.
export function startTasks(owner: Injector, tasks?: Setup) {
  if (tasks) {
    for (const fn of tasks) {
      if (owner.destroyed) return;
      fn();
    }
  }
}

// Pass the view's startup queue through ancestors; null means register without resolving.
export type Lookup = <T>(
  token: Token<T>,
  options?: InjectOptions,
  queue?: Setup | null,
  register?: Type<T>,
) => T | null;
export const getCurrentInjector = () => state[GraphKey.Context];

export function assertAlive(owner?: Injector) {
  if (owner?.destroyed) fail(7);
}

export type Resources = Array<(() => void) | Injector>;
export function disposeAll(resources: Resources) {
  const errors = [];
  while (resources.length) {
    try {
      const resource = resources.pop()!;
      if (isFunction(resource)) resource();
      else resource.destroy();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length) throw AggregateError(errors);
}

export const failInitialization: (owner: Injector | Resources, error: unknown) => never = (
  owner,
  error,
) => {
  try {
    if (Array.isArray(owner)) disposeAll(owner);
    else owner.destroy();
  } catch (cleanupError) {
    throw AggregateError([error, cleanupError]);
  }
  throw error;
};
