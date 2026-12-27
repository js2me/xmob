/// <reference lib="esnext.disposable" preserve="true" />

import { $mobx as atomKind, DEV, fail, state } from './shared.js';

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

export const configure = (options: { enforceActions?: typeof state.enforceActions }) => {
  if (DEV && options.enforceActions) state.enforceActions = options.enforceActions;
};

export function flush() {
  const queue = state.pendingReactions;
  // The batch holds newly scheduled reactions for the next round. Older
  // bundles on the same graph can still own the queue via isRunningReactions.
  if (queue.length && !state.inBatch && !state.isRunningReactions)
    transaction(() => {
      let rounds = 100;
      const errors: unknown[] = [];
      while (queue.length) {
        for (const r of queue.splice(0)) {
          try {
            if (rounds) r.runReaction_();
            else r.stale = false;
          } catch (e) {
            errors.push(e);
          }
        }
        if (!rounds--) fail(2);
      }
      if (errors.length) throw errors[0];
    });
}

export const runInAction = <T>(fn: () => T): T =>
  transaction(() => {
    state.actions++;
    try {
      return untracked(fn);
    } finally {
      state.actions--;
    }
  });

export const untracked = <T>(fn: () => T): T => withObserver(fn);
function withObserver<T>(fn: () => T, observer?: Reaction) {
  const previous = state.active;
  state.active = observer;
  try {
    return fn();
  } finally {
    state.active = previous;
  }
}

export const transaction = <T>(fn: () => T, context?: unknown): T => {
  state.inBatch++;
  try {
    return fn.call(context);
  } finally {
    state.inBatch--;
    flush();
  }
};

export function equals<T>(a: T, b: T, compare: IEqualsComparer<T> = Object.is) {
  return untracked(() => compare(a, b));
}

// Cross-bundle inspection cannot rely on instanceof.
export const isAtom = (value: unknown): value is Atom =>
  !!value && Object.hasOwn(value, atomKind);

export class Reaction implements IReactionPublic {
  sources = new Map<Atom, number>();
  declare old?: Map<Atom, number>;
  stale = false;
  disposed = false;
  declare output?: Atom;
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
  changed() {
    this.stale = false;
    for (const [atom, version] of this.sources) {
      atom.refresh?.();
      if (atom.version !== version) return true;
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
      const old = (this.old = this.sources);
      this.sources = new Map();
      this.stale = false;

      try {
        return withObserver(fn, this);
      } catch (error) {
        if (!this.#onError) throw error;
        untracked(() => this.#onError!(error, this));
      } finally {
        this.old = undefined;
        this.detach(old);
      }
    });
  }

  detach(old = this.sources) {
    const errors: unknown[] = [];
    const release = (fn: Lambda) => {
      try {
        untracked(fn);
      } catch (e) {
        errors.push(e);
      }
    };
    for (const [atom] of old) {
      if (this.sources !== old && this.sources.has(atom)) continue;
      if (atom.observers.delete(this) && !atom.observers.size) {
        atom.unobserved?.forEach(release);
        if (atom.release && !atom.observers.size) release(atom.release);
      }
    }
    old.clear();
    if (errors.length) throw errors[0];
  }

  dispose() {
    this.disposed = true;
    this.detach();
  }

  [Symbol.dispose]() {
    this.dispose();
  }
}

// Per-key subscriptions are only allocated when a tracked read commits.
export interface KeyedAtom extends Atom {
  reportObserved(fields?: Map<any, Atom>, key?: unknown): boolean;
}

export class Atom implements IAtom {
  readonly [atomKind]: string | true = true;
  version = 0;
  observers = new Set<Reaction>();
  declare observed?: Set<Lambda>;
  declare unobserved?: Set<Lambda>;
  declare refresh?: Lambda;
  declare release?: Lambda;

  reportObserved(): boolean;
  reportObserved(this: KeyedAtom, fields?: Map<any, Atom>, key?: unknown): boolean {
    const observer = state.active;
    if (!observer || observer.disposed) return false;
    if (observer.capture) {
      const version = this.version;
      observer.capture.push(() => this.reportObserved(fields, key) && version !== this.version);
      return true;
    }

    let atom: Atom | undefined = this;
    if (fields) {
      atom = fields.get(key);
      if (!atom) {
        fields.set(key, (atom = new Atom()));
        atom.release = () => fields.delete(key);
      }
    }
    if (!atom.observers.size) atom.observed?.forEach(untracked);
    // A first-reader hook may supply the initial data. Compute after the hook
    // and record the resulting version, including on a committed render.
    atom.refresh?.();
    atom.observers.add(observer);
    observer.sources.set(atom, atom.version);
    return true;
  }

  // Propagate dirtiness immediately. Values are checked lazily when a consumer reads.
  notify() {
    for (const r of this.observers) {
      // New dependencies take effect after tracking. A first read followed by a
      // write (e.g. attaching a DOM ref) must not schedule its own observer.
      if (r.stale || r.old?.has(this) === false) continue;
      r.stale = true;
      if (r.output) r.output.notify();
      else state.pendingReactions.push(r);
    }
  }

  reportChanged() {
    if (
      DEV &&
      !state.actions &&
      (state.enforceActions === 'always' ||
        (this.observers.size && state.enforceActions === 'observed'))
    )
      console.warn('Use action');
    this.version++;
    this.notify();
    flush();
  }
}

export function createAtom(_name: string, observed?: Lambda, unobserved?: Lambda): IAtom {
  const atom = new Atom();
  atom.observed = observed && new Set([observed]);
  atom.unobserved = unobserved && new Set([unobserved]);
  return atom;
}
