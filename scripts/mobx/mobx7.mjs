import * as mobx from 'mobx7';
export * from 'mobx7';

// Restore the annotation and comparer names used in the shared tests.
Object.assign(mobx.observable, {
  ref: mobx.observableRef,
  shallow: mobx.observableShallow,
  struct: mobx.observableStruct,
});
mobx.computed.struct = mobx.computedStruct;
mobx.action.bound = mobx.actionBound;
export const comparer = {
  default: mobx.compareDefault,
  identity: mobx.compareIdentity,
  shallow: mobx.compareShallow,
  structural: mobx.compareStructural,
};
