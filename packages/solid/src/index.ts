import { Reaction, autorun, untracked } from '@xmob/core';
import { renderStatic } from '@xmob/core/model';
import {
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

// Solid installs external sources permanently. Reuse one per Solid runtime across HMR
// and independently loaded modules, even when each bundles its own adapter.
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
  enableExternalSource((fn, trigger) => {
    let reaction: Reaction | undefined;
    return {
      track(previous) {
        if (!bridge.enabled) return fn(previous);
        if (!reaction || reaction.disposed) reaction = new Reaction('Solid', trigger);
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

/** @deprecated With `xmob()`, read observables directly in JSX or in Solid's `createMemo`. */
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
