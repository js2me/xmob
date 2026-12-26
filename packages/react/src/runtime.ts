import type { ComponentOptions, ModelType } from '@xmob/core';
import type { Injector } from '@xmob/core/di';
import { createModel, type ModelScope } from '@xmob/core/model';
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { observer } from './index.js';

const Context = /* @__PURE__ */ createContext<Injector | undefined>(undefined);
const useCommit = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Internal bridge selected by the xmob Vite plugin. */
export function renderComponent<P extends object, M extends object>(
  Model: ModelType<P, M>,
  view: (model: M) => ReactNode,
  options: ComponentOptions = {},
) {
  const View = observer(({ model }: { model: M }) => view(model));

  function Component(props: P) {
    const inherited = useContext(Context);
    const parent = options.injector ?? inherited;
    const [binding, setBinding] = useState<ModelScope<P, M>>();

    // A discarded render must not start services or join its parent's lifetime.
    useCommit(() => {
      // Fast Refresh may replay a child's layout effect before its parent remounts.
      if (parent?.destroyed) return;
      const scope = createModel(Model, props, { ...options, injector: parent });
      setBinding(scope);
      return scope.destroy;
    }, [parent]);

    const current =
      binding && binding.injector.parent === parent && !binding.injector.destroyed
        ? binding
        : undefined;
    useCommit(() => {
      current?.update(props);
    }, [current, props]);

    if (!current) return (options.fallback ?? null) as ReactNode;
    return createElement(
      Context.Provider,
      { value: current.injector },
      createElement(View, { model: current.model }),
    );
  }
  Component.displayName = Model.name;
  return Component;
}
