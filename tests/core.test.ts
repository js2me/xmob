import { expect, test, vi } from 'vitest';
import {
  action,
  actionBound,
  autorun,
  comparer,
  compareShallow,
  compareStructural,
  computed,
  computedStruct,
  extendObservable,
  get,
  has,
  isAction,
  isComputedProp,
  isObservable,
  isObservableArray,
  isObservableMap,
  isObservableObject,
  isObservableProp,
  isObservableSet,
  keys,
  makeAutoObservable,
  makeObservable,
  observable,
  observableRef,
  observableShallow,
  observableStruct,
  reaction,
  Reaction,
  remove,
  runInAction,
  set,
  toJS,
  untracked,
  values,
  when,
} from '@xmob/core';
import { record } from './reactivity/record';

test('assigning a box its own value skips repeated observable checks', () => {
  const inspect = vi.fn(Reflect.getOwnPropertyDescriptor);
  const row = new Proxy(observable({ id: 1 }), { getOwnPropertyDescriptor: inspect });
  const box = observable.box(row);
  inspect.mockClear();
  box.set(box.get());
  expect(inspect).not.toHaveBeenCalled();
  expect(box.get()).toBe(row);
});

test('a deep box compares the original input and converts only accepted writes', () => {
  const visit = vi.fn(Reflect.ownKeys);
  const rejected = { id: 1, rows: [new Proxy<{ n: number }>({ n: 2 }, { ownKeys: visit })] };
  const accepted = { id: 2, rows: [{ n: 3 }] };
  const equals = vi.fn(
    (previous: typeof accepted, next: typeof accepted) => previous.id === next.id,
  );
  const box = observable.box({ id: 1, rows: [{ n: 1 }] }, { equals });
  const previous = box.get();
  box.set(rejected);
  expect(visit).not.toHaveBeenCalled();
  expect(equals.mock.calls[0][1]).toBe(rejected);
  expect(box.get()).toBe(previous);
  box.set(accepted);
  expect(equals).toHaveBeenCalledTimes(2);
  expect(equals.mock.calls[1][0]).toBe(previous);
  expect(equals.mock.calls[1][1]).toBe(accepted);
  expect(box.get()).not.toBe(accepted);
  expect(isObservable(box.get().rows[0])).toBe(true);
});

test('an excluded setter notifies field and key readers when adding a property', () => {
  const source: { title: string; saved?: string } = {
    set title(value: string) {
      this.saved = value;
    },
  };
  const data = observable(source, { title: false });
  const saved = record(() => data.saved);
  const names = record(() => Object.keys(data));
  data.title = 'one';
  data.title = 'two';
  expect(saved.values).toEqual([undefined, 'one', 'two']);
  expect(names.values).toEqual([['title'], ['title', 'saved']]);
  expect(isObservableProp(data, 'saved')).toBe(true);
});

test.each(['plain', 'action'])(
  'an excluded %s setter notifies field and key readers when deleting a property',
  (kind) => {
    const source: { count?: number; reset?: boolean } = { count: 1 };
    function reset(this: typeof source) {
      delete this.count;
    }
    const setter = kind === 'action' ? action(reset) : reset;
    Object.defineProperty(source, 'reset', { set: setter, configurable: true });
    const data = observable(source, { reset: false });
    const count = record(() => data.count);
    const names = record(() => Object.keys(data));

    data.reset = true;
    expect(isObservableProp(data, 'count')).toBe(false);
    data.count = 2;
    expect(count.values).toEqual([1, undefined, 2]);
    expect(names.values).toEqual([['count'], [], ['count']]);
    expect(Object.getOwnPropertyDescriptor(data, 'reset')?.set).toBe(setter);
  },
);

test('makeAutoObservable handles class getters, bound methods, exclusions and dynamic dependencies', () => {
  class Model {
    visible = true;
    ignored = 0;
    left = 1;
    right = 10;
    get value() {
      return this.visible ? this.left : this.right;
    }
    step() {
      this.left++;
      this.left++;
    }
    constructor() {
      makeAutoObservable(this, { ignored: false }, { autoBind: true });
    }
  }
  const m = new Model();
  const { step } = m;
  expect(isObservableObject(m)).toBe(true);
  expect(isObservableProp(m, 'ignored')).toBe(false);
  expect(isComputedProp(m, 'value')).toBe(true);
  expect(isAction(step)).toBe(true);
  const log: number[] = [];
  const stop = autorun(() => log.push(m.value + m.ignored));
  step();
  m.right++;
  m.visible = false;
  step();
  m.ignored++;
  expect(log).toEqual([1, 3, 11]);
  stop();
});

test('makeAutoObservable registers empty stores and resolves a first field pointing to the store', () => {
  expect(isObservableObject(makeAutoObservable({}))).toBe(true);
  const row: { self?: object } = {};
  row.self = row;
  makeAutoObservable(row);
  expect(row.self).toBe(row);
  expect(isObservableProp(row, 'self')).toBe(true);
});

