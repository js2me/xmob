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

import { administration } from './metadata.js';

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
  // Preserve the enclosing speculative render across nested trackers and untracked reads.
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

// Only the outer transaction owns cleanup, including reads from other bundles.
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

export function equals<T>(a: T, b: T, compare?: IEqualsComparer<T>) {
  return compare ? untracked(() => compare(a, b)) : Object.is(a, b);
}

// Use the shared symbol, not instanceof, across bundles.
export const isAtom = (value: unknown): value is Atom & { get?: () => unknown } =>
  value != null && hasOwn(value, atomKind);

export class Reaction implements IReactionPublic {
  [ReactionKey.Sources] = new Map<Atom, number>();
  get sources(): ReadonlyMap<Atom, number> {
    return new Map(this[ReactionKey.Sources]);
  }
  declare [ReactionKey.Tracking]?: boolean;
  // Direct writes are dirty; computed values and writes during reads need version checks.
  declare [ReactionKey.Dirty]?: boolean;
  stale = false;
  disposed = false;
  declare [ReactionKey.Output]?: Atom;
  // Capture speculative reads without subscribing until replay.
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

  // Dirty computed values may still compare equal.
  changed(observe?: boolean) {
    if (!observe && this[ReactionKey.Dirty]) return true;
    this.stale = false;
    for (const [atom, version] of this[ReactionKey.Sources]) {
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
    // Reads store -(version + 1) or update the cached reader's slot.
    // Use the newest version; a negative result means neither path read the atom.
    this[ReactionKey.Sources].forEach((version, atom) => {
      let next = -1 - version;
      if (atom[AtomKey.Primary] === this) {
        if (atom[AtomKey.ReadVersion] > next) next = atom[AtomKey.ReadVersion];
        atom[AtomKey.ReadVersion] = -1;
      }
      if (clear || next < 0) {
        if (atom[AtomKey.Primary] === this) atom[AtomKey.Primary] = undefined;
        this[ReactionKey.Sources].delete(atom);
        atom[AtomKey.Readers]?.delete(this);
        state[GraphKey.Batch]!.add(atom);
      } else if (next !== version) {
        // Subscribe after tracking to avoid scheduling writes made during the initial read.
        this[ReactionKey.Sources].set(atom, next);
        atom[AtomKey.Primary] ??= this;
        (atom[AtomKey.Readers] ??= new Set()).add(this);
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

export const enum AtomKind {
  Atom = 1,
  Box,
  Computed,
}

export class Atom implements IAtom {
  // Cache one reader's version to avoid hashing repeated reads.
  [AtomKey.Primary]?: Reaction;
  [AtomKey.ReadVersion] = -1;
  readonly [atomKind]: AtomKind = AtomKind.Atom;
  version = 0;
  [AtomKey.Readers]?: Set<Reaction>;
  get observers(): ReadonlySet<Reaction> {
    return new Set(this[AtomKey.Readers]);
  }
  declare [AtomKey.Observed]?: Set<Lambda>;
  declare [AtomKey.Unobserved]?: Set<Lambda>;
  // Temporary links invalidate caches but do not start external resources.
  declare [AtomKey.Live]?: boolean;
  declare [AtomKey.Refresh]?: (observe?: boolean) => unknown;
  declare [AtomKey.Release]?: Lambda;

  // Only ordinary cached reads can skip refresh; other reads record their versions.
  [AtomKey.Read](reader = state[GraphKey.Active]): boolean {
    if (!reader) return false;
    if (this[AtomKey.Primary] === reader && this[AtomKey.Live] && !reader.capture) {
      this[AtomKey.ReadVersion] = this.version;
      return true;
    }
    return this.reportObserved(reader);
  }
  reportObserved(observer = state[GraphKey.Active]): boolean {
    if (!observer || observer.disposed) return false;
    if (observer.capture)
      return captureRead(this, observer.capture, () => this.reportObserved());
    refresh(
      this,
      !observer[ReactionKey.Output]?.[AtomKey.Release] ||
        observer[ReactionKey.Output][AtomKey.Live],
    );
    observer[ReactionKey.Sources].set(this, -1 - this.version);
    return !!this[AtomKey.Live];
  }

  notify() {
    const readers = this[AtomKey.Readers];
    if (!readers) return;
    for (const r of readers) {
      // A direct write stays dirty after indirect invalidation, even if computed inputs match.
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
    if (this[AtomKey.Readers]?.size && state[GraphKey.LastWrite] !== this) {
      state[GraphKey.LastWrite] = this;
      transaction(this.notify, this);
    }
  }
}

export function observeKey(atom: Atom, key: unknown, fields?: Map<any, Atom>): boolean {
  const observer = state[GraphKey.Active];
  if (!observer || observer.disposed) return false;
  if (observer.capture)
    return captureRead(atom, observer.capture, () => observeKey(atom, key, fields));
  fields ??= administration(atom);
  let entry = fields.get(key);
  if (!entry) {
    fields.set(key, (entry = new Atom()));
    entry[AtomKey.Release] = () => {
      if (fields.get(key) === entry) fields.delete(key);
    };
  }
  return entry[AtomKey.Read](observer);
}

function captureRead(atom: Atom, captures: Array<() => boolean>, replay: () => boolean) {
  const read = atom[AtomKey.Refresh];
  const snapshot = read ? read() : atom.version;
  captures.push(() => replay() && !Object.is(read ? read() : atom.version, snapshot));
  return true;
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
  while (queue.length || pending.size) {
    if (queue.length) {
      rounds--;
      // Drain a snapshot; newly queued reactions run next round.
      queue.splice(0).forEach(attempt);
    } else {
      pending.forEach((atom) => {
        pending.delete(atom);
        if (atom[AtomKey.Live] && !atom[AtomKey.Readers]?.size) {
          atom[AtomKey.Live] = false;
          atom[AtomKey.Unobserved]?.forEach(attempt);
        }
        if (atom[AtomKey.Release] && !atom[AtomKey.Readers]?.size)
          attempt(atom[AtomKey.Release]);
      });
    }
  }

  // Clear the batch before propagating failures.
  state[GraphKey.Batch] = state[GraphKey.LastWrite] = undefined;
  if (rounds < 0) fail(2);
  rethrow?.();
}
