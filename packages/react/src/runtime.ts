import { runInAction, type ComponentOptions, type ModelType } from '@xmob/core';
import type { Injector } from '@xmob/core/di';
import { createModel } from '@xmob/core/model';
import {
  createContext,
  createElement,
  memo,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useTrackedRender } from './tracking.js';

const Context = /* @__PURE__ */ createContext<Injector | undefined>(undefined);
const useCommit = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Internal bridge selected by the xmob Vite plugin. */
export function renderComponent<P extends object, M extends object>(
  Model: ModelType<P, M>,
  view: (model: M) => ReactNode,
  options: ComponentOptions = {},
) {
  const View = memo(({ model }: { model: M }) =>
    useTrackedRender(() => view(model), Model.name, true),
  );

  function Component(props: P) {
    const inherited = useContext(Context);
    const parent = options.injector ?? inherited;
    const [generation, setGeneration] = useState(0);
    // Render a detached model immediately, including during SSR and hydration.
    // Only a committed tree may subscribe or become reachable from the parent.
    const scope = useMemo(
      () =>
        parent?.destroyed
          ? undefined
          : createModel(Model, props, { ...options, injector: parent, deferred: true }),
      [Model, parent, generation],
    );

    useCommit(() => {
      if (!scope) return;
      const retry = () => setGeneration((n) => n + 1);
      // React can replay layout effects after a StrictMode or Suspense cleanup.
      if (scope.injector.destroyed) {
        retry();
        return;
      }
      // The host can close its injector without unmounting the React root.
      const unlink = options.injector?.onDestroy(retry);
      return () => {
        unlink?.();
        scope.destroy();
      };
    }, [scope]);

    useCommit(() => {
      scope?.update(props);
    }, [scope, props]);

    // During hydration StrictMode can replay layout effects in a later task.
    // Wait through the passive replay, then activate only the surviving scope.
    useEffect(() => {
      if (!scope) return;
      queueMicrotask(() => {
        try {
          // As in Solid, let all mount writes settle before reactions run.
          runInAction(() => scope.injector.activate());
        } catch (error) {
          // Deliver startup errors to the nearest React error boundary.
          setGeneration(() => {
            throw error;
          });
        }
      });
    }, [scope]);

    if (!scope) return null;
    return createElement(
      Context.Provider,
      { value: scope.injector },
      createElement(View, { model: scope.model }),
    );
  }
  Component.displayName = Model.name;
  if (options.fallback === undefined) return Component;

  // Explicit compatibility option for constructors which require a browser.
  return function ClientOnly(props: P): ReactNode {
    const [ready, mount] = useState(false);
    useCommit(() => mount(true), []);
    return ready ? createElement(Component, props) : (options.fallback as ReactNode);
  };
}
