import type { IObservableValue } from '@xmob/core';
import { signal } from '@xmob/core/internal';
import type { Disposer, Location } from './history.js';
import type { GuardResult, RouteHooks } from './types.js';

export type Pending = 'opening' | 'closing' | undefined;

// URL routes and query-controlled overlays participate in a single commit.
export interface Change {
  route: { depth: number; order: number; pending: IObservableValue<Pending> };
  phase: Pending;
  check?: (signal: AbortSignal) => GuardResult | Promise<GuardResult>;
  publish(): void;
  sync(): void;
}

export interface Snapshot {
  params: object;
  query: Readonly<Record<string, unknown>>;
  location: Location;
}

// A guard can ignore the signal or never settle. Release its caller immediately
// and keep a rejection handler on the obsolete promise.
export function waitForGuard(result: GuardResult | Promise<GuardResult>, signal: AbortSignal) {
  if (!result || typeof result !== 'object' || !('then' in result)) return result;
  return new Promise<GuardResult>((resolve, reject) => {
    const cancel = () => resolve(false);
    if (signal.aborted) cancel();
    else signal.addEventListener('abort', cancel, { once: true });
    result.then(resolve, reject).finally(() => signal.removeEventListener('abort', cancel));
  });
}

export function runAll(tasks: Disposer[]) {
  const errors = [];
  for (const task of tasks) {
    try {
      task();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length) throw new AggregateError(errors, 'Multiple routing callbacks failed');
}

/** The activation signal outlives individual navigation guards and updates. */
export class Lifetime {
  readonly active = signal<AbortSignal | undefined>(undefined);
  private live?: { controller: AbortController; data: Snapshot; cleanup?: Disposer };

  constructor(private hooks: RouteHooks<any, any>) {}

  sync(data: Snapshot | null) {
    const current = this.live;
    if (!data) {
      if (!current) return;
      this.live = undefined;
      this.active.set(undefined);
      current.controller.abort();
      try {
        current.cleanup?.();
      } finally {
        this.hooks.afterClose?.({ ...current.data, signal: current.controller.signal });
      }
    } else if (current) {
      if (current.data === data) return;
      current.data = data;
      this.hooks.afterUpdate?.({ ...data, signal: current.controller.signal });
    } else {
      const controller = new AbortController();
      const activation = { controller, data };
      this.live = activation;
      this.active.set(controller.signal);
      const cleanup = this.hooks.afterOpen?.({ ...data, signal: controller.signal });
      if (typeof cleanup === 'function') {
        if (controller.signal.aborted) cleanup();
        else this.live.cleanup = cleanup;
      }
    }
  }
}
