import { AtomKey, GraphKey, ReactionKey, fail, state } from './shared.js';
import {
  AtomKind,
  atomKind,
  dispatchListener,
  isAtom,
  Reaction,
  transaction,
  untracked,
  type Atom,
  type Lambda,
  type IReactionDisposer,
} from './graph.js';
import type { IComputedValue } from './computed.js';

type Listener<T> = (value: T) => void;

interface Listeners<T> extends Map<Lambda, Listener<T>> {
  [AtomKey.Notify]: Lambda;
  tracker: Reaction;
  version: number;
  only?: Listener<T>;
}

// Keep one edge per source. The group must not retain the first subscriber.
function createListeners<T>(source: Atom, get: () => T) {
  const listeners = new Map() as Listeners<T>;
  const send = (value: T) => {
    listeners.version = source.version;
    const only = listeners.only;
    if (only) return only(value);

    let rethrow: Lambda | undefined;
    for (const fn of listeners.values()) {
      try {
        fn(value);
      } catch (error) {
        rethrow ??= () => {
          throw error;
        };
      }
    }
    rethrow?.();
  };

  // With no other readers, a standalone write has no other paths to invalidate.
  // Keep a batch around callbacks so nested writes run in the next round.
  const deliver = () => send(get());
  listeners[AtomKey.Notify] = () => {
    if (state[GraphKey.Batch] || source[AtomKey.Readers]!.size > 1) source[AtomKey.Notify]();
    else dispatchListener(deliver);
  };
  const tracker = (listeners.tracker = new Reaction('', () => send(tracker.track(get)!)));
  return listeners;
}

/** Subscribe to the current value and subsequent versions of a box or computed.
 * Reads in the listener do not add dependencies. Call the returned disposer to stop.
 * [**documentation**](https://js2me.github.io/xmob/api/autorun.html#subscribe)
 */
export function subscribe<T>(
  source: IComputedValue<T>,
  listener: Listener<T>,
): IReactionDisposer {
  if (!isAtom(source) || source[atomKind] === AtomKind.Atom) fail(5);
  const get = source.get as () => T;
  const listeners = (source[AtomKey.Listeners] ??= createListeners(
    source,
    get,
  )) as Listeners<T>;
  const stop = () => {
    if (!listeners.delete(stop)) return;
    listeners.only = listeners.size === 1 ? listeners.values().next().value : undefined;
    if (!listeners.size) {
      source[AtomKey.Listeners] = undefined;
      listeners.tracker.dispose();
    }
  };
  stop[Symbol.dispose] = stop;

  // Reserve the position before the initial read. A hook or listener may
  // subscribe again, write to the same box, or throw during initialization.
  let joining = !!state[GraphKey.Batch];
  listeners.set(stop, () => {});
  try {
    transaction(() => {
      let value: T;
      if (listeners.size > 1) value = untracked(get);
      else {
        const tracker = listeners.tracker;
        try {
          value = tracker.track(get)!;
        } finally {
          // A first-observation hook can subscribe before the edge exists.
          // Recheck these listeners at commit, even if the hook threw.
          if (listeners.size > 1) {
            if (!source[AtomKey.Live]) {
              // The nested subscription succeeded. Finish activation without
              // invoking the failed hook twice. It may stop before commit.
              source[AtomKey.Live] = true;
              state[GraphKey.Batch]!.push(source);
              source[AtomKey.Refresh]?.(true);
            }
            joining = tracker[ReactionKey.Dirty] = tracker.stale = true;
            state[GraphKey.Queue].push(tracker);
          }
        }
      }
      const initial = source.version;
      untracked(() => listener(value));
      // Only a subscriber joining an open batch can encounter the same
      // publication twice, including during live iteration of this Map.
      const receive: Listener<T> = joining
        ? (next) => {
            if (listeners.version > initial) listener(next);
          }
        : listener;
      listeners.set(stop, receive);
      listeners.only = listeners.size === 1 ? receive : undefined;
    });
    return stop;
  } catch (error) {
    stop();
    throw error;
  }
}
