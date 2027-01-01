import { AnnotationKey, DEV, GraphKey } from './shared.js';
import { runInAction, transaction, state } from './graph.js';

type Fn = (this: any, ...args: any[]) => any;
type Context = ClassMethodDecoratorContext<any, Fn> | ClassFieldDecoratorContext<any, Fn>;

export const enum Wrapper {
  Action = 1,
  Flow,
}

// Store inference uses the shared wrapper without importing decorators.
export function bindMethod(wrap: (fn: any) => any) {
  function bound(fn: Fn | undefined, context: Context): any {
    const key = context.name;
    if (fn)
      return void context.addInitializer(function (this: any) {
        this[key] = wrap(fn.bind(this));
      });
    return function (this: any, value: Fn) {
      return wrap(value.bind(this));
    };
  }
  bound[AnnotationKey.Wrap] = wrap;
  return bound;
}

export const wrapAction = (fn: Fn, auto?: boolean) => {
  function wrapped(this: unknown) {
    const batch = auto && state[GraphKey.Active] ? transaction : runInAction;
    if (DEV ? process.env.NODE_ENV !== 'production' : false)
      state.devtools?.trace('action', fn, this, wrapped, undefined, {
        args: arguments,
        transactionOnly: batch === transaction,
      });
    return batch(() => (fn as Function).apply(this, arguments));
  }
  if (DEV ? process.env.NODE_ENV !== 'production' : false)
    state.devtools?.methods.set(wrapped, 'action');
  wrappers.set(wrapped, Wrapper.Action);
  return wrapped;
};

function createAction(fn: Fn | undefined, context: Context): any;
function createAction<F extends Fn>(fn: F): F;
function createAction<F extends Fn>(name: string, fn: F): F;
function createAction(name: string): typeof action;
function createAction(fn: string | Fn | undefined, second?: Fn | Context): any {
  const handler = typeof fn === 'string' ? (second as Fn) : fn;
  // An undefined handler is a field decorator: return its initializer.
  return handler ? wrapAction(handler) : action;
}

export const wrappers = /* @__PURE__ */ new WeakMap<Function, Fn | Wrapper>();

export const isAction = (value: unknown) => wrappers.get(value as Fn) === Wrapper.Action;
export const actionBound: (fn: Fn | undefined, context: Context) => any =
  /* @__PURE__ */ bindMethod(wrapAction);
export const action = /* @__PURE__ */ Object.assign(createAction, { bound: actionBound });