test('manual annotations and writable computed both batch changes', () => {
  class Pair {
    a = 1;
    b = 2;
    get sum() {
      return this.a + this.b;
    }
    set sum(next: number) {
      this.a = next;
      this.b = 0;
    }
    swap() {
      [this.a, this.b] = [this.b, this.a];
    }
    constructor() {
      makeObservable(this, {
        a: observable,
        b: observable.ref,
        sum: computed,
        swap: action.bound,
      });
    }
  }
  const pair = new Pair();
  const values: number[] = [];
  const double = computed(() => pair.sum * 2, {
    set: (next: number) => {
      pair.sum = next / 2;
    },
  });
  const stop = autorun(() => values.push(double.get()));
  const swap = pair.swap;
  swap();
  double.set(18);
  expect(values).toEqual([6, 18]);
  stop();
});

test('MobX 7 accessors, bound methods, custom comparers and actions work per instance', () => {
  class Selection {
    @observable accessor count = 0;
    @observableRef accessor ref = { n: 1 };
    @observableShallow accessor rows = [{ title: 'one' }];
    @observableStruct accessor filter = { active: true };
    @computed get label() {
      return 'row ' + this.count;
    }
    @computed({ equals: compareShallow }) get parity() {
      return [this.count % 2];
    }
    @computedStruct get deep() {
      return { parity: this.parity };
    }
    @actionBound inc(n: number) {
      this.count++;
      this.count += n - 1;
    }
    @action reset = () => {
      this.count = 0;
    };
  }
  const first = new Selection();
  const second = new Selection();
  expect(isObservable(first.ref)).toBe(false);
  expect(isObservable(first.rows)).toBe(true);
  expect(isObservable(first.rows[0])).toBe(false);
  expect(isComputedProp(first, 'label')).toBe(true);
  expect(isAction(first.reset)).toBe(true);
  const log: number[] = [];
  const stop = autorun(() => log.push(first.deep.parity[0] + Number(first.filter.active)));
  const { inc } = first;
  inc(2);
  first.filter = { active: true };
  inc(1);
  first.reset();
  expect(log).toEqual([1, 2, 1]);
  expect(first.label).toBe('row 0');
  expect(second.count).toBe(0);
  stop();
});

test('deep values, object shape, dynamic properties and array helpers', () => {
  const state = observable<{ list: { n: number }[]; extra?: number }>({ list: [{ n: 1 }] });
  const log: string[] = [];
  const stop = autorun(() =>
    log.push([keys(state).length, state.extra, state.list.map((x) => x.n)].join('/')),
  );
  state.list[0].n++;
  state.list.push({ n: 3 }, { n: 4 });
  state.list.splice(0, 2);
  set(state, 'extra', 1);
  expect(has(state, 'extra')).toBe(true);
  expect(get(state, 'extra')).toBe(1);
  remove(state, 'extra');
  expect(log).toEqual(['1//1', '1//2', '1//2,3,4', '1//4', '2/1/4', '1//4']);
  expect(isObservableArray(state.list)).toBe(true);
  stop();
  const array = observable.array([1, 2]);
  expect(array.remove(2)).toBe(true);
  array.replace([3, 4]);
  expect(array.clear()).toEqual([3, 4]);
  const model = extendObservable({}, { num: 0 });
  expect(isObservableProp(model, 'num')).toBe(true);
});

test('maps track absent keys, key sets and values separately', () => {
  const map = observable.map<string, { n: number }>();
  const reads: (number | undefined)[] = [];
  const sizes: number[] = [];
  const stop1 = autorun(() => reads.push(map.get('one')?.n));
  const stop2 = autorun(() => sizes.push(map.size));
  map.set('two', { n: 2 });
  map.set('one', { n: 1 });
  map.set('one', { n: 3 });
  map.get('one')!.n++;
  expect(values(map)).toEqual([{ n: 2 }, { n: 4 }]);
  map.clear();
  expect(sizes).toEqual([0, 1, 2, 0]);
  expect(reads).toEqual([undefined, 1, 3, 4, undefined]);
  stop1();
  stop2();
});

test('toJS unwraps boxes, nested arrays, maps and sets and preserves back-references', () => {
  const data = observable({
    tags: new Set([1, 2]),
    items: new Map([['a', { name: 'first' }]]),
    self: null as object | null,
  });
  data.self = data;
  expect(isObservableMap(data.items)).toBe(true);
  expect(isObservableSet(data.tags)).toBe(true);
  const plain = toJS(data);
  expect(plain.self).toBe(plain);
  expect(plain.items).toEqual(new Map([['a', { name: 'first' }]]));
  expect(plain.tags).toEqual(new Set([1, 2]));
  expect(isObservable(plain.items.get('a'))).toBe(false);
  expect(toJS(observable.box(3))).toBe(3);
});

test('toJS copies primitive values and defines own fields without inherited setters', () => {
  const key = '__xmobSnapshotSetter';
  const value = Symbol('value');
  const source = observable({ [key]: value, plain: 1, empty: null, big: 2n });
  const setter = vi.fn();
  Object.defineProperty(Object.prototype, key, { set: setter, configurable: true });
  try {
    const plain = toJS(source);
    expect(setter).not.toHaveBeenCalled();
    expect(Object.getOwnPropertyDescriptor(plain, key)).toEqual({
      value,
      writable: true,
      enumerable: true,
      configurable: true,
    });
    expect(plain.plain).toBe(1);
    expect(plain.empty).toBeNull();
    expect(plain.big).toBe(2n);
  } finally {
    Reflect.deleteProperty(Object.prototype, key);
  }
});

