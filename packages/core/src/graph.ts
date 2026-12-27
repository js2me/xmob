/// <reference lib="esnext.disposable" preserve="true" />

import {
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
  return withObserver(fn);
}
function withObserver<T>(
  fn: () => T,
  observer?: Reaction,
  capture: true | Reaction['capture'] = observer?.capture,
) {
  const previous = state[GraphKey.Active];
  // Nested computed trackers replace the active reader. Preserve the
  // enclosing render until we leave it, even through an untracked call.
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

// Only the outermost transaction owns cleanup. A nested bundle always
// enqueues its temporary reads on the set published by that transaction.
const pending = new Set<Atom>();
export function transaction<T>(fn: () => T, context?: unknown): T {
  if (state[GraphKey.Batch]) return fn.call(context);
  state[GraphKey.Batch] = pending;
  try {
    return fn.call(context);
  } finally {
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

export function equals<T>(a: T, b: T, compare: IEqualsComparer<T> = Object.is) {
  return untracked(() => compare(a, b));
}

// Cross-bundle inspection cannot rely on instanceof.
export const isAtom = (value: unknown): value is Atom =>
  !!value && Object.hasOwn(value, atomKind);

export class Reaction implements IReactionPublic {
  sources = new Map<Atom, number>();
  declare [ReactionKey.Old]?: Map<Atom, number>;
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
    this.stale = false;
    for (const [atom, version] of this.sources) {
      if (refresh(atom, observe) !== version) return true;
    }
    return false;
  }

  runReaction_() {
    if (this.disposed || !this.stale || (this.sources.size && !this.changed())) return;
    this.stale = true;
    this.#invalidate();
  }

  track<T>(fn: () => T): T | undefined {
    if (this.disposed) return;
    return transaction(() => {
      const old = (this[ReactionKey.Old] = this.sources);
      this.sources = new Map();
      this.stale = false;

      try {
        return withObserver(fn, this);
      } catch (error) {
        if (!this.#onError) throw error;
        untracked(() => this.#onError!(error, this));
      } finally {
        this[ReactionKey.Old] = undefined;
        this.detach(old);
      }
    });
  }

  detach(old = this.sources): void {
    transaction(() => {
      for (const [atom] of old) {
        if (this.sources !== old && this.sources.has(atom)) continue;
        atom.observers.delete(this);
        state[GraphKey.Batch]!.add(atom);
      }
      old.clear();
    });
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

export class Atom implements IAtom {
  readonly [atomKind]: string | true = true;
  version = 0;
  observers = new Set<Reaction>();
  declare [AtomKey.Observed]?: Set<Lambda>;
  declare [AtomKey.Unobserved]?: Set<Lambda>;
  // Temporary links invalidate caches but do not start external resources.
  declare [AtomKey.Live]?: boolean;
  declare [AtomKey.Refresh]?: (observe?: boolean) => unknown;
  declare [AtomKey.Release]?: Lambda;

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
    observer.sources.set(
      atom,
      refresh(
        atom,
        !observer[ReactionKey.Output]?.[AtomKey.Release] ||
          observer[ReactionKey.Output][AtomKey.Live],
      ),
    );
    atom.observers.add(observer);
    return atom[AtomKey.Live] === true;
  }

  // Propagate dirtiness immediately. Values are checked lazily when a consumer reads.
  notify() {
    for (const r of this.observers) {
      // New dependencies take effect after tracking. A first read followed by a
      // write (e.g. attaching a DOM ref) must not schedule its own observer.
      if (r.stale || r[ReactionKey.Old]?.has(this) === false) continue;
      r.stale = true;
      if (r[ReactionKey.Output]) r[ReactionKey.Output].notify();
      else state[GraphKey.Queue].push(r);
    }
  }

  reportChanged() {
    if (
      DEV &&
      !state[GraphKey.Actions] &&
      (state.enforceActions === 'always' ||
        (this[AtomKey.Live] && state.enforceActions === 'observed'))
    )
      console.warn('Use action');
    this.version++;
    transaction(this.notify, this);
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

function finish() {
  const queue = state[GraphKey.Queue];
  let rounds = 100;
  let rethrow: Lambda | undefined;
  // Drain every cleanup, retaining the first failure even if it is undefined.
  const attempt = (fn: Lambda) => {
    try {
      untracked(fn);
    } catch (e) {
      rethrow ??= () => {
        throw e;
      };
    }
  };
  // Let queued readers claim temporary results before releasing the rest.
  do {
    while (queue.length) {
      for (const r of queue.splice(0)) {
        if (rounds > 0) attempt(() => r.runReaction_());
        else r.stale = false;
      }
      rounds--;
    }
    for (const atom of pending) {
      pending.delete(atom);
      if (!atom.observers.size && atom[AtomKey.Live]) {
        atom[AtomKey.Live] = false;
        atom[AtomKey.Unobserved]?.forEach(attempt);
      }
      if (atom[AtomKey.Release] && !atom.observers.size) attempt(atom[AtomKey.Release]);
    }
  } while (queue.length);

  // Release the shared batch before surfacing any reaction or cleanup failure.
  state[GraphKey.Batch] = undefined;
  if (rounds < 0) fail(2);
  rethrow?.();
}
