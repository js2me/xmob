/// <reference lib="esnext.disposable" preserve="true" />

import {
  isFunction,
  $mobx as atomKind,
  AtomKey,
  DEV,
  fail,
  GraphKey,
  LinkKey,
  ReactionKey,
  state,
  hasOwn,
} from './shared.js';

export { atomKind, state };

export type Lambda = () => void;
export type IEqualsComparer<T> = (a: T, b: T) => boolean;
export interface IAtom {
  reportObserved(): boolean;
  reportChanged(): void;
}
export interface IReactionPublic {
  dispose(): void;
}
export type IReactionDisposer = Lambda & Disposable;

export const configure: (options: { enforceActions?: typeof state.enforceActions }) => void =
  DEV
    ? (options) => {
        if (options.enforceActions) state.enforceActions = options.enforceActions;
      }
    : () => {};

export const runInAction = <T>(fn: () => T): T =>
  transaction(() => {
    state[GraphKey.Actions]++;
    try {
      return withObserver(fn);
    } finally {
      state[GraphKey.Actions]--;
    }
  });

export const untracked = <T>(fn: () => T): T => withObserver(fn);
function withObserver<T>(
  fn: () => T,
  observer?: Reaction,
  capture?: true | Reaction['capture'],
) {
  const previous = state[GraphKey.Active];
  // Preserve the enclosing speculative render across nested trackers and untracked reads.
  const staged = state[GraphKey.Capturing];
  state[GraphKey.Active] = observer;
  state[GraphKey.Capturing] ||= capture;
  try {
    return fn();
  } finally {
    state[GraphKey.Active] = previous;
    state[GraphKey.Capturing] = staged;
  }
}

// Only the outer transaction owns cleanup, including reads from other bundles.
const pending: Atom[] = [];
export const transaction = <T>(fn: () => T, context?: unknown): T => {
  if (state[GraphKey.Batch]) return fn.call(context);
  state[GraphKey.Batch] = pending;
  try {
    return fn.call(context);
  } finally {
    // A standalone check may have skipped notification altogether.
    state[GraphKey.Checking] = undefined;
    finish();
  }
};

/**
 * @internal Share computed results during one static render or model preparation.
 * No commit will replay these reads, so skip both subscriptions and snapshots.
 * [**documentation**](https://js2me.github.io/xmob/api/create-model.html#parameters)
 */
export const renderStatic = <T>(render: () => T): T =>
  transaction(() => withObserver(render, undefined, true));

export function equals<T>(a: T, b: T, compare?: IEqualsComparer<T>) {
  return compare ? untracked(() => compare(a, b)) : Object.is(a, b);
}

// Use the shared symbol, not instanceof, across bundles.
export const isAtom = (value: unknown): value is Atom & { get?: () => unknown } =>
  value != null && hasOwn(value, atomKind);

// An atom indexes its readers by reaction. Each reaction keeps a dense list of
// the same edges, so reordering dependencies never creates a second subscription.
interface Link {
  [LinkKey.Source]: Atom;
  [LinkKey.Target]: Reaction;
  [LinkKey.Version]: number;
  [LinkKey.Seen]: number;
}

function refresh(atom: Atom, observe?: boolean) {
  // Subscription hooks can change the value; check the version afterwards.
  const start = !atom[AtomKey.Live] && observe;
  if (start) {
    atom[AtomKey.Observed]?.forEach(untracked);
    atom[AtomKey.Live] = true;
  }
  atom[AtomKey.Refresh]?.(start);
  return atom.version;
}

export class Reaction implements IReactionPublic {
  declare [ReactionKey.View]?: Lambda;
  readonly sources: Link[] = [];

  // undefined until a direct write, true on invalidation, false while tracking.
  // A write during a read needs a version check after that read finishes.
  declare [ReactionKey.Dirty]?: boolean;
  stale = false;
  disposed = false;
  [ReactionKey.Output]?: Atom;
  // Capture speculative reads without subscribing until replay.
  declare capture?: Array<() => boolean>;

  declare readonly name: string;
  #onError?: (error: any, reaction: Reaction) => void;
  #invalidate: Lambda;
  constructor(
    name: string,
    invalidate: Lambda,
    onError?: (error: any, reaction: Reaction) => void,
  ) {
    this.name = name;
    this.#invalidate = invalidate;
    this.#onError = onError;
  }

  // Dirty computed values may still compare equal.
  changed(observe?: boolean) {
    if (!observe && this[ReactionKey.Dirty]) return true;
    this.stale = false;
    for (const link of this.sources) {
      if (refresh(link[LinkKey.Source], observe) !== link[LinkKey.Version]) return true;
    }
    return false;
  }

  runReaction_() {
    if (this.disposed || !this.stale || !this.changed()) return;
    if (DEV ? process.env.NODE_ENV !== 'production' : false)
      state.devtools?.trace('reaction', this.name || 'Reaction', this);
    this.stale = true;
    if (this[ReactionKey.View]) {
      this.track(this[ReactionKey.View]);
      if (DEV ? process.env.NODE_ENV !== 'production' : false) state.devtools?.effect?.(this);
    } else this.#invalidate();
  }

