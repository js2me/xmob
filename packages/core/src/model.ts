import { createInjector, type Injector } from './di.js';
import type { ComponentOptions, ModelType } from './component.js';
import { runInAction } from './graph.js';
import { createRecord } from './objects.js';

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
  options: ComponentOptions = {},
): ModelScope<P, M> {
  const injector = createInjector(options.providers, options.injector);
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

  try {
    update(initial);
    injector.provide([{ provide: Model, useFactory: () => new Model(props) }]);
    return { injector, model: injector.get(Model), update, destroy: () => injector.destroy() };
  } catch (error) {
    try {
      injector.destroy();
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        'Model initialization and cleanup failed',
      );
    }
    throw error;
  }
}
