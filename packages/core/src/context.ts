import { state } from './shared.js';
import type { DestroyRef, InjectOptions, Injector, Token } from './di.js';

// A prepared injector and each of its services can own a separate queue.
export type Setup = Set<() => void>;
// A view can request a service before it commits, even through an active ancestor.
export type Lookup = <T>(token: Token<T>, options?: InjectOptions, queue?: Setup) => T | null;
export const getCurrentInjector = () => state.context;

export function assertAlive(owner?: DestroyRef) {
  if (owner?.destroyed) throw Error('Already destroyed');
}

// Both an injector and one run of a reaction can own a stack of resources.
export function disposeAll(resources: Array<(() => void) | Injector>) {
  const errors = [];
  while (resources.length) {
    const resource = resources.pop()!;
    try {
      if (typeof resource === 'function') resource();
      else resource.destroy();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length) throw AggregateError(errors);
}

export function failInitialization(owner: Injector, error: unknown): never {
  try {
    owner.destroy();
  } catch (cleanupError) {
    throw AggregateError([error, cleanupError]);
  }
  throw error;
}
