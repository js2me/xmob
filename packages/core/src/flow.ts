import { runInAction } from './graph.js';
import type { CancellablePromise } from './effects.js';

export class FlowCancellationError extends Error {
  constructor() {
    super('FLOW_CANCELLED');
  }
}
export const isFlowCancellationError = (error: unknown): error is FlowCancellationError =>
  error instanceof FlowCancellationError;

type GeneratorFn = (...args: any[]) => Generator;
const flows = new WeakSet<Function>();
export const isFlow = (fn: unknown) => typeof fn === 'function' && flows.has(fn);

export function flowResult<T>(
  result: Generator<any, T, any> | CancellablePromise<T>,
): CancellablePromise<T> {
  return result as CancellablePromise<T>;
}

function createFlow(
  fn: GeneratorFn,
  context: ClassMethodDecoratorContext<any, GeneratorFn>,
): any;
function createFlow<Args extends any[], T>(
  fn: (...args: Args) => Generator<any, T, any>,
): (...args: Args) => CancellablePromise<T>;
function createFlow(
  fn: GeneratorFn,
  _context?: ClassMethodDecoratorContext<any, GeneratorFn>,
): any {
  function execute(this: unknown, ...args: any[]) {
    const iterator = fn.apply(this, args);
    let done = false;
    let yielded: any;
    let cancel!: () => void;
    const promise = new Promise((resolve, reject) => {
      function step(method: 'next' | 'throw', value?: any) {
        if (done) return;
        try {
          const result = runInAction(() => iterator[method](value));
          if (result.done) {
            done = true;
            resolve(result.value);
          } else {
            yielded = result.value;
            Promise.resolve(yielded).then(
              (v) => step('next', v),
              (e) => step('throw', e),
            );
          }
        } catch (error) {
          done = true;
          reject(error);
        }
      }
      cancel = () => {
        if (done) return;
        done = true;
        try {
          yielded?.cancel?.();
          runInAction(() => iterator.return(undefined));
          reject(new FlowCancellationError());
        } catch (error) {
          reject(error);
        }
      };
      step('next');
    });
    return Object.assign(promise, { cancel });
  }
  flows.add(execute);
  return execute;
}

export function flowBound(
  fn: GeneratorFn,
  context: ClassMethodDecoratorContext<any, GeneratorFn>,
) {
  context.addInitializer(function (this: any) {
    this[context.name] = createFlow(fn.bind(this));
  });
}

export const flow = /* @__PURE__ */ Object.assign(createFlow, { bound: flowBound });
