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

// Discarded renders may never subscribe.
const abandonedRenders = /* @__PURE__ */ new FinalizationRegistry<ObserverState>((state) =>
  state.dispose(),
);

// A model revision uses the same external-store state without a reader.
export class ObserverState {
  reaction?: Reaction;
  private version: object = {};
  private listener?: () => void;

  // A tuple distinguishes an observer from a revision-only state even if
  // the model name is empty or absent at runtime.
  constructor(private name?: [string]) {}

  retry = () => {
    this.version = {};
    this.listener?.();
  };

  createReaction() {
    return (this.reaction = new Reaction(this.name![0], this.retry));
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
    if (this.name) {
      abandonedRenders.unregister(this);
      this.listener = listener;
      const reaction = this.reaction;
      if (reaction?.capture) {
        const reads = reaction.capture;
        reaction.capture = undefined;
        try {
          reaction.track(() => {
            for (const read of reads) {
              if (read()) this.version = {};
            }
          });
        } catch (error) {
          this.dispose();
          throw error;
        }
      } else if (!reaction) {
        this.createReaction();
        // Track a fresh render on StrictMode subscription replay.
        this.version = {};
      }
    } else this.listener = listener;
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
  const state = (ref.current ??= new ObserverState([name]));
  const snapshot = useSyncExternalStore<object | null>(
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

  // Run during React render to preserve hooks and suspension.
  try {
    return reaction.track(render) as T;
  } catch (error) {
    state.disposeBeforeSubscribe();
    throw error;
  }
}
