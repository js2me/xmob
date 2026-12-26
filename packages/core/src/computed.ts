import {
  Atom,
  atomKind,
  isAtom,
  Reaction,
  _getGlobalState,
  runInAction,
  untracked,
  type IEqualsComparer,
} from './graph.js';
import { compareStructural } from './compare.js';
import { administration, isObservableProp } from './metadata.js';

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
  private tracker: Reaction;
  private value!: T;
  private error: unknown;
  private failed = false;
  private running = false;
  private ready = false;

  constructor(
    private read: () => T,
    private options: IComputedValueOptions<T> = {},
  ) {
    super();
    this.tracker = new Reaction(options.name ?? '', () => {});
    this.tracker.output = this;
    if (!options.keepAlive)
      this.release = () => {
        this.ready = false;
        this.value = undefined as T;
        this.error = undefined;
        this.tracker.detach();
      };
  }

  private evaluate() {
    if (this.running) throw new Error('Computed cycle');
    this.running = true;
    try {
      return this.read();
    } finally {
      this.running = false;
    }
  }

  override refresh = () => {
    const tracker = this.tracker;
    if (this.ready && (!tracker.stale || !tracker.changed())) return;
    try {
      const next = tracker.track(() => this.evaluate()) as T;
      if (
        !this.ready ||
        this.failed ||
        !untracked(() => (this.options.equals ?? Object.is)(this.value, next))
      ) {
        this.value = next;
        this.version++;
      }
      this.failed = false;
      this.error = undefined;
    } catch (error) {
      this.failed = true;
      this.error = error;
      this.version++;
    }
    this.ready = true;
  };

  get() {
    if (this.running) throw new Error('Computed cycle');
    const observer = _getGlobalState().active;
    if (observer?.capture) {
      // A getter may throw during render or change before commit. Subscribe
      // even when the view handled an error, and surface changes on a new render.
      let value: T;
      let rendered = false;
      observer.capture.push(() => {
        this.refresh();
        this.reportObserved();
        return !rendered || this.failed || !Object.is(value, this.value);
      });
      value = untracked(() => this.evaluate());
      rendered = true;
      return value;
    }
    if (!observer && !this.observers.size && !this.options.keepAlive) return this.evaluate();
    this.refresh();
    this.reportObserved();
    if (this.failed) throw this.error;
    return this.value;
  }

  set(value: T) {
    if (!this.options.set) throw new Error('Read-only computed');
    runInAction(() => this.options.set!(value));
  }
}

export const isComputed = (value: unknown): value is IComputedValue<unknown> =>
  isAtom(value) && value[atomKind] === 'computed';
export const isComputedProp = (target: object, key: PropertyKey) =>
  isObservableProp(target, key) && isComputed(administration(target).get(key));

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
  return Object.assign(apply, { options });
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
  return options.kind === 'getter' ? decorator({})(read, options) : new Derived(read, options);
}

export const computed = /* @__PURE__ */ Object.assign(createComputed, {
  struct: computedStruct,
});
