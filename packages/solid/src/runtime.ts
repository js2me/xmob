import type { ModelType, inject, Injector, ComponentOptions } from '@xmob/core';
import { createModel, prepareView, renderStatic, type ModelScope } from '@xmob/core/model';
import { isServer } from 'solid-js/web';
import {
  createComponent,
  createComputed,
  createContext,
  createSignal,
  onCleanup,
  onMount,
  Show,
  untrack,
  useContext,
  type JSX,
} from 'solid-js';

const Context = /* @__PURE__ */ createContext<Injector>();

/** @internal Capture the owner once, including for lazy JSX expressions.
 * [**documentation**](https://js2me.github.io/xmob/api/component.html#lifetime)
 */
export function useInjection<T>(render: (read: typeof inject) => T): T {
  const view = prepareView(useContext(Context), onCleanup);
  onMount(view.activate);
  return isServer ? renderStatic(() => render(view.inject)) : render(view.inject);
}

/** Internal bridge selected by the xmob Vite plugin.
 * [**documentation**](https://js2me.github.io/xmob/api/component.html#parameters-and-result)
 */
export function renderComponent<P extends object, M extends object>(
  Model: ModelType<P, M>,
  view: (model: M) => JSX.Element,
  {
    fallback,
    injector: explicit,
    providers,
  }: Pick<ComponentOptions, 'injector' | 'providers'> & {
    fallback?: string | null | ((props: NoInfer<P>) => JSX.Element);
  } = {},
) {
  function Component(props: P): JSX.Element {
    const injector = explicit ?? useContext(Context);
    if (injector?.destroyed) return null;
    let binding!: ModelScope<P, M>;
    createComputed(() => {
      const next = Object.create(null) as P;
      for (const key of Object.keys(props)) {
        if (key === 'children') {
          // Keep children lazy until the parent provider is active.
          Object.defineProperty(next, key, { get: () => Reflect.get(props, key) });
        } else Reflect.set(next, key, Reflect.get(props, key));
      }
      untrack(() => {
        if (binding) binding.update(next);
        else
          binding = createModel(Model, next, { injector, providers, deferred: true }, 'Solid');
      });
    });
    onCleanup(binding.destroy);
    onMount(() => binding.injector.activate());
    return createComponent(Context.Provider, {
      value: binding.injector,
      get children() {
        return isServer ? renderStatic(() => view(binding.model)) : view(binding.model);
      },
    });
  }
  if (fallback === undefined) return Component;

  return function ClientOnly(props: P): JSX.Element {
    const [ready, mount] = createSignal(false);
    // Keep branches lazy and independently disposable.
    const content = createComponent(Show, {
      keyed: true,
      get when() {
        return ready();
      },
      get fallback() {
        return typeof fallback === 'function' ? createComponent(fallback, props) : fallback;
      },
      get children() {
        return createComponent(Component, props);
      },
    });
    // Let placeholder mount hooks run before this registration.
    onMount(() => mount(true));
    return content;
  };
}
