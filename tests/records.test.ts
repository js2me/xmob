import { expect, test, vi } from 'vitest';
import {
  autorun,
  extendObservable,
  isObservableProp,
  makeAutoObservable,
  observable,
  onBecomeObserved,
  toJS,
} from '@xmob/core';

test('records with shared property names keep their own values, bindings and visibility', () => {
  const row = (id: number) =>
    observable(
      {
        id,
        get double() {
          return this.id * 2;
        },
        self() {
          return this;
        },
      },
      {},
      { autoBind: true },
    );
  const first = row(1);
  const second = row(2);
  const hidden = observable(Object.defineProperty({ id: 3 }, 'id', { enumerable: false }));
  const { self } = first;
  const seen: number[][] = [];
  const stop = autorun(() => seen.push([first.double, second.double, hidden.id]));
  first.id++;
  hidden.id++;
  stop();
  expect(self()).toBe(first);
  expect(seen).toEqual([
    [2, 4, 3],
    [4, 4, 3],
    [4, 4, 4],
  ]);
  expect(Object.keys(first)).toEqual(['id', 'self']);
  expect(toJS(hidden)).toEqual({});
});

test('toJS tracks structure and each value after deleting and restoring a field', () => {
  const source = observable<Record<string, number>>({ a: 1 });
  const reads: Record<string, number>[] = [];
  const stop = autorun(() => reads.push(toJS(source)));
  source.a++;
  source.b = 3;
  delete source.a;
  source.a = 4;
  stop();
  expect(reads).toEqual([{ a: 1 }, { a: 2 }, { a: 2, b: 3 }, { b: 3 }, { b: 3, a: 4 }]);
});

test('toJS snapshots siblings before descending and preserves redefined getter receivers', () => {
  const child = observable({ a: 1, b: 2 });
  const parent = observable({ child, next: 3 });
  const read = vi.fn(function (this: typeof child) {
    expect(this).toBe(child);
    Reflect.deleteProperty(this, 'b');
    parent.next = 4;
    return 9;
  });
  Object.defineProperty(child, 'a', { get: read, enumerable: true });
  expect(toJS(parent)).toEqual({ child: { a: 9 }, next: 3 });
  expect(parent.next).toBe(4);
  expect(read).toHaveBeenCalledOnce();
});

test('record snapshots and extension respect external proxy traps', () => {
  const source = observable({ a: 1, b: 2 });
  const defineProperty = vi.fn(Reflect.defineProperty);
  const wrapper = new Proxy(source, {
    defineProperty,
    get: (target, key, receiver) => (key === 'a' ? 9 : Reflect.get(target, key, receiver)),
    ownKeys: (target) => Reflect.ownKeys(target).filter((key) => key !== 'b'),
  });
  expect(toJS(wrapper)).toEqual({ a: 9 });
  const result = extendObservable(wrapper, { c: 3 });
  expect(defineProperty).toHaveBeenCalledWith(source, 'c', expect.any(Object));
  expect(isObservableProp(result, 'c')).toBe(true);
  expect(toJS(result)).toEqual({ a: 9, c: 3 });
});

test('toJS rechecks the record after a prototype trap replaces a getter', () => {
  let record: { id: number };
  const prototype = new Proxy(
    {},
    {
      getPrototypeOf(target) {
        Object.defineProperty(record, 'id', {
          get() {
            return this === record ? 2 : 0;
          },
          configurable: true,
          enumerable: true,
        });
        return Reflect.getPrototypeOf(target);
      },
    },
  );
  record = observable.object({ __proto__: prototype, id: 1 });
  expect(toJS(record)).toEqual({ id: 2 });
});

test('toJS creates own data properties without calling an inherited setter', () => {
  const key = '__xmobSnapshotSetter';
  const setter = vi.fn();
  const row = observable({ [key]: 7 });
  Object.defineProperty(Object.prototype, key, { configurable: true, set: setter });
  try {
    expect(Object.getOwnPropertyDescriptor(toJS(row), key)).toEqual({
      value: 7,
      configurable: true,
      writable: true,
      enumerable: true,
    });
    expect(setter).not.toHaveBeenCalled();
  } finally {
    Reflect.deleteProperty(Object.prototype, key);
  }
});

test('taking a record snapshot never invokes the array species hook', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Array, Symbol.species)!;
  const row = observable({ id: 1 });
  let reads = 0;
  Object.defineProperty(Array, Symbol.species, {
    configurable: true,
    get() {
      reads++;
      return Array;
    },
  });
  try {
    toJS(row);
  } finally {
    Object.defineProperty(Array, Symbol.species, descriptor);
  }
  expect(reads).toBe(0);
});

test('inference collects proxy keys before adding hidden metadata', () => {
  const target = new Proxy({ id: 1 }, { ownKeys: () => ['id'] });
  makeAutoObservable(target);
  const values: number[] = [];
  const stop = autorun(() => values.push(target.id));
  target.id = 2;
  stop();
  expect(values).toEqual([1, 2]);
});

test('a failed addition cannot expose a value through the record proxy', () => {
  const row = observable<Record<string, number>>({});
  Object.preventExtensions(row);
  expect(() => {
    row.price = 12;
  }).toThrow(TypeError);
  expect(row.price).toBeUndefined();
  expect(toJS(row)).toEqual({});
});

test('snapshotting observes descriptors installed by first-read hooks', () => {
  const row = observable({ id: 1, price: 5 });
  const release = onBecomeObserved(row, 'id', () => {
    Object.defineProperty(row, 'price', {
      get() {
        return this === row ? 10 : 0;
      },
      enumerable: true,
    });
  });
  const seen: (typeof row)[] = [];
  const stop = autorun(() => seen.push(toJS(row)));
  row.id = 2;
  stop();
  release();
  expect(seen).toEqual([
    { id: 1, price: 10 },
    { id: 2, price: 10 },
  ]);
});

test('snapshotting sets copies their items, preserving map keys without coercion', () => {
  const key = {
    [Symbol.toPrimitive]() {
      throw Error('unexpected conversion');
    },
  };
  const group = observable.set([{ id: 1 }]);
  const source = observable.map([[key, group]]);
  const copy = toJS(source);
  expect([...copy.keys()][0]).toBe(key);
  const [row] = copy.get(key)!;
  expect(row.id).toBe(1);
  expect(row).not.toBe([...group][0]);
});
