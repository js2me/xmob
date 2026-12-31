import { Atom, type Lambda } from './graph.js';
import { Box, type IObservableValue } from './observable.js';
import { AtomKey, GraphKey, state } from './shared.js';

/** @internal Keeps collection conversion out of query and routing bundles. */
export const signal = <T>(value: T): IObservableValue<T> => new Box(value);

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
