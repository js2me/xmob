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

// Replayed layout effects need a fresh scope. React 18 hydration can flush child
// external-store updates first, so keep provider and consumers at the same sync priority.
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

// Defer startup until after Strict Mode's passive replay.
function useActivation(
  scope: { activate(): void; release?(): void; readonly needsActivation?: boolean } | undefined,
) {
  const [, update] = useState(0);
  useEffect(() => {
    if (!scope || scope.needsActivation === false) return;
    let current = true;
    let started = false;
    queueMicrotask(() => {
      if (!current) return;
      started = true;
      try {
        runInAction(() => scope.activate());
      } catch (error) {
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

/** @internal An explicit observer or model view already tracks its reads.
 * [**documentation**](https://js2me.github.io/xmob/api/observer.html#react)
 */
export function useInjection<T>(render: (read: typeof inject) => T): T {
  return render(useViewInjector());
}

/** @internal A plain JSX function also needs a staged React subscription.
 * [**documentation**](https://js2me.github.io/xmob/api/observer.html#react)
 */
export function useInjectedObserver<T>(render: (read: typeof inject) => T): T {
  const read = useViewInjector();
  return useTrackedRender(() => render(read), 'Observer', true);
}

/** Internal bridge selected by the xmob Vite plugin.
 * [**documentation**](https://js2me.github.io/xmob/api/component.html#parameters-and-result)
 */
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
    // Prepare detached models during SSR/hydration; attach and subscribe only at commit.
    const scope = useMemo(
      () =>
        parent?.destroyed
          ? undefined
          : createModel(Model, props, { injector: parent, providers, deferred: true }, 'React'),
      [Model, parent, generation],
    );

    useCommit(() => {
      if (!scope) return;
      // Reuse only live scopes after StrictMode/Suspense replay.
      if (scope.injector.destroyed) {
        revision.retry();
        return;
      }
      // Host injector destruction can precede React unmount.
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

  // Render memo/forwardRef/lazy references through React; distinguish actual elements.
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
