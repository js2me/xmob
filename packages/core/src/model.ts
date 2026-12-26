import { Injector } from './di.js';
import type { ComponentOptions, ModelType } from './component.js';
import { deferSubscription, failInitialization } from './context.js';
import { _getGlobalState, runInAction } from './graph.js';
import { createRecord } from './objects.js';
import { mountModel } from './mount.js';

export { mountTimer, mountFetch } from './mount.js';

export interface ModelScope<P extends object, M extends object> {
  readonly injector: Injector;
  readonly model: M;
  update(props: P): void;
  destroy(): void;
}

/** Both UI runtimes use the same scoped model and shallow live props. */
export function createModel<P extends object, M extends object>(
  Model: ModelType<P, M>,
  initial: NoInfer<P>,
  options: ComponentOptions & { deferred?: boolean } = {},
): ModelScope<P, M> {
  const injector = new Injector(options.providers, options.injector, options.deferred);
  const props: P = createRecord(Object.prototype, (value) => value);
  // Pass lazy children through without evaluating them outside the model scope.
  const children = Object.getOwnPropertyDescriptor(initial, 'children');
  if (children?.get) Object.defineProperty(props, 'children', { get: children.get });

  function update(next: P) {
    if (injector.destroyed) return;
    runInAction(() => {
      for (const key of Object.keys(props)) {
        if (!Object.hasOwn(next, key)) Reflect.deleteProperty(props, key);
      }
      for (const key of Object.keys(next)) {
        if (key !== 'children' || !children?.get)
          Reflect.set(props, key, Reflect.get(next, key));
      }
    });
  }

  const state = _getGlobalState();
  const previous = state.defer;
  try {
    update(initial);
    if (options.deferred) state.defer = deferSubscription;
    injector.provide([{ provide: Model, useFactory: () => new Model(props) }]);
    const model = injector.get(Model);
    mountModel(injector, model);
    return { injector, model, update, destroy: () => injector.destroy() };
  } catch (error) {
    failInitialization(injector, error);
  } finally {
    state.defer = previous;
  }
}
