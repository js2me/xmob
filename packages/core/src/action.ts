import { runInAction, transaction, _isComputingDerivation } from './graph.js';

type Fn = (this: any, ...args: any[]) => any;
type Context = ClassMethodDecoratorContext<any, Fn> | ClassFieldDecoratorContext<any, Fn>;
const actions = new WeakSet<Fn>();

export const isAction = (value: unknown) => actions.has(value as Fn);

export function wrapAction(fn: Fn, auto = false) {
  function wrapped(this: unknown, ...args: any[]) {
    const batch = auto && _isComputingDerivation() ? transaction : runInAction;
    return batch(() => fn.apply(this, args));
  }
  actions.add(wrapped);
  return wrapped;
}

function decorate(fn: Fn | undefined, context: Context, bind: boolean): any {
  if (context.kind === 'field')
    return function (this: unknown, initial: Fn) {
      return wrapAction(bind ? initial.bind(this) : initial);
    };
  if (!bind) return wrapAction(fn!);
  context.addInitializer(function (this: any) {
    this[context.name] = wrapAction(fn!.bind(this));
  });
}

export function actionBound(fn: Fn | undefined, context: Context): any {
  return decorate(fn, context, true);
}

function createAction(fn: Fn | undefined, context: Context): any;
function createAction<F extends Fn>(fn: F): F;
function createAction<F extends Fn>(name: string, fn: F): F;
function createAction(name: string): typeof createAction;
function createAction(fn: string | Fn | undefined, second?: Fn | Context): any {
  if (typeof fn === 'string') return second ? wrapAction(second as Fn) : createAction;
  return second ? decorate(fn, second as Context, false) : wrapAction(fn!);
}
export const action = /* @__PURE__ */ Object.assign(createAction, { bound: actionBound });
