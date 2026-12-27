// MobX integrations such as yummies/mobx import these internals even for
// ordinary store helpers. This entry keeps DI out of dynamic namespace lookups.
import { state } from './shared.js';

export * from './store.js';
export { $mobx } from './shared.js';
export const _getGlobalState = () => state;
export const _isComputingDerivation = () => !!state.active;
