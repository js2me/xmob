/// <reference lib="esnext.disposable" preserve="true" />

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

// Separately bundled applications in the same realm share synchronous tracking only.
const graphKey = Symbol.for('@xmob/graph/v1');
const initial = {
  active: undefined as Reaction | undefined,
  inBatch: 0,
  revision: 0,
  actions: 0,
  enforceActions: 'never' as 'never' | 'always' | 'observed',
  pendingReactions: [] as Reaction[],
  // A rendering host can stage the first run of newly created subscriptions.
  defer: undefined as ((start: Lambda, stop: Lambda) => void) | undefined,
  isRunningReactions: false,
};

const state: typeof initial = ((globalThis as any)[graphKey] ??= initial);

export function configure(options: { enforceActions?: typeof state.enforceActions }) {
  if (options.enforceActions) state.enforceActions = options.enforceActions;
}

export const _getGlobalState = () => state;
export const _isComputingDerivation = () => !!state.active;

function flush() {
  const queue = state.pendingReactions;
  if (state.inBatch || state.isRunningReactions || !queue.length) return;
  state.isRunningReactions = true;
  try {
    let rounds = 0;
    const errors: unknown[] = [];
    while (queue.length) {
      if (++rounds > 100) {
        for (const r of queue.splice(0)) r.stale = false;
        throw new Error('Reaction cycle');
      }
      for (const r of queue.splice(0)) {
        try {
          r.runReaction_();
        } catch (error) {
          errors.push(error);
        }
      }
    }
    if (errors.length) throw errors[0];
  } finally {
    state.isRunningReactions = false;
  }
}

export function transaction<T>(fn: () => T, context?: unknown): T {
  state.inBatch++;
  try {
    return fn.call(context);
  } finally {
    state.inBatch--;
    flush();
  }
}

export function untracked<T>(fn: () => T): T {
  const previous = state.active;
  state.active = undefined;
  try {
    return fn();
  } finally {
    state.active = previous;
  }
}

export function runInAction<T>(fn: () => T): T {
  return transaction(() => {
    state.actions++;
    try {
      return untracked(fn);
    } finally {
      state.actions--;
    }
  });
}

// Cross-bundle inspection cannot rely on instanceof.
export const atomKind = Symbol.for('@xmob/atom/v1');
export function isAtom(value: unknown): value is Atom {
  return value != null && Object.hasOwn(value, atomKind);
}

export class Atom implements IAtom {
  readonly [atomKind]: string = 'atom';
  version = 0;
  observers = new Set<Reaction>();
  observed?: Set<Lambda>;
  unobserved?: Set<Lambda>;
  refresh?: Lambda;
  release?: Lambda;

  reportObserved() {
    const observer = state.active;
    if (!observer || observer.disposed) return false;
    if (observer.capture) {
      const version = this.version;
      observer.capture.push(() => this.reportObserved() && this.version !== version);
      return true;
    }
    if (!this.observers.size) this.observed?.forEach((fn) => untracked(fn));
    this.observers.add(observer);
    observer.sources.set(this, this.version);
    return true;
  }

  // Propagate dirtiness immediately. Values are checked lazily when a consumer reads.
  notify() {
    for (const r of this.observers) {
      // New dependencies take effect after tracking. A first read followed by a
      // write (e.g. attaching a DOM ref) must not schedule its own observer.
      if (r.stale || (r.prior && !r.prior.has(this))) continue;
      r.stale = true;
      if (r.output) r.output.notify();
      else state.pendingReactions.push(r);
    }
  }

  reportChanged() {
    if (
      !state.actions &&
      (state.enforceActions === 'always' ||
        (state.enforceActions === 'observed' && this.observers.size))
    ) {
      console.warn('Changing observable state outside an action');
    }
    this.version++;
    state.revision++;
    this.notify();
    flush();
  }
}

export function createAtom(_name: string, observed?: Lambda, unobserved?: Lambda): IAtom {
  const atom = new Atom();
  if (observed) atom.observed = new Set([observed]);
  if (unobserved) atom.unobserved = new Set([unobserved]);
  return atom;
}

export class Reaction implements IReactionPublic {
  sources = new Map<Atom, number>();
  prior?: Map<Atom, number>;
  stale = false;
  disposed = false;
  output?: Atom;
  // Collect reads without pinning a speculative render to its data sources.
  // Replaying each read reports whether the rendered value may have changed.
  capture?: Array<() => boolean>;

  constructor(
    readonly name: string,
    private invalidate: Lambda,
    private onError?: (error: any, reaction: Reaction) => void,
  ) {}

  // A computed can be dirty yet equal to its previous value.
  changed() {
    this.stale = false;
    for (const [atom, version] of this.sources) {
      atom.refresh?.();
      if (atom.version !== version) return true;
    }
    return false;
  }

  schedule_() {
    if (this.stale || this.disposed) return;
    this.stale = true;
    state.pendingReactions.push(this);
    flush();
  }

  runReaction_() {
    if (!this.disposed && this.stale && (!this.sources.size || this.changed())) {
      this.stale = true;
      this.invalidate();
    }
  }

  track<T>(fn: () => T): T | undefined {
    if (this.disposed) return;
    return transaction(() => {
      const previous = state.active;
      const old = (this.prior = this.sources);
      this.sources = new Map();
      this.stale = false;
      state.active = this;
      try {
        return fn();
      } catch (error) {
        if (!this.onError) throw error;
        untracked(() => this.onError!(error, this));
      } finally {
        state.active = previous;
        this.prior = undefined;
        this.detach(old);
      }
    });
  }

  detach(old = this.sources) {
    let errors: unknown[] | undefined;
    function release(fn: Lambda) {
      try {
        untracked(fn);
      } catch (error) {
        (errors ??= []).push(error);
      }
    }
    for (const atom of old.keys()) {
      if (old !== this.sources && this.sources.has(atom)) continue;
      if (atom.observers.delete(this) && !atom.observers.size) {
        if (atom.release) release(atom.release);
        atom.unobserved?.forEach(release);
      }
    }
    old.clear();
    if (errors) throw errors[0];
  }

  dispose() {
    this.disposed = true;
    this.detach();
  }

  [Symbol.dispose]() {
    this.dispose();
  }
}