test('toJS preserves record getter receivers, enumeration order and proxy traps', () => {
  const source = observable({ first: 1, second: 2 });
  const getter = vi.fn(function (this: typeof source) {
    expect(this).toBe(source);
    Reflect.deleteProperty(this, 'second');
    return 7;
  });
  Object.defineProperty(source, 'first', { get: getter, enumerable: true, configurable: true });
  expect(toJS(source)).toEqual({ first: 7 });
  expect(getter).toHaveBeenCalledOnce();

  const record = observable({ a: 1, b: 2 });
  const ownKeys = vi.fn((target: typeof record) =>
    Reflect.ownKeys(target).filter((key) => key !== 'b'),
  );
  const outer = new Proxy(record, {
    ownKeys,
    get(target, key, receiver) {
      return key === 'a' ? 9 : Reflect.get(target, key, receiver);
    },
  });
  expect(toJS(outer)).toEqual({ a: 9 });
  expect(ownKeys).toHaveBeenCalledOnce();

  const child = observable({ value: 1 });
  const parent = observable({ child, tail: 2 });
  Object.defineProperty(child, 'value', {
    get() {
      parent.tail = 9;
      return 1;
    },
    enumerable: true,
  });
  expect(toJS(parent)).toEqual({ child: { value: 1 }, tail: 2 });
  expect(parent.tail).toBe(9);
});

test('toJS tracks record values and key changes', () => {
  const source = observable<Record<string, number>>({ a: 1 });
  const snapshots: Record<string, number>[] = [];
  const stop = autorun(() => snapshots.push(toJS(source)));
  source.a = 2;
  source.b = 3;
  delete source.a;
  stop();
  expect(snapshots).toEqual([{ a: 1 }, { a: 2 }, { a: 2, b: 3 }, { b: 3 }]);
});

test('extendObservable respects external record proxy descriptor traps', () => {
  const record = observable({ a: 1 });
  const defineProperty = vi.fn(Reflect.defineProperty);
  const outer = new Proxy(record, { defineProperty });
  const model = extendObservable(outer, { b: 2 });
  expect(model.b).toBe(2);
  expect(defineProperty).toHaveBeenCalledWith(record, 'b', expect.any(Object));
});

test('custom equality, untracked reads and actions separate subscriptions from effects', () => {
  const a = observable.box(0);
  const b = observable.box(0);
  const log: number[][] = [];
  const read = action('read', () => b.get());
  const stop = reaction(
    () => [a.get(), untracked(() => b.get()), read()],
    (next) => {
      b.get();
      log.push(next);
    },
    { equals: comparer.shallow, fireImmediately: true },
  );
  b.set(1);
  runInAction(() => {
    a.set(1);
    a.set(2);
  });
  stop();
  a.set(3);
  expect(log).toEqual([
    [0, 0, 0],
    [2, 1, 1],
  ]);
  expect(compareStructural({ list: [{ a: 2 }] }, { list: [{ a: 2 }] })).toBe(true);
  expect(compareShallow([{ a: 2 }], [{ a: 2 }])).toBe(false);
});

test('when supports immediate success, cancellation, timeouts and abort signals', async () => {
  const ready = observable.box(false);
  const fn = vi.fn();
  const pending = when(() => ready.get());
  when(() => ready.get(), fn);
  ready.set(true);
  await pending;
  ready.set(false);
  expect(fn).toHaveBeenCalledOnce();
  await when(() => true);
  const cancelled = when(() => false);
  cancelled.cancel();
  await expect(cancelled).rejects.toThrow('WHEN_CANCELLED');
  await expect(when(() => false, { timeout: 1 })).rejects.toThrow('WHEN_TIMEOUT');
  const controller = new AbortController();
  const aborted = when(() => false, { signal: controller.signal });
  controller.abort();
  await expect(aborted).rejects.toThrow('WHEN_ABORTED');
});

test('map presence observers ignore overwrites and unrelated keys', () => {
  const map = observable.map<string, number>();
  const log: boolean[] = [];
  const dispose = autorun(() => log.push(map.has('item')));
  map.set('other', 0);
  map.set('item', 1);
  map.set('item', 2);
  map.delete('other');
  map.delete('item');
  dispose();
  expect(log).toEqual([false, true, false]);
});

test('extendObservable notifies shape changes, avoids re-annotating and preserves class instances', () => {
  const state = observable<Record<string, number>>({});
  const log: (number | undefined)[] = [];
  const dispose = autorun(() => log.push(state.added));
  const result = extendObservable(state, { added: 1 });
  result.added++;
  expect(() => extendObservable(state, { added: 3 })).toThrow();
  expect(log).toEqual([undefined, 1, 2]);
  dispose();
  const date = new Date();
  expect(observable(date)).toBe(date);
  expect(observable({ constructor: 4 }).constructor).toBe(4);
});

