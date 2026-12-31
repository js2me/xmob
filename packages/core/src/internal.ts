import { Atom, AtomKind, atomKind, type Lambda, type Reaction } from './graph.js';
import type { IObservableValue } from './observable.js';
import { AtomKey, DEV, GraphKey, ReactionKey, state } from './shared.js';

/** @internal Keeps collection conversion out of query and routing bundles. */
export const signal = <T>(value: T): IObservableValue<T> => {
  const atom = new Atom() as Atom & IObservableValue<T>;
  (atom as { [atomKind]: AtomKind })[atomKind] = AtomKind.Box;
  if (DEV) state.devtools?.callback?.(atom, value);
  atom.get = () => {
    atom[AtomKey.Read]();
    return value;
  };
  atom.set = (next) => {
    if (!Object.is(value, next)) {
      value = next;
      if (DEV) state.devtools?.callback?.(atom, value);
      atom.reportChanged();
    }
  };
  return atom;
};

/** @internal Coalesce renderer notifications until queued reactions have run. */
export function createBatchScheduler(flush: Lambda): Lambda {
  // Reuse an unobserved atom to flush renderer callbacks after all cross-bundle reactions.
  const entry = new Atom();
  entry[AtomKey.Release] = flush;
  return () => {
    const batch = state[GraphKey.Batch];
    if (batch) batch.add(entry);
    else flush();
  };
}

/** @internal Check source presence without constructing a diagnostic snapshot. */
export const hasSources = (reader: Reaction) => !!reader[ReactionKey.Sources].size;
