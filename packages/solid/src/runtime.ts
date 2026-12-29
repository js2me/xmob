import type { ComponentOptions, ModelType, inject, Injector } from '@xmob/core';
import { createModel, prepareView, renderStatic, type ModelScope } from '@xmob/core/model';
import { isServer } from 'solid-js/web';
import {
  createComponent,
  createComputed,
  createContext,
  onCleanup,
  onMount,
  untrack,
  useContext,
  type JSX,
} from 'solid-js';

const Context = /* @__PURE__ */ createContext<Injector>();

/** @internal Capture the owner once, including for lazy JSX expressions. */
export function useInjection<T>(render: (read: typeof inject) => T): T {
  const view = prepareView(useContext(Context), onCleanup);
  onMount(view.activate);
  return isServer ? renderStatic(() => render(view.inject)) : render(view.inject);
}

/** Internal bridge selected by the xmob Vite plugin. */
export function renderComponent<P extends object, M extends object>(
  Model: ModelType<P, M>,
  view: (model: M) => JSX.Element,
  options: ComponentOptions = {},
) {
  return function Component(props: P): JSX.Element {
    const injector = options.injector ?? useContext(Context);
    if (injector?.destroyed) return null;
    let binding!: ModelScope<P, M>;
    createComputed(() => {
      const next = Object.create(null) as P;
      for (const key of Object.keys(props)) {
        if (key === 'children') {
          // Creating JSX children here would run them outside their parent provider.
          Object.defineProperty(next, key, { get: () => Reflect.get(props, key) });
        } else Reflect.set(next, key, Reflect.get(props, key));
      }
      untrack(() => {
        if (binding) binding.update(next);
        else
          binding = createModel(Model, next, { ...options, injector, deferred: true }, 'Solid');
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
  };
}
