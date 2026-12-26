import { makeAutoObservable, type AnnotationsMap } from '@xmob/core';
import { forwardRef, memo, useState } from 'react';
import type {
  ForwardRefRenderFunction,
  FunctionComponent,
  PropsWithoutRef,
  ReactNode,
} from 'react';

import { useTrackedRender } from './tracking.js';

export { enableStaticRendering, isUsingStaticRendering } from './tracking.js';

export function useObserver<T>(render: () => T, name = 'Observer'): T {
  return useTrackedRender(render, name);
}

export function observer<P extends object>(
  Component: FunctionComponent<P>,
): FunctionComponent<P>;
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
    return memo(Forwarded);
  }

  function Observed(props: P) {
    return useObserver(() => Component(props), name);
  }
  Observed.displayName = name;
  return memo(Observed);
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
