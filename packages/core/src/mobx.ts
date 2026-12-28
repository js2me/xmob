// MobX integrations such as yummies/mobx import these internals even for
// ordinary store helpers. This entry keeps DI out of dynamic namespace lookups.
import { lookup } from './metadata.js';
import { GraphKey, state } from './shared.js';

export * from './store.js';
export { $mobx } from './shared.js';

// yummies/mobx temporarily sets inBatch to zero while draining the live queue.
// Keep its override separate from the owner of the transaction's cache.
function compatibilityState() {
  let override: number | undefined;
  const inBatch = () => (state[GraphKey.Batch] ? 1 : 0);
  return {
    pendingReactions: state[GraphKey.Queue],
    isRunningReactions: false,
    get inBatch(): number {
      return override ?? inBatch();
    },
    set inBatch(value: number) {
      override = value === inBatch() ? undefined : value;
    },
    get active() {
      return state[GraphKey.Active];
    },
    get actions() {
      return state[GraphKey.Actions];
    },
    get context() {
      return state[GraphKey.Context];
    },
    fields: { get: lookup, has: (target: object) => !!lookup(target) },
    get enforceActions() {
      return state.enforceActions;
    },
    set enforceActions(value) {
      state.enforceActions = value;
    },
  };
}

const graph = state as typeof state & { compat?: ReturnType<typeof compatibilityState> };
export const _getGlobalState = () => (graph.compat ??= compatibilityState());
export const _isComputingDerivation = () => !!state[GraphKey.Active];