test('structural equality supports duplicate references and cycles', () => {
  const value = { a: 1 };
  expect(compareStructural([value, value], [{ a: 1 }, { a: 1 }])).toBe(true);
  const a: any = { name: 'one' };
  const b: any = { name: 'one' };
  a.ref = a;
  b.ref = b;
  expect(compareStructural(a, b)).toBe(true);
  b.name = 'two';
  expect(compareStructural(a, b)).toBe(false);
});

test('a map comparison tracks values only up to the first difference', () => {
  const rows = observable.map({ a: 0, b: 2 });
  const expected = new Map([
    ['a', 1],
    ['b', 2],
  ]);
  const matches: boolean[] = [];
  const stop = autorun(() => matches.push(compareStructural(rows, expected)));
  rows.set('b', 3);
  expect(matches).toEqual([false]);
  rows.set('a', 1);
  rows.set('b', 2);
  rows.set('a', 0);
  rows.set('b', 4);
  stop();
  expect(matches).toEqual([false, false, true, false]);
});

test('structural comparison checks entries after a cycle and releases sibling references', () => {
  function graph() {
    const entries = new Map<string, unknown>();
    entries.set('owner', entries);
    entries.set('value', { n: 1 });
    return entries;
  }
  const left = graph();
  const right = graph();
  expect(compareStructural([left, left], [right, graph()])).toBe(true);
  expect(compareShallow(left, right)).toBe(false);
  right.set('value', { n: 2 });
  expect(compareStructural(left, right)).toBe(false);
});

test('aborting a callback-based when silently disposes it, including before startup', async () => {
  const controller = new AbortController();
  const ready = observable.box(false);
  const effect = vi.fn();
  const onError = vi.fn();
  const options = { signal: controller.signal, onError };
  when(() => ready.get(), effect, options);
  controller.abort();
  ready.set(true);
  when(() => true, effect, options);
  expect(effect).not.toHaveBeenCalled();
  expect(onError).not.toHaveBeenCalled();
  await expect(when(() => true, { signal: controller.signal })).rejects.toThrow('WHEN_ABORTED');
});

test('mapped and indexed values keep their equality and membership semantics', () => {
  const key = {};
  const entries = new Map([[key, { n: 1 }]]);
  const matching = new Map([[key, { n: 1 }]]);
  expect(compareStructural(entries, matching)).toBe(true);
  expect(compareShallow(entries, matching)).toBe(false);
  expect(compareStructural(entries, new Map([[{}, { n: 1 }]]))).toBe(false);
  expect(compareStructural(new Map([['x', undefined]]), new Map([['y', undefined]]))).toBe(
    false,
  );
  expect(compareStructural(new Set([1, 2]), new Set([2, 1]))).toBe(false);
  expect(compareStructural(new Array(1), [])).toBe(false);
  expect(compareStructural([1], { '0': 1 })).toBe(false);
  expect(compareStructural(new Date(0), new Date(1))).toBe(false);
  expect(compareStructural(/abc/gi, /abc/g)).toBe(false);
});

test('decorated fields, accessors and bound actions stay independent on each instance', () => {
  class Counter {
    @observable count = 0;
    @observable accessor extra = 0;
    @action.bound increment = function (this: Counter) {
      this.count++;
    };
    @action reset = () => {
      this.count = 0;
      this.extra = 2;
    };
    @computed get total() {
      return this.count + this.extra;
    }
  }
  const a = new Counter(),
    b = new Counter();
  const values: number[] = [];
  const stop = autorun(() => values.push(a.total));
  const { increment } = a;
  expect(isAction(increment)).toBe(true);
  expect(isAction(a.reset)).toBe(true);
  increment.call(b);
  a.reset();
  expect(values).toEqual([0, 1, 2]);
  expect(b.total).toBe(0);
  stop();
});

test('deleting a field notifies its readers once and toJS preserves own __proto__ keys', () => {
  const state = observable<Record<string, number>>({ x: 1 });
  const seen: string[] = [];
  const stop = autorun(() => seen.push(keys(state).join() + '/' + state.x));
  delete state.x;
  state.x = 2;
  stop();
  expect(seen).toEqual(['x/1', '/undefined', 'x/2']);
  const original = observable({ ['__proto__']: { n: 1 }, constructor: 2 });
  const plain = toJS(original);
  expect(Object.hasOwn(plain, '__proto__')).toBe(true);
  expect(plain.__proto__).toEqual({ n: 1 });
  expect(Object.getPrototypeOf(plain)).toBe(Object.prototype);
});

test('private decorated accessors and getters remain reactive on each instance', () => {
  class Counter {
    @observable accessor #count = 0;
    @computed get #sum() {
      return this.#count + 1;
    }
    @action.bound #increment = function (this: Counter) {
      this.#count++;
    };
    get value() {
      return this.#sum;
    }
    get increment() {
      return this.#increment;
    }
  }
  const first = new Counter();
  const second = new Counter();
  const log: number[] = [];
  const stop = autorun(() => log.push(first.value));
  const increment = first.increment;
  increment.call(second);
  stop();
  expect(log).toEqual([1, 2]);
  expect(second.value).toBe(1);
  expect(Object.keys(first)).toEqual([]);
});

