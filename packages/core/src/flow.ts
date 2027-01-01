import { bindMethod, Wrapper, wrappers } from './action.js';
import { DEV, state } from './shared.js';
import { runInAction } from './graph.js';
import type { CancellablePromise } from './effects.js';

type GeneratorFn = (...args: any[]) => Generator;
export const isFlow = (fn: unknown) => wrappers.get(fn as Function) === Wrapper.Flow;

export class FlowCancellationError extends Error {
  constructor() {
    super('FLOW_CANCELLED');
  }
}
export const isFlowCancellationError = (error: unknown): error is FlowCancellationError =>
  error instanceof FlowCancellationError;

export const flowResult = <T>(result: Generator<any, T, any> | CancellablePromise<T>) =>
  result as CancellablePromise<T>;

export const flowBound: (
  fn: GeneratorFn,
  context: ClassMethodDecoratorContext<any, GeneratorFn>,
) => void = /* @__PURE__ */ bindMethod(wrapFlow);

export function wrapFlow(
  fn: GeneratorFn,
  context: ClassMethodDecoratorContext<any, GeneratorFn>,
): any;
export function wrapFlow<Args extends any[], T>(
  fn: (...args: Args) => Generator<any, T, any>,
): (...args: Args) => CancellablePromise<T>;
export function wrapFlow(fn: GeneratorFn): any {
  function execute(this: unknown) {
    if (DEV ? process.env.NODE_ENV !== 'production' : false)
      state.devtools?.trace('flow', fn, this, execute, undefined, { args: arguments });
    const iterator = (fn as Function).apply(this, arguments) as Generator;
    let cancel!: () => void;
    return Object.assign(
      new Promise((resolve, reject) => {
        let done: boolean;
        let yielded: any;
        const step = (method: 'next' | 'throw' | 'return', value?: any) => {
          if (done) return;
          try {
            if (method === 'return') {
              done = true;
              yielded?.cancel?.();
            }
            const result = runInAction(() => iterator[method](value));
            if (done) throw new FlowCancellationError();
            if (result.done) {
              done = true;
              resolve(result.value);
            } else {
              Promise.resolve((yielded = result.value)).then(
                (v) => step('next', v),
                (e) => step('throw', e),
              );
            }
          } catch (error) {
            done = true;
            reject(error);
          }
        };
        cancel = () => step('return');
        step('next');
      }),
      { cancel },
    );
  }
  if (DEV ? process.env.NODE_ENV !== 'production' : false)
    state.devtools?.methods.set(execute, 'flow');
  wrappers.set(execute, Wrapper.Flow);
  return execute;
}

export const flow = /* @__PURE__ */ Object.assign(wrapFlow, { bound: flowBound });
