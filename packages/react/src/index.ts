import { makeAutoObservable, Reaction, untracked, type AnnotationsMap } from '@xmob/core';
import { memo, useRef, useState, useSyncExternalStore } from 'react';
import type { FunctionComponent, ReactNode } from 'react';

let staticRendering = false;

export function enableStaticRendering(enable: boolean): void {
  staticRendering = enable;
}

export function isUsingStaticRendering(): boolean {
  return staticRendering;
}

// React may discard a render without ever calling subscribe.
const abandonedRenders = new FinalizationRegistry<ObserverState>((state) => state.dispose());

class ObserverState {
  reaction?: Reaction;
  private version = Symbol();
  private listener?: () => void;

  constructor(private name: string) {}

  createReaction() {
    const reaction = new Reaction(this.name, () => {
      this.version = Symbol();
      this.listener?.();
    });
    this.reaction = reaction;
    return reaction;
  }

  dispose() {
    this.reaction?.dispose();
    this.reaction = undefined;
  }

  disposeBeforeSubscribe() {
    if (this.listener) return;
    abandonedRenders.unregister(this);
    this.dispose();
  }

  getSnapshot = () => this.version;

  subscribe = (listener: () => void) => {
    abandonedRenders.unregister(this);
    this.listener = listener;
    if (!this.reaction) {
      this.createReaction();
      // A StrictMode subscription replay needs a fresh render to track its reads.
      this.version = Symbol();
    }
    return () => {
      this.listener = undefined;
      this.dispose();
    };
  };
}

const getStaticSnapshot = () => null;
const subscribeStatic = () => () => {};

export function useObserver<T>(render: () => T, name = 'Observer'): T {
  const ref = useRef<ObserverState | null>(null);
  const state = (ref.current ??= new ObserverState(name));
  const snapshot = useSyncExternalStore<symbol | null>(
    staticRendering ? subscribeStatic : state.subscribe,
    staticRendering ? getStaticSnapshot : state.getSnapshot,
    getStaticSnapshot,
  );

  if (snapshot === null) return untracked(render);

  let reaction = state.reaction;
  if (!reaction) {
    reaction = state.createReaction();
    abandonedRenders.register(ref, state, state);
  }

  // Run user code during render so React can handle hooks, errors and suspension.
  try {
    return reaction.track(render) as T;
  } catch (error) {
    state.disposeBeforeSubscribe();
    throw error;
  }
}

export function observer<P extends object>(
  Component: FunctionComponent<P>,
): FunctionComponent<P> {
  const name = Component.displayName || Component.name || 'Observer';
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
}) {
  const view = children ?? render;
  return useObserver(() => view?.() ?? null);
}

export function useLocalObservable<T extends object>(
  initializer: () => T,
  annotations?: AnnotationsMap<T>,
): T {
  return useState(() => makeAutoObservable(initializer(), annotations, { autoBind: true }))[0];
}
