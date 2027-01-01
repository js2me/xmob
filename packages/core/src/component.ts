import { fail } from './shared.js';
import type { Injector, Provider } from './di.js';

export type ModelType<P extends object, M extends object> = new (props: P) => M;

/** Optional model hook. Its synchronous part can use inject().
 * [**documentation**](https://js2me.github.io/xmob/api/component.html#lifetime)
 */
export interface OnMount {
  onMount(signal: AbortSignal): void | (() => void) | Promise<void | (() => void)>;
}

// Accept React elements without a renderer dependency.
type FallbackContent =
  | string
  | number
  | bigint
  | boolean
  | null
  | { readonly type: unknown; readonly props: unknown; readonly key: unknown }
  | Iterable<FallbackContent | undefined>;

export interface ComponentOptions<P extends object = object> {
  /** Explicit parent injector. Its creator owns its lifetime.
   * [**documentation**](https://js2me.github.io/xmob/api/component.html#parameters-and-result)
   */
  injector?: Injector;
  /** Local providers registered before the model's fields and constructor run.
   * [**documentation**](https://js2me.github.io/xmob/api/component.html#parameters-and-result)
   */
  providers?: readonly Provider[];
  /** Delay model construction until client mount. A component receives the view's props.
   * [**documentation**](https://js2me.github.io/xmob/api/component.html#fallback)
   */
  fallback?:
    FallbackContent | ((props: P) => unknown) | (new (props: P) => { render(): unknown });
}

// Vite binds the renderer per app so React and Solid can share core.

/**
 * Give the view a model with live props and its own injector per mount.
 * Configure dependencies where the component is composed, or use inject.scoped in the model.
 * @example `component(AppModel, view, { injector: root, providers: [Cart] })`
 * [**documentation**](https://js2me.github.io/xmob/api/component.html#parameters-and-result)
 */
export const component: <P extends object, M extends object, R>(
  Model: ModelType<P, M>,
  view: (model: M) => R,
  options?: ComponentOptions<NoInfer<P>>,
) => (props: P & { key?: string | number | bigint | null }) => R = () => {
  fail(1);
};

/** Explicit compatibility wrapper. Most JSX functions are tracked automatically.
 * [**documentation**](https://js2me.github.io/xmob/api/observer.html#react)
 */
export const observer: <T extends (...args: any[]) => unknown>(view: T) => T =
  component as () => never;
