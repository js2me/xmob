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

// Discarded renders may never subscribe. Hold the disposer, not the render.
const abandonedRenders = /* @__PURE__ */ new FinalizationRegistry<() => void>((dispose) =>
  dispose(),
);

// A model uses the same revision store without a tracked render.
export function createObserver(name?: string) {
  let reaction: Reaction | undefined;
  let listener: (() => void) | undefined;
  let revision = {};

  function retry() {
    revision = {};
    listener?.();
  }

  function dispose() {
    reaction?.dispose();
    reaction = undefined;
  }

  function create() {
    return new Reaction(name!, retry);
  }

  return {
    retry,
    getSnapshot: () => revision,
    subscribe(notify: () => void) {
      listener = notify;
      if (name !== undefined) {
        abandonedRenders.unregister(dispose);
        if (reaction?.capture) {
          const reads = reaction.capture;
          reaction.capture = undefined;
          try {
            reaction.track(() => {
              for (const read of reads) {
                if (read()) revision = {};
              }
            });
          } catch (error) {
            dispose();
            throw error;
          }
        } else if (!reaction) {
          reaction = create();
          // Track a fresh render on StrictMode subscription replay.
          revision = {};
        }
      }
      return () => {
        listener = undefined;
        dispose();
      };
    },
    track<T>(ref: object, render: () => T, staged: boolean): T {
      if (!reaction) {
        reaction = create();
        if (staged) reaction.capture = [];
        else abandonedRenders.register(ref, dispose, dispose);
      } else if (reaction.capture) {
        reaction.capture.length = 0;
      }

      // Run during React render to preserve hooks and suspension.
      try {
        return reaction.track(render) as T;
      } catch (error) {
        if (!listener) {
          abandonedRenders.unregister(dispose);
          dispose();
        }
        throw error;
      }
    },
  };
}

const getStaticSnapshot = () => null;
const subscribeStatic = () => () => {};

export function useTrackedRender<T>(render: () => T, name: string, staged = false): T {
  const ref = useRef<ReturnType<typeof createObserver> | null>(null);
  const state = (ref.current ??= createObserver(name ?? ''));
  const snapshot = useSyncExternalStore<object | null>(
    staticRendering ? subscribeStatic : state.subscribe,
    staticRendering ? getStaticSnapshot : state.getSnapshot,
    getStaticSnapshot,
  );
  return snapshot === null ? renderStatic(render) : state.track(ref, render, staged);
}
