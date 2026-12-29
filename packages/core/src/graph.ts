/// <reference lib="esnext.disposable" preserve="true" />

import {
  isFunction,
  $mobx as atomKind,
  AtomKey,
  DEV,
  fail,
  GraphKey,
  ReactionKey,
  state,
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
      return untracked(fn);
    } finally {
      state[GraphKey.Actions]--;
    }
  });

export function untracked<T>(fn: () => T): T {
  return state[GraphKey.Active] ? withObserver(fn) : fn();
}
function withObserver<T>(fn: () => T, observer?: Reaction, staticRender?: true) {
  const previous = state[GraphKey.Active];
  // Nested computed trackers replace the active reader. Preserve the
  // enclosing render until we leave it, even through an untracked call.
  const staged = state[GraphKey.Capturing];
  state[GraphKey.Active] = observer;
  state[GraphKey.Capturing] = staged || staticRender || observer?.capture;
  try {
    return fn();
  } finally {
    state[GraphKey.Active] = previous;
    state[GraphKey.Capturing] = staged;
  }
}

// Only the outermost transaction owns cleanup. A nested bundle always
// enqueues its temporary reads on the set published by that transaction.
const pending = new Set<Atom>();
export function transaction<T>(fn: () => T, context?: unknown): T {
  if (state[GraphKey.Batch]) return fn.call(context);
  state[GraphKey.Batch] = pending;
  try {
    return fn.call(context);
  } finally {
    // All trackers run inside a batch and restore their reader before it ends.
    finish();
  }
}

/**
 * @internal Share computed results during one static render or model preparation.
 * No commit will replay these reads, so skip both subscriptions and snapshots.
 */
export function renderStatic<T>(render: () => T): T {
  return transaction(() => withObserver(render, undefined, true));
}

export function equals<T>(a: T, b: T, compare?: IEqualsComparer<T>) {
  return compare ? untracked(() => compare(a, b)) : Object.is(a, b);
}

// Cross-bundle inspection cannot rely on instanceof.
export const isAtom = (value: unknown): value is Atom & { get?: () => unknown } =>
  !!value && Object.hasOwn(value, atomKind);

export class Reaction implements IReactionPublic {
  sources = new Map<Atom, number>();
  // The index counts the unchanged prefix in Map insertion order. A miss
  // discards the indexable copy but leaves that prefix subscribed.
  declare [ReactionKey.Inputs]?: [Atom, number][];
  [ReactionKey.Matched] = 0;
  declare [ReactionKey.Tracking]?: boolean;
  // A direct write guarantees a change. Computed values and writes during a
  // read still need a version check before scheduling the next render.
  declare [ReactionKey.Dirty]?: boolean;
  stale = false;
  disposed = false;
  declare [ReactionKey.Output]?: Atom;
  // Collect reads without pinning a speculative render to its data sources.
  // Replaying each read reports whether the rendered value may have changed.
  declare capture?: Array<() => boolean>;

  declare readonly name: string;
  #invalidate: Lambda;
  #onError?: (error: any, reaction: Reaction) => void;
  constructor(
    name: string,
    invalidate: Lambda,
    onError?: (error: any, reaction: Reaction) => void,
  ) {
    this.name = name;
    this.#onError = onError;
    this.#invalidate = invalidate;
  }

  // A computed can be dirty yet equal to its previous value.
  changed(observe?: boolean) {
    if (!observe && this[ReactionKey.Dirty]) return true;
    this.stale = false;
    for (const [atom, version] of this.sources) {
      if (refresh(atom, observe) !== version) return true;
    }
    return false;
  }

  runReaction_() {
    if (this.disposed || !this.stale || !this.changed()) return;
    if (DEV) state.devtools?.trace('reaction', this.name || 'Reaction');
    this.stale = true;
    this.#invalidate();
  }

