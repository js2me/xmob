import { createInjector, type Injector, type Provider, type Token } from '@xmob/core/di';
import { signal, type Signal, type WritableSignal } from '@xmob/core/signals';
import {
  createContext,
  createComponent,
  createComputed,
  onCleanup,
  useContext,
  type JSX,
  type Accessor,
} from 'solid-js';

const Context = createContext<Injector>();

export type InjectorProviderProps = { children?: JSX.Element } & (
  | { injector: Injector; providers?: never }
  | { injector?: never; providers: readonly Provider[] }
);

export function InjectorProvider(props: InjectorProviderProps): JSX.Element {
  const scope = props.injector ?? createInjector(props.providers, useContext(Context));
  if (!props.injector) onCleanup(() => scope.destroy());
  return createComponent(Context.Provider, {
    value: scope,
    get children() {
      return props.children;
    },
  });
}

export function useInjector(): Injector {
  const injector = useContext(Context);
  if (!injector) throw new Error('Missing InjectorProvider');
  return injector;
}

export function useInject<T>(token: Token<T>): T {
  return useInjector().get(token);
}

/** Synchronize a Solid prop with an injected model without replacing the model. */
export function createInput<T>(read: Accessor<T>): Signal<T> {
  let state!: WritableSignal<T>;
  createComputed(() => {
    const next = read();
    if (state) state.set(next);
    else state = signal(next);
  });
  return state.asReadonly();
}
