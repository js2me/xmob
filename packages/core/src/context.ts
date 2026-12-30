import { fail, GraphKey, isFunction, state } from './shared.js';
import type { InjectOptions, Injector, Token, Type } from './di.js';

// A prepared injector and each of its services can own a separate queue.
export type Setup = Set<() => void>;
// A view can request a service before it commits, even through an active ancestor.
export type Lookup = <T>(
  token: Token<T>,
  options?: InjectOptions,
  queue?: Setup,
  register?: Type<T>,
) => T | null;
export const getCurrentInjector = () => state[GraphKey.Context];

export function assertAlive(owner?: Injector) {
  if (owner?.destroyed) fail(7);
}

// Both an injector and one run of a reaction can own a stack of resources.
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
