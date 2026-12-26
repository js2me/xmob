import type { Injector, Provider } from './di.js';

export type ModelType<P extends object, M extends object> = new (props: P) => M;

/** Optional model hook. Its synchronous part can use inject(). */
export interface OnMount {
  onMount(signal: AbortSignal): void | (() => void) | Promise<void | (() => void)>;
}

export interface ComponentOptions {
  /** Local providers, created lazily for each mounted model. */
  providers?: readonly Provider[];
  /** An explicit parent scope for an application or microfrontend. */
  injector?: Injector;
  /** Opt into client-only model construction in React with this placeholder. */
  fallback?: unknown;
}

// Vite binds these two exports per application. There is no process-wide renderer,
// so independently compiled React and Solid views can share the same core.
function missingPlugin(): never {
  throw new Error('Add xmob() to your Vite plugins to use component() or observer()');
}

/** Give the view a local model with live props and an owned injection scope. */
export const component: <P extends object, M extends object, R>(
  Model: ModelType<P, M>,
  view: (model: M) => R,
  options?: ComponentOptions,
) => (props: P & { key?: string | number | bigint | null }) => R = missingPlugin;

/** Explicit compatibility wrapper. Most JSX functions are tracked automatically. */
export const observer: <T extends (...args: any[]) => unknown>(view: T) => T = missingPlugin;
