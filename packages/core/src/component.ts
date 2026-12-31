import { fail } from './shared.js';
import type { Injector, Provider } from './di.js';

export type ModelType<P extends object, M extends object> = new (props: P) => M;

/** Optional model hook. Its synchronous part can use inject(). */
export interface OnMount {
  onMount(signal: AbortSignal): void | (() => void) | Promise<void | (() => void)>;
}

// Accept React elements structurally without importing a renderer into core.
type FallbackContent =
  | string
  | number
  | bigint
  | boolean
  | null
  | { readonly type: unknown; readonly props: unknown; readonly key: unknown }
  | Iterable<FallbackContent | undefined>;

export interface ComponentOptions<P extends object = object> {
  /** Explicit parent injector. Its creator owns its lifetime. */
  injector?: Injector;
  /** Local providers registered before the model's fields and constructor run. */
  providers?: readonly Provider[];
  /** Delay model construction until client mount. A component receives the view's props. */
  fallback?:
    FallbackContent | ((props: P) => unknown) | (new (props: P) => { render(): unknown });
}

// Vite binds these two exports per application. There is no process-wide renderer,
// so independently compiled React and Solid views can share the same core.

/**
 * Give the view a model with live props and its own injector per mount.
 * Configure dependencies where the component is composed, or use inject.scoped in the model.
 * @example `component(AppModel, view, { injector: root, providers: [Cart] })`
 */
export const component: <P extends object, M extends object, R>(
  Model: ModelType<P, M>,
  view: (model: M) => R,
  options?: ComponentOptions<NoInfer<P>>,
) => (props: P & { key?: string | number | bigint | null }) => R = () => {
  fail(1);
};

/** Explicit compatibility wrapper. Most JSX functions are tracked automatically. */
export const observer: <T extends (...args: any[]) => unknown>(view: T) => T =
  component as () => never;
