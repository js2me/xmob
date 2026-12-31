import { Reaction, autorun, untracked } from '@xmob/core';
import { createBatchScheduler } from '@xmob/core/internal';
import { renderStatic } from '@xmob/core/model';
import {
  batch,
  createSignal,
  enableExternalSource,
  onCleanup,
  untrack,
  type Accessor,
} from 'solid-js';
import { isServer } from 'solid-js/web';

interface Tracking {
  enabled: boolean;
  reactions: Set<Reaction>;
}

// Reuse Solid's permanent external source per runtime across HMR and bundled adapters.
const key = Symbol.for('@xmob/solid/v1');
const bridges: WeakMap<typeof enableExternalSource, Tracking> = ((globalThis as any)[key] ??=
  new WeakMap());

export function enableObservableTracking(): void {
  if (isServer) return;
  const existing = bridges.get(enableExternalSource);
  if (existing) {
    existing.enabled = true;
    return;
  }
  const bridge: Tracking = { enabled: true, reactions: new Set() };
  bridges.set(enableExternalSource, bridge);

  // Flush Solid invalidations after xmob reaction rounds to avoid running children before
  // owners.
  const pending = new Map<Reaction, () => void>();
  const schedule = createBatchScheduler(() => {
    batch(() => {
      try {
        pending.forEach((trigger, reaction) => {
          // A signal can force a read before the batch flush.
          if (!reaction.disposed && reaction.stale) trigger();
        });
      } finally {
        pending.clear();
      }
    });
  });

  enableExternalSource((fn, trigger) => {
    let reaction: Reaction | undefined;
    return {
      track(previous) {
        if (!bridge.enabled) return fn(previous);
        if (!reaction || reaction.disposed) {
          const reader = new Reaction('Solid', () => {
            pending.set(reader, trigger);
            schedule();
          });
          reaction = reader;
        }
        const current = reaction;
        try {
          return current.track(() => fn(previous));
        } finally {
          if (current.sources.size && !current.disposed) bridge.reactions.add(current);
          else bridge.reactions.delete(current);
        }
      },
      dispose() {
        if (reaction) {
          bridge.reactions.delete(reaction);
          reaction.dispose();
        }
      },
    };
  }, untracked);
}

export function disableObservableTracking(): void {
  const bridge = bridges.get(enableExternalSource);
  if (!bridge) return;
  bridge.enabled = false;
  for (const reaction of bridge.reactions) reaction.dispose();
  bridge.reactions.clear();
}

/** @deprecated With `xmob()`, read observables directly in JSX or in Solid's `createMemo`.
 * [**documentation**](https://js2me.github.io/xmob/api.html#react-and-solid-adapters)
 */
export function obs<T>(read: () => T): Accessor<T> {
  if (isServer) {
    const value = renderStatic(read);
    return () => value;
  }
  const [value, set] = createSignal<T>(undefined as T, { equals: false });
  const dispose = untrack(() =>
    autorun(() => {
      const next = read();
      set(() => next);
    }),
  );
  onCleanup(dispose);
  return value;
}
