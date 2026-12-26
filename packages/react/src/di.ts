import { createInjector, type Injector, type Token, type Provider } from '@xmob/core/di';
import { signal, type Signal } from '@xmob/core/signals';
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';

const Context = createContext<Injector | undefined>(undefined);
const useCommit = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export type InjectorProviderProps = { children?: ReactNode; fallback?: ReactNode } & (
  | { injector: Injector; providers?: never }
  | { injector?: never; providers: readonly Provider[] }
);

export function InjectorProvider({
  children,
  fallback,
  injector,
  providers,
}: InjectorProviderProps): ReactNode {
  const parent = useContext(Context);
  const [owned, setOwned] = useState<Injector>();

  // Defer creation until commit so discarded renders never register children or start services.
  // Providers are scoped to this mount. Change the component key to replace the scope.
  useCommit(() => {
    if (injector) return;
    const child = createInjector(providers, parent);
    setOwned(child);
    return () => child.destroy();
  }, [parent, injector]);

  const value = injector ?? (owned?.parent === parent && !owned?.destroyed ? owned : undefined);
  return value ? createElement(Context.Provider, { value }, children) : (fallback ?? null);
}

export function useInjector(): Injector {
  const injector = useContext(Context);
  if (!injector) throw new Error('Missing InjectorProvider');
  return injector;
}

export function useInject<T>(token: Token<T>): T {
  return useInjector().get(token);
}

/** A stable read-only signal for props consumed by injected services. */
export function useInput<T>(value: T): Signal<T> {
  const [state] = useState(() => signal(value));
  useCommit(() => state.set(value), [state, value]);
  return state.asReadonly();
}
