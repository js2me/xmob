import { accessors } from './observable.js';
import { isFunction, AtomKey, fail, GraphKey, ReactionKey } from './shared.js';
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

  // Class accessors already supply a context and descriptor. Reuse them
  // without copying the options into a new object for every instance.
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

    // An empty cache has no status. A failed read caches the thrown value
    // (ready = false) until its dependencies change.
    let value: T | undefined;
    let ready: boolean | undefined;

    this[AtomKey.Release] = () => {
      value = ready = undefined;
      tracker.detach();
    };

    this[AtomKey.Refresh] = (observe) => {
      // Temporary links can invalidate the result, but must not pin an
      // external source if React discards the render before subscribing.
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
        try {
          const next = tracker.track(evaluate) as T;
          if (ready && equals(value as T, next, options.equals)) return value;
          ready = true;
          value = next;
        } catch (cause) {
          ready = false;
          value = cause as T;
        }
        this.version++;
      }
      // A captured failure must force another read on commit, including
      // when a getter throws undefined and later returns undefined.
      return ready ? value : {};
    };

    this.get = () => {
      if (reading) fail(3);
      if (!state[GraphKey.Batch]) {
        // A standalone getter needs a batch for its nested reads, but no
        // dependency links of its own unless the result stays cached.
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