test('a staged keys read captures each observable shape once and ignores plain objects', () => {
  const store = makeAutoObservable({ a: 1 });
  const proxy = observable({ b: 2 });
  const plain = Object.freeze({ c: 3 });
  const staged = new Reaction('render', vi.fn());
  const reads: Array<() => boolean> = [];
  try {
    staged.capture = reads;
    expect(staged.track(() => [keys(store), keys(proxy), keys(plain)])).toEqual([
      ['a'],
      ['b'],
      ['c'],
    ]);
    extendObservable(store, { extra: 4 });
    staged.capture = undefined;
    expect(staged.track(() => reads.map((read) => read()))).toEqual([true, false]);
  } finally {
    staged.dispose();
  }
});

test('speculative reads of a missing map key only subscribe at commit and are released on disposal', () => {
  const rows = observable.map<string, number>();
  const notify = vi.fn();
  const staged = new Reaction('staged', notify);
  const read = () => [rows.has('row'), rows.get('row')];
  const capture: Array<() => boolean> = [];
  staged.capture = capture;
  expect(staged.track(read)).toEqual([false, undefined]);
  expect(isObservableProp(rows, 'row')).toBe(false);
  rows.set('row', 1);
  expect(notify).not.toHaveBeenCalled();

  staged.capture = undefined;
  expect(staged.track(() => capture.map((replay) => replay()))).toEqual([true, true]);
  expect(isObservableProp(rows, 'row')).toBe(true);
  rows.set('other', 3);
  expect(notify).not.toHaveBeenCalled();
  rows.set('row', 2);
  expect(notify).toHaveBeenCalledOnce();
  staged.dispose();
  expect(isObservableProp(rows, 'row')).toBe(false);
});

test('reordering a map before commit invalidates iteration but preserves an individual value', () => {
  const rows = observable.map({ a: 1, b: 2 });
  const lookup = new Reaction('lookup', vi.fn());
  const iteration = new Reaction('iteration', vi.fn());
  const values: Array<() => boolean> = [];
  const order: Array<() => boolean> = [];
  try {
    lookup.capture = values;
    iteration.capture = order;
    expect(lookup.track(() => rows.get('a'))).toBe(1);
    expect(iteration.track(() => [...rows.values()])).toEqual([1, 2]);
    rows.replace({ b: 2, a: 1 });
    lookup.capture = iteration.capture = undefined;
    expect(lookup.track(() => values.map((replay) => replay()))).toEqual([false]);
    expect(iteration.track(() => order.map((replay) => replay()))).toContain(true);
    expect([...rows.values()]).toEqual([2, 1]);
  } finally {
    lookup.dispose();
    iteration.dispose();
  }
});

test('toJS copies cyclic collections without copying map keys or filling array holes', () => {
  const key = {};
  const rows = observable.map<object, unknown>();
  const group = observable.set<unknown>();
  const list = observable.array<unknown>();
  rows.set(key, group);
  group.add(list);
  list[2] = rows;
  list.length = 5;
  const result = toJS(rows);
  const copy = [...(result.get(key) as Set<unknown[]>)][0];
  expect(result).not.toBe(rows);
  expect(copy).not.toBe(list);
  expect(0 in copy).toBe(false);
  expect(copy[2]).toBe(result);
  expect(copy).toHaveLength(5);
  expect(4 in copy).toBe(false);
});

test('field names from decorator contexts remain valid store annotations', () => {
  const state = observable(
    { kind: 'task', addInitializer: 1 },
    { kind: observableRef, addInitializer: observableRef },
  );
  const seen: string[] = [];
  const stop = autorun(() => seen.push(state.kind + state.addInitializer));
  state.addInitializer++;
  stop();
  expect(seen).toEqual(['task1', 'task2']);
});

test('array reduction skips holes, validates callbacks and supports borrowed calls', () => {
  const values = observable.array<number>();
  expect(() => values.reduce(null as any, 0)).toThrow(TypeError);
  values[3] = 4;
  values[6] = 7;
  const sum = (a: number, b: number) => a + b;
  const reduce = values.reduce<number>;
  expect(reduce.call(values, sum, 0)).toBe(11);
  expect(reduce.call([1, 2], sum, 0)).toBe(3);
  const custom = vi.fn(() => -1);
  Object.defineProperty(values, 'reduce', { value: custom, configurable: true });
  expect(values.reduce(sum, 0)).toBe(-1);
  expect(reduce.call(values, sum, 0)).toBe(11);
  expect(custom).toHaveBeenCalledOnce();
  const calls: number[] = [];
  const stop = autorun(() => {
    calls.push(reduce.call(values, sum, 0));
  });
  values[2] = 1;
  stop();
  expect(calls).toEqual([11, 12]);
});

test('auto actions respect replacement methods, new keys and per-instance binding', () => {
  const key = Symbol('count');
  class Counter {
    [key] = 0;
    constructor(autoBind = false) {
      makeAutoObservable(this, {}, { autoBind });
    }
    increment() {
      this[key]++;
    }
  }
  const first = new Counter();
  const second = new Counter();
  first.increment.call(second);
  expect(first[key]).toBe(0);
  expect(second[key]).toBe(1);

  Counter.prototype.increment = function () {
    this[key] += 10;
  };
  Object.defineProperty(Counter.prototype, 'doubled', {
    get(this: Counter) {
      return this[key] * 2;
    },
  });
  const next = new Counter() as Counter & { doubled: number };
  const bound = new Counter(true);
  const { increment } = bound;
  increment();
  expect(bound[key]).toBe(10);
  const seen: number[] = [];
  const stop = autorun(() => seen.push(next.doubled));
  next.increment();
  first.increment();
  stop();
  expect(seen).toEqual([0, 20]);
  expect(first[key]).toBe(1);
});

