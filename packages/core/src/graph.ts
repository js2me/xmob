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
  value != null && hasOwn(value, atomKind);

export class Reaction implements IReactionPublic {
  sources = new Map<Atom, number>();
  // Other v4 bundles may still use the ordered-prefix cache.
  declare [ReactionKey.Inputs]?: [Atom, number][];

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
    return transaction(() => {
      // Invalidate the read cache of any earlier v4 bundle when changing readers.
      state[GraphKey.LastRead] = undefined;
      this[ReactionKey.Dirty] = this.stale = false;
      this[ReactionKey.Tracking] = true;

      try {
        return withObserver(fn, this);
      } catch (error) {
        if (!this.#onError) throw error;
        untracked(() => this.#onError!(error, this));
      } finally {
        state[GraphKey.LastWrite] = this[ReactionKey.Tracking] = undefined;
        this.#sweep(this.disposed);
      }
    });
  }

  #sweep(clear = true) {
    state[GraphKey.LastRead] = undefined;
    // A normal read marks its entry as -(version + 1). The cached reader
    // may also read the same atom directly, even after a write. Use the
    // latest version from either path. A negative result means neither ran.
    this.sources.forEach((version, atom) => {
      let next = -1 - version;
      if (atom[AtomKey.Primary] === this) {
        if (atom[AtomKey.ReadVersion] > next) next = atom[AtomKey.ReadVersion];
        atom[AtomKey.ReadVersion] = -1;
      }
      if (clear || next < 0) {
        if (atom[AtomKey.Primary] === this) atom[AtomKey.Primary] = undefined;
        this.sources.delete(atom);
        atom.observers.delete(this);
        state[GraphKey.Batch]!.add(atom);
      } else if (next !== version) {
        // Subscribe only after tracking to avoid scheduling a first read and write.
        this.sources.set(atom, next);
        atom[AtomKey.Primary] ??= this;
        atom.observers.add(this);
      }
    });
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
  // Cache one reader's version on the atom. Repeated and reordered reads
  // update the same slot without hashing the atom on every access.
  [AtomKey.Primary]?: Reaction;
  [AtomKey.ReadVersion] = -1;
  readonly [atomKind]: AtomKind = AtomKind.Atom;
  version = 0;
  // A store may be created and read without ever acquiring a subscriber.
  #readers?: Set<Reaction>;
  get observers() {
    return (this.#readers ??= new Set<Reaction>());
  }
  declare [AtomKey.Observed]?: Set<Lambda>;
  declare [AtomKey.Unobserved]?: Set<Lambda>;
  // Temporary links invalidate caches but do not start external resources.
  declare [AtomKey.Live]?: boolean;
  declare [AtomKey.Refresh]?: (observe?: boolean) => unknown;
  declare [AtomKey.Release]?: Lambda;

  // Only ordinary reads by the cached reader can skip refresh. Computed,
  // keyed and speculative reads use reportObserved to record their versions.
  [AtomKey.Read](reader = state[GraphKey.Active]) {
    if (reader) {
      if (this[AtomKey.Primary] === reader && this[AtomKey.Live] && !reader.capture)
        this[AtomKey.ReadVersion] = this.version;
      else this.reportObserved();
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
        () => this.reportObserved(fields, key) && !Object.is(read(), snapshot),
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
    // Invalidate the ordered prefix used by earlier v4 readers.
    observer[ReactionKey.Inputs] = undefined;
    observer.sources.set(atom, -1 - atom.version);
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
    // Repeated writes can reuse the first notification until a reader
    // checks the version again, including a read in the middle of a batch.
    if (this.observers.size && state[GraphKey.LastWrite] !== this) {
      state[GraphKey.LastWrite] = this;
      transaction(this.notify, this);
    }
  }
}

function refresh(atom: Atom, observe?: boolean) {
  // The first subscriber can populate a source synchronously. Check the
  // version after the hook, including when taking over a temporary cache.
  const start = !atom[AtomKey.Live] && observe;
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
      // Reactions scheduled by this round belong to the next round.
      queue.splice(0).forEach(attempt);
    } else {
      pending.forEach((atom) => {
        pending.delete(atom);
        if (atom[AtomKey.Live] && !atom.observers.size) {
          atom[AtomKey.Live] = false;
          atom[AtomKey.Unobserved]?.forEach(attempt);
        }
        if (atom[AtomKey.Release] && !atom.observers.size) attempt(atom[AtomKey.Release]);
      });
    }
  }

  // Release the shared batch before surfacing any reaction or cleanup failure.
  state[GraphKey.Batch] = state[GraphKey.LastWrite] = undefined;
  if (rounds < 0) fail(2);
  rethrow?.();
}
