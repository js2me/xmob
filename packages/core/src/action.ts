import { DEV, GraphKey } from './shared.js';
import { runInAction, transaction, state } from './graph.js';

type Fn = (this: any, ...args: any[]) => any;
type Context = ClassMethodDecoratorContext<any, Fn> | ClassFieldDecoratorContext<any, Fn>;

export const enum Wrapper {
  Action = 1,
  Flow,
}

// Cache auto actions by their original method. A wrapped function is a key
// too, tagged with its kind so inferring an action never wraps it a second time.
export function wrapAction(fn: Fn, auto?: boolean) {
  if (auto) {
    const cached = wrappers.get(fn);
    if (cached) return typeof cached === 'function' ? cached : fn;
    wrappers.set(fn, wrapped);
  }

  function wrapped(this: unknown, ...args: any[]) {
    if (DEV) state.devtools?.trace('action', fn, this, wrapped);
    const batch = auto && state[GraphKey.Active] ? transaction : runInAction;
    return batch(() => fn.apply(this, args));
  }
  if (DEV) state.devtools?.methods.set(wrapped, 'action');
  wrappers.set(wrapped, Wrapper.Action);
  return wrapped;
}

export function actionBound(fn: Fn | undefined, context: Context): any {
  if (!fn)
    return function (this: unknown, initial: Fn) {
      return wrapAction(initial.bind(this));
    };
  context.addInitializer(function (this: any) {
    this[context.name] = wrapAction(fn.bind(this));
  });
}

export function action(fn: Fn | undefined, context: Context): any;
export function action<F extends Fn>(fn: F): F;
export function action<F extends Fn>(name: string, fn: F): F;
export function action(name: string): typeof action;
export function action(fn: string | Fn | undefined, second?: Fn | Context): any {
  if (typeof fn === 'string') fn = second as Fn;
  // A field decorator receives undefined and returns an initializer.
  if (fn) return wrapAction(fn);
  return action;
}

export const wrappers = /* @__PURE__ */ new WeakMap<Function, Fn | Wrapper>();

export const isAction = (value: unknown) => wrappers.get(value as Fn) === Wrapper.Action;
action.bound = actionBound;
