import { makeAutoObservable, type AnnotationsMap } from '@xmob/core';
import { forwardRef, memo, useState } from 'react';
import type {
  ForwardRefRenderFunction,
  FunctionComponent,
  NamedExoticComponent,
  PropsWithoutRef,
  ReactNode,
} from 'react';

import { useTrackedRender } from './tracking.js';

export { enableStaticRendering, isUsingStaticRendering } from './tracking.js';

export function useObserver<T>(render: () => T, name = 'Observer'): T {
  return useTrackedRender(render, name);
}

// Keep React's own memo and forwardRef fields on the wrapper.
const reactStatics = {
  $$typeof: true,
  render: true,
  compare: true,
  type: true,
  displayName: true,
};

function copyStatics<T extends object>(source: object, target: T): T {
  for (const key of Object.keys(source)) {
    if (!Object.hasOwn(reactStatics, key)) {
      Object.defineProperty(target, key, Object.getOwnPropertyDescriptor(source, key)!);
    }
  }
  return target;
}

// React 18's FunctionComponent and forwardRef both include defaultProps?: Partial<P>.
// JSX makes every key in defaultProps optional, so keep only the defaults actually declared.
type React18Component<P, D> = NamedExoticComponent<P> &
  Omit<FunctionComponent<P>, 'defaultProps'> & {
    defaultProps: { [K in keyof D as {} extends Pick<D, K> ? never : K]: D[K] };
  };

// React 19 no longer supplies defaultProps for function components.
type ObserverComponent<P, C> = 'defaultProps' extends keyof FunctionComponent
  ? C extends { defaultProps: infer D }
    ? React18Component<P, D>
    : FunctionComponent<P>
  : FunctionComponent<P>;

export function observer<P extends object, C extends object = object>(
  Component: FunctionComponent<P> & C,
): ObserverComponent<P, C> & Omit<C, keyof typeof reactStatics | 'defaultProps' | symbol>;
export function observer<P extends object>(Component: FunctionComponent<P>) {
  const name = Component.displayName || Component.name || 'Observer';
  const { $$typeof, render } = Component as {
    $$typeof?: symbol;
    render?: ForwardRefRenderFunction<unknown, PropsWithoutRef<P>>;
  };
  if ($$typeof === Symbol.for('react.forward_ref') && render) {
    const Forwarded = forwardRef<unknown, P>((props, ref) =>
      useObserver(() => render(props, ref), name),
    );
    Forwarded.displayName = Component.displayName ?? render.name;
    return copyStatics(Component, memo(Forwarded));
  }

  function Observed(props: P) {
    return useObserver(() => Component(props), name);
  }
  Observed.displayName = name;
  return copyStatics(Component, memo(Observed));
}

export function Observer({
  children,
  render,
}: {
  children?: () => ReactNode;
  render?: () => ReactNode;
}): ReactNode {
  const view = children ?? render;
  return useObserver(() => view?.() ?? null);
}

export function useLocalObservable<T extends object>(
  initializer: () => T,
  annotations?: AnnotationsMap<T>,
): T {
  return useState(() => makeAutoObservable(initializer(), annotations, { autoBind: true }))[0];
}
