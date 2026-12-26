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

let active: Reaction | undefined;
const state = {
  inBatch: 0,
  pendingReactions: [] as Reaction[],
  isRunningReactions: false,
};

export const _getGlobalState = () => state;
export const _isComputingDerivation = () => !!active;

function flush() {
  const queue = state.pendingReactions;
  if (state.inBatch || state.isRunningReactions || !queue.length) return;
  state.isRunningReactions = true;
  try {
    let rounds = 0;
    while (queue.length) {
      if (++rounds > 100) {
        for (const r of queue.splice(0)) r.stale = false;
        throw new Error('Reaction cycle');
      }
      for (const r of queue.splice(0)) r.runReaction_();
    }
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
  const previous = active;
  active = undefined;
  try {
    return fn();
  } finally {
    active = previous;
  }
}

export function runInAction<T>(fn: () => T): T {
  return untracked(() => transaction(fn));
}

export class Atom implements IAtom {
  version = 0;
  observers = new Set<Reaction>();
  observed?: Set<Lambda>;
  unobserved?: Set<Lambda>;
  refresh?: Lambda;
  release?: Lambda;

  reportObserved() {
    const observer = active;
    if (!observer || observer.disposed) return false;
    if (!this.observers.size) this.observed?.forEach((fn) => untracked(fn));
    this.observers.add(observer);
    observer.sources.set(this, this.version);
    return true;
  }

  // Propagate dirtiness immediately. Values are checked lazily when a consumer reads.
  notify() {
    for (const r of this.observers) {
      if (r.stale) continue;
      r.stale = true;
      if (r.output) r.output.notify();
      else state.pendingReactions.push(r);
    }
  }

  reportChanged() {
    this.version++;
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
  stale = false;
  disposed = false;
  output?: Atom;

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

  runReaction_() {
    if (!this.disposed && this.stale && this.changed()) {
      this.stale = true;
      this.invalidate();
    }
  }

  track<T>(fn: () => T): T | undefined {
    if (this.disposed) return;
    return transaction(() => {
      const previous = active;
      const old = this.sources;
      this.sources = new Map();
      this.stale = false;
      active = this;
      try {
        return fn();
      } catch (error) {
        if (!this.onError) throw error;
        untracked(() => this.onError!(error, this));
      } finally {
        active = previous;
        this.detach(old);
      }
    });
  }

  detach(old = this.sources) {
    for (const atom of old.keys()) {
      if (old !== this.sources && this.sources.has(atom)) continue;
      if (atom.observers.delete(this) && !atom.observers.size) {
        atom.release?.();
        atom.unobserved?.forEach((fn) => untracked(fn));
      }
    }
    old.clear();
  }

  dispose() {
    this.disposed = true;
    this.detach();
  }

  [Symbol.dispose]() {
    this.dispose();
  }
}
