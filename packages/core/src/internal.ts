import { Atom, type Lambda } from './graph.js';
import { createBox, type IObservableValue } from './observable.js';
import { AtomKey, GraphKey, state } from './shared.js';

/** @internal Keeps collection conversion out of query and routing bundles.
 * [**documentation**](https://js2me.github.io/xmob/api/to-js.html#return-value)
 */
export const signal = <T>(value: T): IObservableValue<T> => createBox(value);

/** @internal Coalesce renderer notifications until queued reactions have run.
 * [**documentation**](https://js2me.github.io/xmob/api/reaction-class.html#methods)
 */
export function createBatchScheduler(flush: Lambda): Lambda {
  // Reuse an unobserved atom to flush renderer callbacks after all cross-bundle reactions.
  const entry = new Atom();
  let queued = false;
  entry[AtomKey.Release] = () => {
    queued = false;
    flush();
  };
  return () => {
    const batch = state[GraphKey.Batch];
    if (!batch) flush();
    else if (!queued) {
      queued = true;
      batch.push(entry);
    }
  };
}
