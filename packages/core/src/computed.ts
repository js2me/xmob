import {
  Atom,
  atomKind,
  equals,
  isAtom,
  Reaction,
  state,
  runInAction,
  untracked,
  type IEqualsComparer,
} from './graph.js';
import { compareStructural } from './compare.js';
import { administration, registry } from './metadata.js';

export interface IComputedValueOptions<T> {
  name?: string;
  equals?: IEqualsComparer<T>;
  set?: (value: T) => void;
  keepAlive?: boolean;
}

export interface IComputedValue<T> {
  get(): T;
}
export interface IWritableComputedValue<T> extends IComputedValue<T> {
  set(value: T): void;
}

export class Derived<T> extends Atom {
  override readonly [atomKind] = 'computed';
  declare get: () => T;
  declare set: (value: T) => void;

  constructor(read: () => T, options: IComputedValueOptions<T> = {}) {
    super();
    const tracker = new Reaction(options.name ?? '', () => {});
    tracker.output = this;
    // A failed read caches the thrown value until its dependencies change.
    let value: T;
    let ready: boolean, running: boolean, failed: boolean;

    const evaluate = () => {
      running = true;
      try {
        return read();
      } finally {
        running = false;
      }
    };

    if (!options.keepAlive)
      this.release = () => {
        ready = false;
        value = undefined as T;
        tracker.detach();
      };

    this.refresh = () => {
      if (!ready || (tracker.stale && tracker.changed())) {
        try {
          const next = tracker.track(evaluate) as T;
          if (!failed && ready && equals(value, next, options.equals)) return;
          failed = false;
          value = next;
        } catch (cause) {
          failed = true;
          value = cause as T;
        }
        this.version++;
        ready = true;
      }
    };

    this.get = () => {
      if (running) throw Error('Circular computed');
      const observer = state.active;
      if (observer?.capture) {
        // If the render catches an exception, the sentinel still forces
        // another read at commit, even if the new result is undefined.
        let snapshot: unknown = {};
        observer.capture.push(() => {
          this.refresh!();
          this.reportObserved();
          return failed || !Object.is(value, snapshot);
        });
        return (snapshot = untracked(evaluate));
      }
      // Only non-keepAlive computations have a release callback.
      if (!observer && !this.observers.size && this.release) return evaluate();
      this.refresh!();
      this.reportObserved();
      if (failed) throw value;
      return value;
    };

    this.set = (next) => {
      if (!options.set) throw Error('No setter');
      runInAction(() => options.set!(next));
    };
  }
}

export const isComputed = (value: unknown): value is IComputedValue<unknown> =>
  isAtom(value) && value[atomKind] === 'computed';
export const isComputedProp = (target: object, key: PropertyKey) =>
  isComputed(registry.get(target)?.get(key));

type Getter = (this: any) => any;

function decorator(options: IComputedValueOptions<any>) {
  function apply(get: Getter, context: ClassGetterDecoratorContext) {
    const key = context.name;
    context.addInitializer(function (this: any) {
      administration(this).set(key, new Derived(get.bind(this), options));
    });
    return function (this: any) {
      return (administration(this).get(key) as Derived<any>).get();
    };
  }
  apply.options = options;
  return apply;
}

export const computedStruct = /* @__PURE__ */ decorator({ equals: compareStructural });

function createComputed(get: Getter, context: ClassGetterDecoratorContext): Getter;
function createComputed<T>(options: IComputedValueOptions<T>): ReturnType<typeof decorator>;
function createComputed<T>(
  read: () => T,
  options: IComputedValueOptions<T> & { set(value: T): void },
): IWritableComputedValue<T>;
function createComputed<T>(
  read: () => T,
  options?: IComputedValueOptions<T>,
): IComputedValue<T>;
function createComputed(read: Getter | IComputedValueOptions<any>, options: any = {}): any {
  if (typeof read !== 'function') return decorator(read);
  if (options.addInitializer) return decorator({})(read, options);
  return new Derived(read, options);
}

export const computed = /* @__PURE__ */ Object.assign(createComputed, {
  struct: computedStruct,
});
