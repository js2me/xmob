import type { InjectOptions, Injector, Token } from './di.js';

// Only the synchronous call stack is shared, never a global root container.
export const contextKey = Symbol.for('@xmob/di/context/v1');
export type Context = typeof globalThis & { [contextKey]?: Injector };
export const pending = Symbol.for('@xmob/di/pending/v1');
// Only the model and signal entry points register work before activation.
// A prepared injector and each of its services can own a separate queue.
export type Setup = Set<() => void>;
// A view can request a service before it commits, even through an active ancestor.
export type Lookup = <T>(token: Token<T>, options?: InjectOptions, queue?: Setup) => T | null;
export const getCurrentInjector = () => (globalThis as Context)[contextKey];

// A scheduled subscription owns no listeners or timers before the first commit.
export function deferSubscription(start: () => void, stop: () => void) {
  const owner = getCurrentInjector();
  const tasks = owner?.[pending];
  if (tasks) {
    tasks.add(() => {
      owner!.onDestroy(stop);
      start();
    });
  } else start();
}

export function failInitialization(owner: Injector, error: unknown): never {
  try {
    owner.destroy();
  } catch (cleanupError) {
    throw AggregateError([error, cleanupError]);
  }
  throw error;
}
