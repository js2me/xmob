import type { Injector } from './di.js';

// Only the synchronous call stack is shared, never a global root container.
export const contextKey = Symbol.for('@xmob/di/context/v1');
export const context = globalThis as typeof globalThis & { [contextKey]?: Injector };
export const pending = Symbol.for('@xmob/di/pending/v1');
export type Setup = Set<() => void>;

export function getCurrentInjector() {
  return context[contextKey];
}

// A scheduled subscription owns no listeners or timers before the first commit.
export function deferSubscription(start: () => void, stop: () => void) {
  const owner = getCurrentInjector();
  if (owner?.[pending]) {
    owner[pending].add(() => {
      owner.onDestroy(stop);
      start();
    });
  } else start();
}

export function failInitialization(owner: Injector, error: unknown): never {
  try {
    owner.destroy();
  } catch (cleanupError) {
    throw new AggregateError([error, cleanupError], 'Model initialization and cleanup failed');
  }
  throw error;
}