test('Object.assign copies enumerable symbol callbacks and skips hidden callbacks', () => {
  const submit = Symbol('submit');
  const source = { [submit]: () => 1, hidden: () => 2 };
  Object.defineProperty(source, 'hidden', { enumerable: false });
  const payload = observable(source);
  const copy = Object.assign({}, payload);
  expect(Reflect.ownKeys(copy)).toEqual([submit]);
  expect(copy[submit]()).toBe(1);
  expect(payload.hidden()).toBe(2);
});

test('shared accessors preserve enumerability and keep field values local', () => {
  const state = observable({ value: 1 });
  const derived = observable({
    get value() {
      return 2;
    },
  });
  const other = observable({ value: 3 });
  expect(Object.keys(derived)).toEqual([]);
  expect(Object.keys(state)).toEqual(['value']);
  expect(Object.keys(other)).toEqual(['value']);
  state.value++;
  expect([state.value, derived.value, other.value]).toEqual([2, 2, 3]);
});

test('observable array methods keep holes and respect borrowed and overridden implementations', () => {
  const list = observable.array<number>();
  list[2] = 3;
  const map = list.map<number>;
  expect(map).toBe(list.map);
  const doubled = list.map((n) => n * 2);
  expect(doubled.length).toBe(3);
  expect(0 in doubled).toBe(false);
  expect(doubled[2]).toBe(6);
  expect(map.call([5], (n) => n * 2)).toEqual([10]);
  expect(() => list.filter(null as any)).toThrow(TypeError);
  const replacement = vi.fn(() => [7]);
  Object.defineProperty(list, 'map', { value: replacement, configurable: true });
  expect(list.map(Number)).toEqual([7]);
  expect(map.call(list, Number)).toEqual(list.slice());
  expect(replacement).toHaveBeenCalledOnce();
});

test('a custom array index getter receives the observable proxy, even with saved methods', () => {
  const rows = observable.array([1, 2]);
  const reduce = rows.reduce<number>;
  const last = rows.findLastIndex;
  Object.defineProperty(rows, '1', {
    get() {
      expect(this).toBe(rows);
      return 2;
    },
  });
  expect(reduce.call(rows, (sum, n) => sum + n, 0)).toBe(3);
  expect(last.call(rows, (n) => n === 2)).toBe(1);
  expect(rows.map(Number)).toEqual([1, 2]);
});

test('shift preserves holes, publishes one change and skips an empty queue', () => {
  const rows = observable.array<number>();
  rows[2] = 4;
  const seen: number[] = [];
  const stop = autorun(() => seen.push(rows.length));
  try {
    expect(rows.shift()).toBeUndefined();
    expect(0 in rows).toBe(false);
    expect(rows[1]).toBe(4);
    expect(rows.shift()).toBeUndefined();
    expect(rows.shift()).toBe(4);
    expect(rows.shift()).toBeUndefined();
    expect(seen).toEqual([3, 2, 1, 0]);
  } finally {
    stop();
  }
});

test('a failed shift on a non-extensible array only publishes partial writes', () => {
  const rows = observable.array([1, 2]);
  rows[3] = 4;
  const shift = rows.shift;
  const blocked = observable.array<number>();
  blocked[1] = 2;
  const seen: string[][] = [];
  const stop = autorun(() => seen.push([rows.join(','), blocked.join(',')]));
  try {
    Object.preventExtensions(rows);
    Object.preventExtensions(blocked);
    // The first shift fails at index 2, the second at index 0.
    expect(shift).toThrow(TypeError);
    expect(() => blocked.shift()).toThrow(TypeError);
    expect(seen).toEqual([
      ['1,2,,4', ',2'],
      ['2,,,4', ',2'],
    ]);
  } finally {
    stop();
  }
});

test('a saved shift respects new index getters and an override gets the proxy', () => {
  const rows = observable.array([1, 2]);
  const shift = rows.shift;
  Object.defineProperty(rows, '1', {
    configurable: true,
    get() {
      expect(this).toBe(rows);
      return 3;
    },
  });
  expect(shift()).toBe(1);
  expect(rows[0]).toBe(3);
  rows.shift = function () {
    expect(this).toBe(rows);
    return 42;
  };
  expect(rows.shift()).toBe(42);
  expect(rows.length).toBe(1);
});

test.each(['map', 'constructor'] as const)(
  'creating an observable array reads the source %s getter only once',
  (key) => {
    const get = vi.fn(() => Array.prototype[key]);
    const source = Object.defineProperty([1, 2], key, { get });
    expect(observable.array(source).slice()).toEqual([1, 2]);
    expect(get).toHaveBeenCalledOnce();
  },
);

