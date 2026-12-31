import { DEV, state, hasOwn, defineProperty } from './shared.js';
import { Injector } from './di.js';
import { bindInjection, inject } from './inject.js';
import type { ComponentOptions, ModelType } from './component.js';
import { disposeAll, failInitialization, type Setup } from './context.js';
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
 * @internal Lookups use the enclosing model. Fresh instances belong to this render.
 * A speculative render can construct a model but must not start it.
 * [**documentation**](https://js2me.github.io/xmob/api/component.html#lifetime)
 */
export function prepareView(owner: Injector | undefined, onCleanup?: (fn: () => void) => void) {
  const models: Injector[] = [];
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
  return {
    inject: owner
      ? bindInjection(
          () => owner,
          tasks,
          () => {
            // Solid may evaluate lazy JSX after mount.
            if (mounted) activate();
          },
          () => {
            const child = new Injector(undefined, owner, !mounted);
            if (!mounted) tasks.add(() => child.activate());
            // Solid cleans up each expression; React cleans up the entire render.
            if (onCleanup) onCleanup(() => child.destroy());
            else models.push(child);
            return child;
          },
        )
      : inject,
    activate,
    release: () => disposeAll(models),
    get needsActivation() {
      return tasks.size > 0;
    },
  };
}

/** Configure the explicit parent and local providers for one model instance.
 * [**documentation**](https://js2me.github.io/xmob/api/create-model.html#parameters)
 */
export interface ModelOptions extends Pick<ComponentOptions, 'injector' | 'providers'> {
  /** Postpone startup until the renderer commits this model.
   * [**documentation**](https://js2me.github.io/xmob/api/create-model.html#parameters)
   */
  deferred?: boolean;
}

/** Both UI runtimes use the same scoped model and shallow live props.
 * [**documentation**](https://js2me.github.io/xmob/api/create-model.html#parameters)
 */
export function createModel<P extends object, M extends object>(
  Model: ModelType<P, M>,
  initial: NoInfer<P>,
  options: ModelOptions = {},
  renderer?: Renderer,
): ModelScope<P, M> {
  const injector = new Injector(undefined, options.injector, options.deferred);
  const props: P = createRecord(Object.prototype);
  // Keep lazy children unevaluated until entering the model scope.
  const children = Object.getOwnPropertyDescriptor(initial, 'children');
  if (children?.get) defineProperty(props, 'children', { get: children.get });

  function update(next: P) {
    if (injector.destroyed) return;
    runInAction(() => {
      for (const key of Object.keys(props)) {
        if (!hasOwn(next, key)) Reflect.deleteProperty(props, key);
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
