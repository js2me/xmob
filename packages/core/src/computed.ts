import { accessors } from './observable.js';
import { DEV, isFunction, AtomKey, fail, GraphKey, ReactionKey } from './shared.js';
import {
  Atom,
  AtomKind,
  atomKind,
  equals,
  isAtom,
  Reaction,
  state,
  runInAction,
  transaction,
  type IEqualsComparer,
} from './graph.js';
import { compareStructural } from './compare.js';
import { administration, lookup } from './metadata.js';

export interface IComputedValueOptions<T> {
  name?: string;
  context?: unknown;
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
  override readonly [atomKind] = AtomKind.Computed;
  declare get: () => T;
  declare set: (value: T) => void;

  // Reuse class accessor context/descriptors instead of allocating per-instance options.
  constructor(
    read: () => T,
    options: IComputedValueOptions<T> = {},
    context = options.context,
    { set }: Pick<IComputedValueOptions<T>, 'set'> = options,
  ) {
    super();
    let tracker: Reaction;
    let reading: boolean | undefined;
    const evaluate = () => {
      reading = true;
      try {
        return read.call(context);
      } finally {
        reading = false;
      }
    };

    // Cache failures until dependencies change; ready === undefined means uninitialized.
    let value: T | undefined;
    let ready: boolean | undefined;

    this[AtomKey.Release] = () => {
      value = ready = undefined;
      tracker.detach();
    };

    this[AtomKey.Refresh] = (observe) => {
      // Speculative reads invalidate results without starting external subscriptions.
      if (!tracker) {
        tracker = new Reaction(options.name ?? '', evaluate);
        tracker[ReactionKey.Output] = this;
      }
      if (ready == null) state[GraphKey.Batch]!.add(this);
      if (options.keepAlive && this[AtomKey.Release] && !state[GraphKey.Capturing]) {
        this[AtomKey.Release] = undefined;
        observe = true;
      }

      if (ready == null || ((tracker.stale || observe) && tracker.changed(observe))) {
        // The inner NODE_ENV check is folded locally by esbuild. DEV protects raw browser imports.
        // Snapshot the previous subscription before track replaces it. Publish only
        // when this computed actually advances its output version.
        if (DEV ? process.env.NODE_ENV !== 'production' : false)
          state.devtools?.derive?.(tracker, this);
        try {
          const next = tracker.track(evaluate) as T;
          if (ready && equals(value as T, next, options.equals)) {
            if (DEV ? process.env.NODE_ENV !== 'production' : false)
              state.devtools?.discard?.(this);
            return value;
          }
          ready = true;
          value = next;
        } catch (cause) {
          ready = false;
          value = cause as T;
        }
        this.version++;
        if (DEV ? process.env.NODE_ENV !== 'production' : false)
          state.devtools?.publish?.(this);
      }
      // Force a retry on commit even when a thrown and returned value are both undefined.
      return ready ? value : {};
    };

    this.get = () => {
      if (reading) fail(3);
      if (!state[GraphKey.Batch]) {
        // Batch standalone reads without retaining dependencies unless the result stays cached.
        if (ready == null || tracker.stale)
          return transaction(ready == null && !options.keepAlive ? evaluate : this.get);
      } else if (!this.reportObserved()) this[AtomKey.Refresh]!();
      if (!ready) throw value;
      return value as T;
    };
    this.set = (next) => {
      if (!set) fail(4);
      runInAction(() => set.call(context, next));
    };
  }
}

export const isComputed = (value: unknown): value is IComputedValue<unknown> =>
  isAtom(value) && value[atomKind] === AtomKind.Computed;
export const isComputedProp = (target: object, key: PropertyKey) =>
  isComputed(lookup(target)?.get(key));

type Getter = (this: any) => any;

function decorator(options?: IComputedValueOptions<any>) {
  function apply(get: Getter, context: ClassGetterDecoratorContext) {
    const key = context.name;
    context.addInitializer(function (this: any) {
      administration(this).set(key, new Derived(get.bind(this), options));
    });
    return accessors(key).get;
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
function createComputed(read: Getter | IComputedValueOptions<any>, options?: any): any {
  if (!isFunction(read)) return decorator(read);
  if (options?.addInitializer) return decorator()(read, options);
  return new Derived(read, options);
}

export const computed = /* @__PURE__ */ Object.assign(createComputed, {
  struct: computedStruct,
});