test('a sparse source can install index getters through its array species', () => {
  const receivers: unknown[] = [];
  function createRows(length: number) {
    return Object.defineProperty(Array(length), 1, {
      configurable: true,
      get() {
        receivers.push(this);
        return { n: 1 };
      },
    });
  }
  class Rows extends Array<{ n: number }> {}
  Object.defineProperty(Rows, Symbol.species, { value: createRows });
  const source = new Rows(2);
  source[0] = { n: 0 };
  const rows = observable.array(source);
  expect(rows.some((row) => row.n === 1)).toBe(true);
  expect(rows.shift()!.n).toBe(0);
  expect(receivers).toHaveLength(2);
  for (const receiver of receivers) expect(receiver).toBe(rows);

  const seen: number[] = [];
  const stop = autorun(() => seen.push(rows[0].n));
  try {
    rows[0].n++;
    expect(seen).toEqual([1, 2]);
  } finally {
    stop();
  }
});

test('saved array methods keep an index getter on Array.prototype reactive', () => {
  const length = Array.prototype.length;
  // Keep the temporary getter out of the way of short arrays used by the test runner.
  const index = length + 127;
  const rows = observable.array(Array.from({ length: index }, (_, n) => ({ n })));
  rows.length = index + 1;
  const { some, every, findIndex, findLast, shift } = rows;
  const receivers: unknown[] = [];
  let results: unknown[];
  try {
    Object.defineProperty(Array.prototype, index, {
      configurable: true,
      get() {
        receivers.push(this);
        return { n: index };
      },
    });
    results = [
      some.call(rows, (row) => row.n === index),
      every.call(rows, (row) => row.n < index),
      findIndex.call(rows, (row) => row.n === index),
      findLast.call(rows, (row) => row.n === index)?.n,
      shift()?.n,
    ];
  } finally {
    Array.prototype.length = length;
  }
  expect(results).toEqual([true, false, index, index, 0]);
  expect(receivers).toHaveLength(5);
  for (const receiver of receivers) expect(receiver).toBe(rows);
  expect(isObservableObject(rows[index - 1])).toBe(true);
  const seen: number[] = [];
  const stop = autorun(() => seen.push(rows[index - 1].n));
  try {
    rows[index - 1].n++;
    expect(seen).toEqual([index, index + 1]);
  } finally {
    stop();
  }
});

test('replacing array prototype methods bypasses cached readers and keeps writes observable', () => {
  const rows = observable.array([{ n: 0 }]);
  const saved = rows.some;
  const { some, shift } = Array.prototype;
  let matched: boolean;
  let reader: unknown;
  let writer: unknown;
  try {
    Array.prototype.some = function () {
      reader = this;
      return true;
    };
    Array.prototype.shift = function () {
      writer = this;
      this.push({ n: 1 });
    };
    matched = rows.some(() => false);
    rows.shift();
  } finally {
    Array.prototype.some = some;
    Array.prototype.shift = shift;
  }
  expect(matched).toBe(true);
  expect(reader).toBe(rows);
  expect(writer).toBe(rows);
  expect(rows.some).toBe(saved);
  expect(isObservableObject(rows[1])).toBe(true);
});

test.each(['setPrototypeOf', '__proto__', 'subclass'])(
  'saved methods pass the proxy to inherited array getters (%s)',
  (mode) => {
    class Rows extends Array<number> {}
    const receivers: boolean[] = [];
    const source: number[] = mode === 'subclass' ? new Rows() : [];
    source.push(0);
    const rows = observable.array(source);
    rows.length = 2;
    const { some, shift } = rows;
    const prototype = mode === 'subclass' ? Rows.prototype : Object.create(Array.prototype);
    Object.defineProperty(prototype, '1', {
      get() {
        receivers.push(this === rows);
        return 5;
      },
    });
    if (mode === 'setPrototypeOf') Object.setPrototypeOf(rows, prototype);
    if (mode === '__proto__') Reflect.set(rows, '__proto__', prototype);
    expect(some.call(rows, (n) => n === 5)).toBe(true);
    expect(shift()).toBe(0);
    expect(rows[0]).toBe(5);
    expect(receivers).toEqual([true, true]);
  },
);

test('an inherited shift moves the receiver’s own elements', () => {
  const rows = observable.array([1, 2]);
  const other = Object.create(rows, {
    length: { value: 2, writable: true },
    0: { value: 3, writable: true, configurable: true },
    1: { value: 4, writable: true, configurable: true },
  });
  expect(other.shift()).toBe(3);
  expect([other.length, other[0], Object.hasOwn(other, 1)]).toEqual([1, 4, false]);
  expect([...rows]).toEqual([1, 2]);
});

test.each(['every', 'some', 'findIndex', 'findLast'] as const)(
  '%s respects borrowed calls, explicit receivers and replaced methods',
  (method) => {
    const rows = observable.array([1, 2]);
    const saved = rows[method];
    const plain = [3, 4];
    const context = { limit: 3 };
    function check(this: typeof context, value: number, index: number, array: number[]) {
      expect(this).toBe(context);
      expect(array).toBe(plain);
      expect(value).toBe(plain[index]);
      return value >= this.limit;
    }
    expect(Reflect.apply(saved, plain, [check, context])).toBe(plain[method](check, context));
    rows[method](function (this: typeof context, _, i, array) {
      expect(this).toBe(context);
      expect(array).toBe(rows);
      return i === 0;
    }, context);
    expect(() => rows[method](null as any)).toThrow(TypeError);
    const custom = vi.fn(() => 10);
    Object.defineProperty(rows, method, { value: custom });
    expect(rows[method](Boolean)).toBe(10);
    expect(custom).toHaveBeenCalledOnce();
    expect(Reflect.apply(saved, rows, [Boolean])).toBe([1, 2][method](Boolean));
  },
);

