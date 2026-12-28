import { DEV, state } from './shared.js';
import { inject, Injector, type InjectOptions, type Token } from './di.js';
import type { ComponentOptions, ModelType } from './component.js';
import { failInitialization, type Lookup, type Setup } from './context.js';
import { renderStatic, runInAction } from './graph.js';
import { createRecord } from './objects.js';
import type { Renderer } from './devtools-protocol.js';
import { afterMount, mountModel } from './mount.js';

export { renderStatic };
export { mountTimer, mountFetch } from './mount.js';

export interface ModelScope<P extends object, M extends object> {
  readonly injector: Injector;
  readonly model: M;
  update(props: P): void;
  destroy(): void;
}

/**
 * @internal Read from the enclosing model without creating a child scope.
 * A speculative render may construct a lazy provider but must not start it.
 */
export function prepareView(owner: Injector | undefined) {
  const tasks: Setup = new Set();
  let mounted = false;
  function activate() {
    mounted = true;
    if (!tasks.size || !owner || owner.destroyed) return;
    owner.activate();
    for (const start of tasks) {
      if (owner.destroyed) break;
      start();
    }
    tasks.clear();
  }
  function read<T>(token: Token<T>, options?: InjectOptions) {
    if (!owner) return inject(token, options);
    const value = (owner.get as Lookup)(token, options, tasks);
    // Solid can evaluate a JSX expression for the first time after mount.
    if (mounted) activate();
    return value;
  }
  return {
    inject: read as typeof inject,
    activate,
    get needsActivation() {
      return tasks.size > 0;
    },
  };
}

/** Both UI runtimes use the same scoped model and shallow live props. */
export function createModel<P extends object, M extends object>(
  Model: ModelType<P, M>,
  initial: NoInfer<P>,
  options: ComponentOptions & { deferred?: boolean } = {},
  renderer?: Renderer,
): ModelScope<P, M> {
  const injector = new Injector(Model.providers, options.injector, options.deferred);
  const props: P = createRecord(Object.prototype);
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
    if (options.providers) injector.provide(options.providers);
    update(initial);
    injector.provide([{ provide: Model, useFactory: () => new Model(props) }]);
    const model = options.deferred
      ? renderStatic(() => injector.get(Model))
      : injector.get(Model);
    if (DEV && state.devtools) {
      afterMount(injector, () =>
        state.devtools?.mount({
          name: Model.name || 'Anonymous',
          renderer: renderer ?? 'Model',
          model,
          props,
          owner: injector,
          run: (fn) => injector.run(() => runInAction(fn)),
        }),
      );
    }
    mountModel(injector, model);
    return { injector, model, update, destroy: () => injector.destroy() };
  } catch (error) {
    failInitialization(injector, error);
  }
}
