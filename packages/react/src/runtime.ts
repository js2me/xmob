import {
  runInAction,
  type ModelType,
  type inject,
  type Injector,
  type ComponentOptions,
} from '@xmob/core';
import { createModel, prepareView } from '@xmob/core/model';
import {
  createContext,
  createElement,
  memo,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from 'react';
import { useTrackedRender } from './tracking.js';

const Context = /* @__PURE__ */ createContext<Injector | undefined>(undefined);
const useCommit = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// A replayed layout effect needs a new scope. React 18 can flush a child's
// external-store update before a regular state update during hydration. Use
// the same synchronous priority for the provider and its consumers.
function createRevision() {
  let value = 0;
  let notify: (() => void) | undefined;
  return {
    get: () => value,
    subscribe(listener: () => void) {
      notify = listener;
      return () => {
        notify = undefined;
      };
    },
    retry() {
      value++;
      notify?.();
    },
  };
}

// Wait through Strict Mode's passive replay before starting a surviving view.
function useActivation(
  scope: { activate(): void; release?(): void; readonly needsActivation?: boolean } | undefined,
) {
  const [, update] = useState(0);
  useEffect(() => {
    // Resolving an already active model needs no scheduled work on updates.
    if (!scope || scope.needsActivation === false) return;
    let current = true;
    let started = false;
    queueMicrotask(() => {
      if (!current) return;
      started = true;
      try {
        runInAction(() => scope.activate());
      } catch (error) {
        // Deliver startup errors to the nearest React error boundary.
        update(() => {
          throw error;
        });
      }
    });
    return () => {
      current = false;
      if (started) scope.release?.();
    };
  }, [scope, update]);
}

function useViewInjector() {
  const view = prepareView(useContext(Context));
  useActivation(view);
  return view.inject;
}

/** @internal An explicit observer or model view already tracks its reads. */
export function useInjection<T>(render: (read: typeof inject) => T): T {
  return render(useViewInjector());
}

/** @internal A plain JSX function also needs a staged React subscription. */
export function useInjectedObserver<T>(render: (read: typeof inject) => T): T {
  const read = useViewInjector();
  return useTrackedRender(() => render(read), 'Observer', true);
}

/** Internal bridge selected by the xmob Vite plugin. */
export function renderComponent<P extends object, M extends object>(
  Model: ModelType<P, M>,
  view: (model: M) => ReactNode,
  {
    fallback,
    injector: explicit,
    providers,
  }: Pick<ComponentOptions, 'injector' | 'providers'> & {
    fallback?: ReactNode | ComponentType<NoInfer<P>>;
  } = {},
) {
  const View = memo(({ model }: { model: M }) =>
    useTrackedRender(() => view(model), Model.name, true),
  );

  function Component(props: P) {
    const inherited = useContext(Context);
    const parent = explicit ?? inherited;
    const [revision] = useState(createRevision);
    const generation = useSyncExternalStore(revision.subscribe, revision.get, revision.get);
    // Render a detached model immediately, including during SSR and hydration.
    // Only a committed tree may subscribe or become reachable from the parent.
    const scope = useMemo(
      () =>
        parent?.destroyed
          ? undefined
          : createModel(Model, props, { injector: parent, providers, deferred: true }, 'React'),
      [Model, parent, generation],
    );

    useCommit(() => {
      if (!scope) return;
      // React can replay layout effects after a StrictMode or Suspense cleanup.
      if (scope.injector.destroyed) {
        revision.retry();
        return;
      }
      // The host can close its injector without unmounting the React root.
      const unlink = explicit?.onDestroy(revision.retry);
      return () => {
        unlink?.();
        scope.destroy();
      };
    }, [scope, revision]);

    useCommit(() => {
      scope?.update(props);
    }, [scope, props]);

    useActivation(scope?.injector);

    if (!scope) return null;
    return createElement(
      Context.Provider,
      { value: scope.injector },
      createElement(View, { model: scope.model }),
    );
  }
  Component.displayName = Model.name;
  if (fallback === undefined) return Component;

  // Render component references through React so hooks and refs work normally.
  // memo, forwardRef and lazy return objects, distinct from ready-made elements.
  const tag = (fallback as { $$typeof?: symbol } | null)?.$$typeof;
  const isComponent =
    typeof fallback === 'function' ||
    tag === Symbol.for('react.memo') ||
    tag === Symbol.for('react.forward_ref') ||
    tag === Symbol.for('react.lazy');
  return function ClientOnly(props: P): ReactNode {
    const [ready, mount] = useState(false);
    useCommit(() => mount(true), []);
    if (ready) return createElement(Component, props);
    return isComponent
      ? createElement(fallback as ComponentType<P>, props)
      : (fallback as ReactNode);
  };
}
