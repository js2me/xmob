import { Reaction } from '@xmob/core';
import { renderStatic } from '@xmob/core/model';
import { useRef, useSyncExternalStore } from 'react';

let staticRendering = false;

export function enableStaticRendering(enable: boolean): void {
  staticRendering = enable;
}

export function isUsingStaticRendering(): boolean {
  return staticRendering;
}

// React may discard a render without ever calling subscribe.
const abandonedRenders = /* @__PURE__ */ new FinalizationRegistry<ObserverState>((state) =>
  state.dispose(),
);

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
    const reaction = this.reaction;
    if (reaction?.capture) {
      const reads = reaction.capture;
      reaction.capture = undefined;
      try {
        reaction.track(() => {
          for (const read of reads) {
            if (read()) this.version = Symbol();
          }
        });
      } catch (error) {
        this.dispose();
        throw error;
      }
    } else if (!reaction) {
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

export function useTrackedRender<T>(render: () => T, name: string, staged = false): T {
  const ref = useRef<ObserverState | null>(null);
  const state = (ref.current ??= new ObserverState(name));
  const snapshot = useSyncExternalStore<symbol | null>(
    staticRendering ? subscribeStatic : state.subscribe,
    staticRendering ? getStaticSnapshot : state.getSnapshot,
    getStaticSnapshot,
  );

  if (snapshot === null) return renderStatic(render);

  let reaction = state.reaction;
  if (!reaction) {
    reaction = state.createReaction();
    if (staged) reaction.capture = [];
    else abandonedRenders.register(ref, state, state);
  } else if (reaction.capture) {
    reaction.capture.length = 0;
  }

  // Run user code during render so React can handle hooks, errors and suspension.
  try {
    return reaction.track(render) as T;
  } catch (error) {
    state.disposeBeforeSubscribe();
    throw error;
  }
}
