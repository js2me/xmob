import { DEV, GraphKey } from './shared.js';
import { runInAction, transaction, state } from './graph.js';

type Fn = (this: any, ...args: any[]) => any;
type Context = ClassMethodDecoratorContext<any, Fn> | ClassFieldDecoratorContext<any, Fn>;

// Share auto actions by the original method. Bound functions have distinct
// identities so their receivers can never leak across instances.
const methods = /* @__PURE__ */ new WeakMap<Fn, Fn>();
export function wrapAction(fn: Fn, auto?: boolean) {
  if (auto) {
    const cached = methods.get(fn);
    if (cached) return cached;
    methods.set(fn, wrapped);
  }

  function wrapped(this: unknown, ...args: any[]) {
    if (DEV) state.devtools?.trace('action', fn, this, wrapped);
    const batch = auto && state[GraphKey.Active] ? transaction : runInAction;
    return batch(() => fn.apply(this, args));
  }
  if (DEV) state.devtools?.methods.set(wrapped, 'action');
  actions.add(wrapped);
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

const actions = new WeakSet<Fn>();

export const isAction = (value: unknown) => actions.has(value as Fn);
action.bound = actionBound;
