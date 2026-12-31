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
const pending: Atom[] = [];
const batch = {
  add(atom: Atom) {
    if (!atom[AtomKey.Pending]) {
      atom[AtomKey.Pending] = true;
      pending.push(atom);
    }
  },
};
export function transaction<T>(fn: () => T, context?: unknown): T {
  if (state[GraphKey.Batch]) return fn.call(context);
  state[GraphKey.Batch] = batch;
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
  // The committed prefix is followed by new or shared reads during tracking.
  // Old v4 bundles can still materialize the actual mutable Map protocol.
  #edges: (Atom | number)[] = [];
  #committed = 0;
  #legacy?: Map<Atom, number>;

  get sources(): Map<Atom, number> {
    if (!this.#legacy) {
      const map = (this.#legacy = new Map());
      const edges = this.#edges;
      for (let i = 0; i < edges.length; i += 2) {
        const version = edges[i + 1] as number;
        map.set(edges[i] as Atom, i < this.#committed ? version : -1 - version);
      }
      edges.length = this.#committed = 0;
    }
    return this.#legacy;
  }
  set sources(value: Map<Atom, number>) {
    this.#legacy = value;
    this.#edges.length = this.#committed = 0;
  }
  /** @internal Avoid exposing the compatibility Map just to check for inputs. */
  get hasSources() {
    return !!(this.#legacy?.size ?? this.#committed);
  }
  [ReactionKey.Record](atom: Atom) {
    if (this.#legacy) this.#legacy.set(atom, -1 - atom.version);
    else {
      const edges = this.#edges;
      if (this.#committed === 2 && edges[0] === atom) edges[1] = -1 - atom.version;
      else if (edges.length > this.#committed && edges[edges.length - 2] === atom)
        edges[edges.length - 1] = atom.version;
      else edges.push(atom, atom.version);
    }
  }
  // Compatibility with v4 ordered-prefix caches.
  declare [ReactionKey.Inputs]?: [Atom, number][];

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
    if (this.#legacy) {
      for (const [atom, version] of this.#legacy) {
        if (refresh(atom, observe) !== version) return true;
      }
    } else {
      const edges = this.#edges;
      for (let i = 0; i < edges.length; i += 2) {
        const version = edges[i + 1] as number;
        if (
          refresh(edges[i] as Atom, observe) !== (i < this.#committed ? version : -1 - version)
        )
          return true;
      }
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
    return state[GraphKey.Batch] ? this.#track(fn) : transaction(() => this.#track(fn));
  }
  #track<T>(fn: () => T): T | undefined {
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
  }

  #sweep(clear = true) {
    state[GraphKey.LastRead] = undefined;
    const map = this.#legacy;
    if (map) {
      map.forEach((version, atom) => {
        let next = -1 - version;
        if (atom[AtomKey.Primary] === this) {
          if (atom[AtomKey.ReadVersion] > next) next = atom[AtomKey.ReadVersion];
          atom[AtomKey.ReadVersion] = -1;
        }
        if (clear || next < 0) {
          if (!clear) map.delete(atom);
          unlink(atom, this);
        } else if (next !== version) {
          map.set(atom, next);
          link(atom, this);
        }
      });
      if (clear) map.clear();
      return;
    }
    const edges = this.#edges;
    const committed = this.#committed;
    const length = edges.length;
    if (clear) {
      for (let i = 0; i < committed; i += 2) unlink(edges[i] as Atom, this);
      for (let i = committed; i < length; i += 2) state[GraphKey.Batch]!.add(edges[i] as Atom);
      edges.length = this.#committed = 0;
      return;
    }
    if (committed === 2 && length === 2) {
      const atom = edges[0] as Atom;
      let version = -1 - (edges[1] as number);
      if (atom[AtomKey.Primary] === this) {
        if (atom[AtomKey.ReadVersion] > version) version = atom[AtomKey.ReadVersion];
        atom[AtomKey.ReadVersion] = -1;
      }
      if (version >= 0) edges[1] = version;
      else {
        unlink(atom, this);
        edges.length = this.#committed = 0;
      }
      return;
    }
    // Duplicate fresh reads retain the first position and the newest version.
    for (let i = committed; i < length; i += 2) {
      const atom = edges[i] as Atom;
      if (atom[AtomKey.Diff]) edges[atom[AtomKey.Diff]!] = edges[i + 1];
      else atom[AtomKey.Diff] = i + 1;
    }
    // Keep the insertion order of surviving dependencies, as the v4 Map does.
    let kept = 0;
    for (let i = 0; i < committed; i += 2) {
      const atom = edges[i] as Atom;
      const slot = atom[AtomKey.Diff];
      let version = -1 - (edges[i + 1] as number);
      if (slot && (edges[slot] as number) > version) version = edges[slot] as number;
      if (atom[AtomKey.Primary] === this) {
        if (atom[AtomKey.ReadVersion] > version) version = atom[AtomKey.ReadVersion];
        atom[AtomKey.ReadVersion] = -1;
      }
      if (version < 0) unlink(atom, this);
      else {
        edges[kept++] = atom;
        edges[kept++] = version;
        if (slot) atom[AtomKey.Diff] = 0;
      }
    }
    for (let i = committed; i < length; i += 2) {
      const atom = edges[i] as Atom;
      if (atom[AtomKey.Diff]) {
        atom[AtomKey.Diff] = 0;
        const version = edges[i + 1];
        link(atom, this);
        edges[kept++] = atom;
        edges[kept++] = version;
      }
    }
    edges.length = this.#committed = kept;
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
  // Cache one reader's version to avoid hashing repeated reads.
  [AtomKey.Primary]?: Reaction;
  [AtomKey.ReadVersion] = -1;
  readonly [atomKind]: AtomKind = AtomKind.Atom;
  version = 0;
  // One reader needs no Set; materialize it when an older bundle or a second reader needs one.
  [AtomKey.Readers]: Set<Reaction> | null = null;
  [AtomKey.Pending] = false;
  [AtomKey.Diff] = 0;
  get observers() {
    return (this[AtomKey.Readers] ??= new Set(
      this[AtomKey.Primary] ? [this[AtomKey.Primary]!] : [],
    ));
  }
  declare [AtomKey.Observed]?: Set<Lambda>;
  declare [AtomKey.Unobserved]?: Set<Lambda>;
  // Temporary links invalidate caches but do not start external resources.
  declare [AtomKey.Live]?: boolean;
  declare [AtomKey.Refresh]?: (observe?: boolean) => unknown;
  declare [AtomKey.Release]?: Lambda;

  // Only ordinary cached reads can skip refresh; other reads record their versions.
  [AtomKey.Read](reader = state[GraphKey.Active]) {
    if (reader) {
      if (this[AtomKey.Primary] === reader && this[AtomKey.Live] && !reader.capture)
        this[AtomKey.ReadVersion] = this.version;
      else if (
        this[AtomKey.Live] &&
        !reader.capture &&
        !reader.disposed &&
        reader[ReactionKey.Record]
      )
        reader[ReactionKey.Record](this);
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

    let atom: Atom | undefined = this;
    if (fields) {
      atom = fields.get(key);
      if (!atom) {
        fields.set(key, (atom = new Atom()));
        atom[AtomKey.Release] = () => fields.delete(key);
      }
    }
    // Temporary computed links track versions without starting external subscriptions.
    refresh(
      atom,
      !observer[ReactionKey.Output]?.[AtomKey.Release] ||
        observer[ReactionKey.Output][AtomKey.Live],
    );
    if (atom[AtomKey.Primary] === observer) atom[AtomKey.ReadVersion] = atom.version;
    else if (observer[ReactionKey.Record]) observer[ReactionKey.Record](atom);
    else {
      // Invalidate the cross-bundle ordered-prefix cache.
      observer[ReactionKey.Inputs] = undefined;
      observer.sources.set(atom, -1 - atom.version);
    }
    return !!atom[AtomKey.Live];
  }

  notify() {
    const readers = this[AtomKey.Readers];
    if (readers) {
      const direct = !this[AtomKey.Refresh];
      for (const r of readers) {
        if (direct) r[ReactionKey.Dirty] = !r[ReactionKey.Tracking];
        if (!r.stale) {
          r.stale = true;
          if (r[ReactionKey.Output]) r[ReactionKey.Output].notify();
          else state[GraphKey.Queue].push(r);
        }
      }
    } else if (this[AtomKey.Primary]) this.#notify(this[AtomKey.Primary]!);
  }
  #notify(r: Reaction) {
    // A direct write stays dirty after indirect invalidation, even if computed inputs match.
    if (!this[AtomKey.Refresh]) r[ReactionKey.Dirty] = !r[ReactionKey.Tracking];
    if (!r.stale) {
      r.stale = true;
      if (r[ReactionKey.Output]) r[ReactionKey.Output].notify();
      else state[GraphKey.Queue].push(r);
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
    // Coalesce writes until another read checks the version, even within a batch.
    if (
      (this[AtomKey.Readers]?.size || this[AtomKey.Primary]) &&
      state[GraphKey.LastWrite] !== this
    ) {
      state[GraphKey.LastWrite] = this;
      transaction(this.notify, this);
    }
  }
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

function link(atom: Atom, reader: Reaction) {
  if (atom[AtomKey.Primary] !== reader) {
    if (atom[AtomKey.Primary] || atom[AtomKey.Readers] !== null) atom.observers.add(reader);
    atom[AtomKey.Primary] ??= reader;
  }
}
function unlink(atom: Atom, reader: Reaction) {
  if (atom[AtomKey.Primary] === reader) {
    atom[AtomKey.Primary] = undefined;
    atom[AtomKey.ReadVersion] = -1;
  }
  if (atom[AtomKey.Readers] !== null) atom.observers.delete(reader);
  state[GraphKey.Batch]!.add(atom);
}
function hasReaders(atom: Atom) {
  return atom[AtomKey.Readers] === null ? atom[AtomKey.Primary] : atom.observers.size;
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
      if (queue.length === 1) attempt(queue.pop()!);
      else queue.splice(0).forEach(attempt);
    } else {
      for (const atom of pending) {
        atom[AtomKey.Pending] = false;
        if (atom[AtomKey.Live] && !hasReaders(atom)) {
          atom[AtomKey.Live] = false;
          atom[AtomKey.Unobserved]?.forEach(attempt);
        }
        if (atom[AtomKey.Release] && !hasReaders(atom)) attempt(atom[AtomKey.Release]);
      }
      pending.length = 0;
    }
  }

  // Clear the batch before propagating failures.
  state[GraphKey.Batch] = state[GraphKey.LastWrite] = undefined;
  if (rounds < 0) fail(2);
  rethrow?.();
}
