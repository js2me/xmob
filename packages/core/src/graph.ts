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
function withObserver<T>(fn: () => T, observer?: Reaction, staticRender?: true) {
  const previous = state[GraphKey.Active];
  // Preserve the enclosing speculative render across nested trackers and untracked reads.
  const staged = state[GraphKey.Capturing];
  state[GraphKey.Active] = observer;
  state[GraphKey.Capturing] ||= staticRender || observer?.capture;
  try {
    return fn();
  } finally {
    state[GraphKey.Active] = previous;
    state[GraphKey.Capturing] = staged;
  }
}

// Only the outer transaction owns cleanup, including reads from other bundles.
const pending: Atom[] = [];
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
 * [**documentation**](https://js2me.github.io/xmob/api/create-model.html#parameters)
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

// An atom indexes its readers by reaction. Each reaction keeps a dense list of
// the same edges, so reordering dependencies never creates a second subscription.
interface Link {
  [LinkKey.Source]: Atom;
  [LinkKey.Target]: Reaction;
  [LinkKey.Version]: number;
  [LinkKey.Seen]: number;
}

export class Reaction implements IReactionPublic {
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
    for (const link of this.sources) {
      if (refresh(link[LinkKey.Source], observe) !== link[LinkKey.Version]) return true;
    }
    return false;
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
      output[AtomKey.Readers]!.size > 1 &&
      output.version === refresh(output)
    );
  }

  runReaction_() {
    if (this.disposed || !this.stale || !this.changed()) return;
    if (DEV ? process.env.NODE_ENV !== 'production' : false)
      state.devtools?.trace('reaction', this.name || 'Reaction', this);
    this.stale = true;
    this.#invalidate();
  }

  track<T>(fn: () => T): T | undefined {
    if (this.disposed) return;
    if (!state[GraphKey.Batch]) return transaction(() => this.track(fn));
    this[ReactionKey.Dirty] = this.stale = false;

    try {
      return withObserver(fn, this);
    } catch (error) {
      if (!this.#onError) throw error;
      untracked(() => this.#onError!(error, this));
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
      const readers = atom[AtomKey.Readers]!;
      if (clear || link[LinkKey.Seen] < 0) {
        if (readers.size > 1) readers.delete(this);
        else {
          atom[AtomKey.Readers] = undefined;
          state[GraphKey.Batch]!.push(atom);
        }
        atom[AtomKey.Cursor] = undefined;
      } else {
        // Nested readers commit first, even if the outer read started earlier.
        // Subscribers run in commit order and may dispose one another.
        if (link[LinkKey.Version] < 0 && readers.size > 1) {
          readers.delete(this);
          readers.set(this, link);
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
  declare [AtomKey.Release]?: Lambda;

  [AtomKey.Read]() {
    const reader = state[GraphKey.Active];
    const link = this[AtomKey.Cursor];
    if (reader) {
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
        atom[AtomKey.Release] = () => fields.get(key) === atom && fields.delete(key);
      }
      atom[AtomKey.Read]();
      return !!atom[AtomKey.Live];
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
        [LinkKey.Seen]: this.version,
      };
      readers.set(observer, link);
      observer.sources.push(link);
    } else link[LinkKey.Seen] = this.version;
    this[AtomKey.Cursor] = link;
    return !!this[AtomKey.Live];
  }

  [AtomKey.Notify](isolated?: boolean): void {
    if (state[GraphKey.Batch]) {
      this[AtomKey.Readers]?.forEach((link, r) => {
        // An early refresh can attach a reader to this Map during iteration.
        // That reader already has the new version.
        if (link[LinkKey.Version] < 0 || (isolated && this.version === link[LinkKey.Version]))
          return;
        // A direct write stays dirty after indirect invalidation, even if computed inputs match.
        if (!this[AtomKey.Refresh]) r[ReactionKey.Dirty] ??= true;
        if (!r.stale) {
          r.stale = true;
          if (r[ReactionKey.Output]) {
            // Fall back to normal propagation for trackers from older bundles.
            if (!isolated || !r[ReactionKey.Unchanged]?.(r[ReactionKey.Output]))
              r[ReactionKey.Output][AtomKey.Notify]();
          } else state[GraphKey.Queue].push(r);
        }
      });
    } else {
      // A standalone write with one direct reader has no sibling paths to
      // invalidate before pulling the shared computed. Keep batches lazy.
      transaction(() => this[AtomKey.Notify](this[AtomKey.Readers]!.size < 2));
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
      state[GraphKey.LastWrite] = this;
      this[AtomKey.Notify]();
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
  if (rounds < 0) fail(2);
  rethrow?.();
}