test('findLastIndex preserves borrowed calls, overrides, holes and callback validation', () => {
  const rows = observable.array<number>();
  const last = rows.findLastIndex;
  expect(last).toBe(rows.findLastIndex);
  expect(() => rows.findLastIndex(null as any)).toThrow(TypeError);
  rows[2] = 3;
  expect(rows.findLastIndex((value) => value === undefined)).toBe(1);
  const plain = [0, 4];
  expect(last.call(plain, (n, i, array) => array === plain && n === 4 && i === 1)).toBe(1);
  const override = vi.fn(() => 7);
  Object.defineProperty(rows, 'findLastIndex', { value: override });
  expect(rows.findLastIndex(Number)).toBe(7);
  expect(override).toHaveBeenCalledOnce();
  expect(last.call(rows, (n) => n === 3)).toBe(2);
});

test('a saved push converts its arguments before deciding whether it can write directly', () => {
  const rows = observable.array([{ id: 1 }]);
  const push = rows.push;
  const snapshots: number[][] = [];
  const stop = autorun(() => snapshots.push(rows.map((item) => item.id)));
  try {
    expect(push({ id: 2 }, { id: 3 })).toBe(3);
    rows[1].id++;
    expect(push()).toBe(3);
    const item = new Proxy(
      { id: 4 },
      {
        ownKeys(target) {
          Object.preventExtensions(rows);
          return Reflect.ownKeys(target);
        },
      },
    );
    expect(() => push(item)).toThrow(TypeError);
    expect(snapshots).toEqual([[1], [1, 2, 3], [1, 3, 3]]);
  } finally {
    stop();
  }
});

test('a saved push still converts each item after Array.prototype.map changes', () => {
  const rows = observable.array<{ n: number }>();
  const push = rows.push;
  const { map } = Array.prototype;
  try {
    Array.prototype.map = function () {
      return this;
    };
    push({ n: 1 }, { n: 2 });
  } finally {
    Array.prototype.map = map;
  }
  expect(isObservableObject(rows[0])).toBe(true);
  expect(isObservableObject(rows[1])).toBe(true);
  const seen: number[] = [];
  const stop = autorun(() => seen.push(rows[0].n));
  try {
    rows[0].n++;
    expect(seen).toEqual([1, 2]);
  } finally {
    stop();
  }
});

test('replace reads the complete input before mutating or notifying the array', () => {
  const rows = observable.array([1, 2]);
  const snapshots: number[][] = [];
  const stop = autorun(() => snapshots.push(rows.slice()));
  try {
    const values = Object.defineProperty([3, 4], 1, {
      get() {
        throw Error('unavailable');
      },
    });
    expect(() => rows.replace(values)).toThrow('unavailable');
    expect(rows.slice()).toEqual([1, 2]);
    expect(snapshots).toEqual([[1, 2]]);
    const next = Object.defineProperty([3, 4], 1, { get: () => rows[0] });
    expect(rows.replace(next)).toEqual([1, 2]);
    expect(snapshots).toEqual([
      [1, 2],
      [3, 1],
    ]);
  } finally {
    stop();
  }
});

test('replace publishes partial writes when the snapshot species locks an index', () => {
  const rows = observable.array([1, 2], { deep: false });
  Reflect.set(rows, 'constructor', {
    get [Symbol.species]() {
      Object.defineProperty(rows, 1, { writable: false });
      return Array;
    },
  });
  const snapshots: number[][] = [];
  const stop = autorun(() => snapshots.push([rows[0], rows[1]]));
  try {
    expect(() => rows.replace([3, 4])).toThrow(TypeError);
    expect(snapshots).toEqual([
      [1, 2],
      [3, 2],
    ]);
  } finally {
    stop();
  }
});

test('replace can overwrite existing indices of a non-extensible array', () => {
  const rows = observable.array([1, 2]);
  const snapshots: number[][] = [];
  const stop = autorun(() => snapshots.push(rows.slice()));
  try {
    Object.preventExtensions(rows);
    expect(rows.replace([3, 4])).toEqual([1, 2]);
    expect(snapshots).toEqual([
      [1, 2],
      [3, 4],
    ]);
  } finally {
    stop();
  }
});

test('replace leaves previous values intact if deep conversion fails', () => {
  const rows = observable.array([{ id: 1 }]);
  const previous = rows[0];
  const read = vi.fn(() => rows[0].id);
  const stop = autorun(read);
  try {
    const invalid = new Proxy(
      { id: 3 },
      {
        ownKeys() {
          throw Error('unavailable');
        },
      },
    );
    expect(() => rows.replace([{ id: 2 }, invalid])).toThrow('unavailable');
    expect(rows[0]).toBe(previous);
    expect(read).toHaveBeenCalledOnce();
  } finally {
    stop();
  }
});