  // A current reaction will check the output during this write. A stale
  // reader may be waiting for a scheduler, and a computed reader may have
  // no subscribers. Use the cached reader to avoid scanning the whole set.
  [ReactionKey.Unchanged](output: Atom) {
    const reader = output[AtomKey.Cursor]?.[LinkKey.Target];
    return (
      reader &&
      !reader.stale &&
      !reader[ReactionKey.Output] &&
      // An observation hook can write or start another reaction during refresh.
      // Give the existing subscribers their place in the queue first.
      output.version === refresh((state[GraphKey.Checking] = output))
    );
  }

  track<T>(fn: () => T): T | undefined {
    if (this.disposed) return;
    // Bind only for standalone calls. Capturing fn and this in a closure here
    // can allocate a context even when a transaction is already active.
    if (!state[GraphKey.Batch]) return transaction((this.track<T>).bind(this, fn));
    this[ReactionKey.Dirty] = this.stale = false;
    // Prime the first input once per run. Readers of the same source alternate
    // on its cached link, while unrelated inputs retain their own caches.
    const first = this.sources[0];
    if (first) first[LinkKey.Source][AtomKey.Cursor] = first;

    try {
      return withObserver(fn, this, this.capture);
    } catch (error) {
      if (!this.#onError) throw error;
      // Keep the error handler's closure local to the catch block.
      const reader = this;
      untracked(() => reader.#onError!(error, reader));
    } finally {
      state[GraphKey.LastWrite] = this[ReactionKey.Dirty] = undefined;
      this.#sweep(this.disposed);
    }
  }

  // Each read updates Seen. Keep the last version, compact the retained links
  // in place and release a source only after its last reader has gone.
  #sweep(clear = true) {
    const edges = this.sources;
    let count = 0;
    for (const link of edges) {
      const atom = link[LinkKey.Source];
      if (clear || link[LinkKey.Seen] < 0) {
        if (atom[AtomKey.Readers]!.size > 1) atom[AtomKey.Readers]!.delete(this);
        else {
          atom[AtomKey.Readers] = undefined;
          state[GraphKey.Batch]!.push(atom);
        }
        atom[AtomKey.Cursor] = undefined;
      } else {
        // Nested readers commit first, even if the outer read started earlier.
        // Subscribers run in commit order and may dispose one another.
        if (link[LinkKey.Version] < 0 && atom[AtomKey.Readers]!.size > 1) {
          atom[AtomKey.Readers]!.delete(this);
          atom[AtomKey.Readers]!.set(this, link);
        }
        link[LinkKey.Version] = link[LinkKey.Seen];
        link[LinkKey.Seen] = -1;
        edges[count++] = link;
      }
    }
    if (count < edges.length) edges.length = count;
  }

  detach() {
    transaction(this.#sweep, this);
  }

  dispose() {
    this.disposed = true;
    this.detach();
  }

  [Symbol.dispose]() {
    this.dispose();
  }
}

export interface KeyedAtom extends Atom {
  reportObserved(fields?: Map<any, Atom>, key?: unknown): boolean;
}

export const enum AtomKind {
  Atom = 1,
  Box,
  Computed,
}

export class Atom implements IAtom {
  // Initialize the shared graph fields together. Only boxes and computed
  // values need get and set, which their factories install in the same order.
  [AtomKey.Readers]?: Map<Reaction, Link>;
  [AtomKey.Cursor]?: Link;
  declare readonly [atomKind]: AtomKind;
  constructor(kind = AtomKind.Atom) {
    this[atomKind] = kind;
  }
  version = 0;
  declare get?: () => unknown;
  declare set?: (next: any) => void;
  declare [AtomKey.Observed]?: Set<Lambda>;
  declare [AtomKey.Unobserved]?: Set<Lambda>;
  // Temporary links invalidate caches but do not start external resources.
  [AtomKey.Live]?: boolean;
  [AtomKey.Refresh]?: (observe?: boolean) => unknown;
  // Reserve this slot so installing computed cleanup keeps the same shape as a box.
  [AtomKey.Release]?: Lambda;

  [AtomKey.Read](reader = state[GraphKey.Active]) {
    if (reader) {
      const link = this[AtomKey.Cursor];
      if (link?.[LinkKey.Target] === reader && this[AtomKey.Live] && !reader.capture)
        link[LinkKey.Seen] = this.version;
      else this.reportObserved();
    }
  }
  reportObserved(): boolean;
  reportObserved(this: KeyedAtom, fields?: Map<any, Atom>, key?: unknown): boolean {
    const observer = state[GraphKey.Active];
    if (!observer || observer.disposed) return false;
    if (observer.capture) {
      // Compare computed results across commit; compare versions for other atoms.
      const read = this[AtomKey.Refresh] ?? (() => this.version);
      const snapshot = read();
      observer.capture.push(
        () => this.reportObserved(fields, key) && !Object.is(read(), snapshot),
      );
      return true;
    }

    if (fields) {
      let atom = fields.get(key);
      if (!atom) {
        fields.set(key, (atom = new Atom()));
        atom[AtomKey.Release] = () => atom === fields.get(key) && fields.delete(key);
      }
      atom[AtomKey.Read]();
      return true;
    }
    // Temporary computed links track versions without starting external subscriptions.
    refresh(
      this,
      !observer[ReactionKey.Output]?.[AtomKey.Release] ||
        observer[ReactionKey.Output][AtomKey.Live],
    );
    const readers = (this[AtomKey.Readers] ??= new Map());
    // Ignore writes through an uncommitted edge until the first track returns.
    let link = readers.get(observer);
    if (!link) {
      link = {
        [LinkKey.Target]: observer,
        [LinkKey.Source]: this,
        [LinkKey.Version]: -1,
        [LinkKey.Seen]: 0,
      };
      readers.set(observer, link);
      observer.sources.push(link);
    }
    link[LinkKey.Seen] = this.version;
    this[AtomKey.Cursor] = link;
    return !!this[AtomKey.Live];
  }

  [AtomKey.Notify](isolated?: boolean): void {
    state[GraphKey.Checking] = undefined;
    if (this[AtomKey.Readers]) {
      // The link already points to its reader. Iterating values avoids a
      // temporary [reader, link] pair for each subscriber on every write.
      for (const link of this[AtomKey.Readers].values()) {
        const r = link[LinkKey.Target];
        if (link[LinkKey.Version] >= 0) {
          // A published computed version is as decisive as a direct write.
          // During tracking the last read still decides which version was seen.
          if (link[LinkKey.Version] !== this.version) r[ReactionKey.Dirty] ??= true;
          if (!r.stale) {
            r.stale = true;
            const output = r[ReactionKey.Output];
            if (output) {
              // Fall back to normal propagation for trackers from older bundles.
              if (!(isolated && r[ReactionKey.Unchanged]?.(output))) output[AtomKey.Notify]();
            } else state[GraphKey.Queue].push(r);
          }
        }
        // An early refresh can attach new readers during live Map iteration.
        if (isolated) return;
      }
    }
  }

  reportChanged() {
    if (DEV ? process.env.NODE_ENV !== 'production' : false) {
      state.devtools?.trace(
        'write',
        'Observable',
        this,
        undefined,
        this[AtomKey.Readers]?.size ?? 0,
      );
      if (
        !state[GraphKey.Actions] &&
        (state.enforceActions === 'always' ||
          (this[AtomKey.Live] && state.enforceActions === 'observed'))
      )
        console.warn('Use action');
    }
    this.version++;
    // Coalesce writes until another read checks the version, even within a batch.
    // Check readers first. The production inspector uses a LastWrite read
    // to detect repeated writes to observed sources.
    if (this[AtomKey.Readers] && state[GraphKey.LastWrite] !== this) {
      state[GraphKey.Checking]?.[AtomKey.Notify]();
      // Capture the source here so coalesced writes skip the closure's context.
      const source = (state[GraphKey.LastWrite] = this);
      // Only a standalone write can refresh its sole direct reader early.
      if (state[GraphKey.Batch]) source[AtomKey.Notify]();
      else transaction(() => source[AtomKey.Notify](source[AtomKey.Readers]!.size === 1));
    }
  }
}

function finish(queue = state[GraphKey.Queue], rethrow?: Lambda) {
  let rounds = 100;
  // Drain all cleanup, keeping the first error even if undefined.
  const attempt = (fn: Lambda | Reaction) => {
    try {
      if (isFunction(fn)) fn();
      else if (rounds >= 0) fn.runReaction_();
      else fn.stale = false;
    } catch (e) {
      rethrow ??= () => {
        throw e;
      };
    }
  };
  // Drain readers before releasing unclaimed temporary values.
  while (queue.length || pending.length) {
    if (queue.length) {
      rounds--;
      // Drain a snapshot; newly queued reactions run next round.
      if (queue.length > 1) queue.splice(0).forEach(attempt);
      else attempt(queue.pop()!);
    } else {
      for (const atom of pending) {
        if (atom[AtomKey.Live] && !atom[AtomKey.Readers]) {
          atom[AtomKey.Live] = false;
          atom[AtomKey.Unobserved]?.forEach(attempt);
        }
        if (atom[AtomKey.Release] && !atom[AtomKey.Readers]) attempt(atom[AtomKey.Release]);
      }
      pending.length = 0;
    }
  }

  // Clear the batch before propagating failures.
  state[GraphKey.Batch] = state[GraphKey.LastWrite] = undefined;
  if (rounds >= 0) rethrow?.();
  else fail(2);
}
