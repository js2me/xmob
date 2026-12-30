import { AnnotationKey, DEV, GraphKey } from './shared.js';
import { runInAction, transaction, state } from './graph.js';

type Fn = (this: any, ...args: any[]) => any;
type Context = ClassMethodDecoratorContext<any, Fn> | ClassFieldDecoratorContext<any, Fn>;

export const enum Wrapper {
  Action = 1,
  Flow,
}

export const wrapAction = (fn: Fn, auto?: boolean) => {
  function wrapped(this: unknown) {
    if (DEV) state.devtools?.trace('action', fn, this, wrapped);
    const batch = auto && state[GraphKey.Active] ? transaction : runInAction;
    return batch(() => (fn as Function).apply(this, arguments));
  }
  if (DEV) state.devtools?.methods.set(wrapped, 'action');
  wrappers.set(wrapped, Wrapper.Action);
  return wrapped;
};

// The same adapter binds both an action and a flow. The annotation carries
// its factory so stores that infer all their methods don't import decorators.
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

export const actionBound: (fn: Fn | undefined, context: Context) => any =
  /* @__PURE__ */ bindMethod(wrapAction);

function createAction(fn: Fn | undefined, context: Context): any;
function createAction<F extends Fn>(fn: F): F;
function createAction<F extends Fn>(name: string, fn: F): F;
function createAction(name: string): typeof action;
function createAction(fn: string | Fn | undefined, second?: Fn | Context): any {
  const handler = typeof fn === 'string' ? (second as Fn) : fn;
  // A field decorator receives undefined and returns an initializer.
  return handler ? wrapAction(handler) : action;
}

export const wrappers = /* @__PURE__ */ new WeakMap<Function, Fn | Wrapper>();

export const isAction = (value: unknown) => wrappers.get(value as Fn) === Wrapper.Action;
export const action = /* @__PURE__ */ Object.assign(createAction, { bound: actionBound });