  track<T>(fn: () => T): T | undefined {
    if (this.disposed) return;
    if (!state[GraphKey.Batch]) return transaction(() => this.track(fn));
    state[GraphKey.LastRead] = undefined;
    this[ReactionKey.Tracking] = true;
    this[ReactionKey.Dirty] = this.stale = false;

    try {
      return withObserver(fn, this);
    } catch (error) {
      if (!this.#onError) throw error;
      untracked(() => this.#onError!(error, this));
    } finally {
      state[GraphKey.LastWrite] = this[ReactionKey.Tracking] = undefined;
      this.#sweep(this.disposed);
    }
  }

  #sweep(clear = true, matched = this[ReactionKey.Matched]) {
    state[GraphKey.LastRead] = undefined;
    this[ReactionKey.Matched] = 0;
    if (clear || matched !== this[ReactionKey.Inputs]?.length) {
      // After a miss, reads store -(version + 1), including any repeated
      // reads of the prefix. Keep their latest versions and drop unused inputs.
      for (const [atom, version] of this.sources) {
        if (clear || (--matched < 0 && version >= 0)) {
          this.sources.delete(atom);
          atom.observers.delete(this);
          state[GraphKey.Batch]!.add(atom);
        } else if (version < 0) {
          this.sources.set(atom, -1 - version);
          // Attach after tracking so a first read and write cannot schedule itself.
          atom.observers.add(this);
        }
      }
      this[ReactionKey.Inputs] = [...this.sources];
    }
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

// Allocate per-key sources lazily and release them with their last reader.
export interface KeyedAtom extends Atom {
  reportObserved(fields?: Map<any, Atom>, key?: unknown): boolean;
}

export const enum AtomKind {
  Atom = 1,
  Box,
  Computed,
}

export class Atom implements IAtom {
  readonly [atomKind]: AtomKind = AtomKind.Atom;
  version = 0;
  observers = new Set<Reaction>();
  declare [AtomKey.Observed]?: Set<Lambda>;
  declare [AtomKey.Unobserved]?: Set<Lambda>;
  // Temporary links invalidate caches but do not start external resources.
  declare [AtomKey.Live]?: boolean;
  declare [AtomKey.Refresh]?: (observe?: boolean) => unknown;
  declare [AtomKey.Release]?: Lambda;

  // Simple live sources can skip refresh and snapshot creation. For a computed
  // or a keyed read, reportObserved passes the reader after refreshing the atom.
  [AtomKey.Read](observer?: Reaction) {
    if (!observer) {
      // Repeated reads such as Set.has in a filter need only one subscription.
      if (state[GraphKey.LastRead] === this) return;
      observer = state[GraphKey.Active];
      if (!observer || observer.disposed) return;
      if (!this[AtomKey.Live] || observer.capture) return this.reportObserved();
    }
    // The shortcut lasts only until a write, a nested track or a detach.
    state[GraphKey.LastRead] = this;
    const input = observer[ReactionKey.Inputs]?.[observer[ReactionKey.Matched]];
    if (input?.[0] === this) {
      observer[ReactionKey.Matched]++;
      if (input[1] !== this.version) observer.sources.set(this, (input[1] = this.version));
    } else {
      // After the first mismatch, use v4's negative version marks until sweep.
      observer[ReactionKey.Inputs] = undefined;
      observer.sources.set(this, -1 - this.version);
    }
  }

  reportObserved(): boolean;
  reportObserved(this: KeyedAtom, fields?: Map<any, Atom>, key?: unknown): boolean {
    const observer = state[GraphKey.Active];
    if (!observer || observer.disposed) return false;
    if (observer.capture) {
      // An uncommitted getter can lose its cache between render and subscribe.
      // Compare its actual result, and the version for other kinds of atoms.
      const read = this[AtomKey.Refresh] ?? (() => this.version);
      const snapshot = read();
      observer.capture.push(
        () => this.reportObserved(fields, key) && !Object.is(snapshot, read()),
      );
      return true;
    }

    let atom: Atom | undefined = this;
    if (fields) {
      atom = fields.get(key);
      if (!atom) {
        fields.set(key, (atom = new Atom()));
        atom[AtomKey.Release] = () => fields.delete(key);
      }
    }
    // An unobserved computed tracks versions for the batch only. A real
    // reader (or keepAlive) also starts the external subscriptions.
    refresh(
      atom,
      !observer[ReactionKey.Output]?.[AtomKey.Release] ||
        observer[ReactionKey.Output][AtomKey.Live],
    );
    atom[AtomKey.Read](observer);
    return !!atom[AtomKey.Live];
  }

  // Propagate dirtiness immediately. Values are checked lazily when a consumer reads.
  notify() {
    for (const r of this.observers) {
      // A direct write can follow an indirect invalidation in the same batch.
      // It makes the next read necessary even if a computed input stays equal.
      if (!this[AtomKey.Refresh]) r[ReactionKey.Dirty] = !r[ReactionKey.Tracking];
      if (!r.stale) {
        r.stale = true;
        if (r[ReactionKey.Output]) r[ReactionKey.Output].notify();
        else state[GraphKey.Queue].push(r);
      }
    }
  }

  reportChanged() {
    if (DEV) {
      state.devtools?.trace('write', 'Observable', this, undefined, this.observers.size);
      if (
        !state[GraphKey.Actions] &&
        (state.enforceActions === 'always' ||
          (this[AtomKey.Live] && state.enforceActions === 'observed'))
      )
        console.warn('Use action');
    }
    this.version++;
    state[GraphKey.LastRead] = undefined;
    // Repeated writes can reuse the first notification until a reader
    // checks the version again, including a read in the middle of a batch.
    if (state[GraphKey.LastWrite] !== this && this.observers.size) {
      state[GraphKey.LastWrite] = this;
      transaction(this.notify, this);
    }
  }
}

function refresh(atom: Atom, observe?: boolean) {
  // The first subscriber can populate a source synchronously. Check the
  // version after the hook, including when taking over a temporary cache.
  const start = observe && !atom[AtomKey.Live];
  if (start) {
    atom[AtomKey.Observed]?.forEach(untracked);
    atom[AtomKey.Live] = true;
  }
  atom[AtomKey.Refresh]?.(start);
  return atom.version;
}

function finish(queue = state[GraphKey.Queue], rethrow?: Lambda) {
  let rounds = 100;
  // Drain every cleanup, retaining the first failure even if it is undefined.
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
  // Let queued readers claim temporary results before releasing the rest.
  while (queue.length || pending.size) {
    if (queue.length) {
      rounds--;
      // Remove the current round before running it. A single reader needs no
      // snapshot, and reactions it schedules still run in the next round.
      if (queue.length === 1) attempt(queue.pop()!);
      else for (const reader of queue.splice(0)) attempt(reader);
    } else {
      for (const atom of pending) {
        pending.delete(atom);
        if (atom[AtomKey.Live] && !atom.observers.size) {
          atom[AtomKey.Live] = false;
          atom[AtomKey.Unobserved]?.forEach(attempt);
        }
        if (atom[AtomKey.Release] && !atom.observers.size) attempt(atom[AtomKey.Release]);
      }
    }
  }

  // Release the shared batch before surfacing any reaction or cleanup failure.
  state[GraphKey.Batch] = state[GraphKey.LastWrite] = undefined;
  if (rounds < 0) fail(2);
  rethrow?.();
}
