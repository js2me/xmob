// Keep DI outside compatibility entry points used by MobX integrations.
import { lookup } from './metadata.js';
import { GraphKey, state } from './shared.js';

export * from './store.js';
export { $mobx } from './shared.js';

// yummies/mobx clears inBatch while draining; preserve transaction cache ownership.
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
