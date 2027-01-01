import { autorun, observable, onBecomeObserved } from '@xmob/core';
import { expect, test } from 'vitest';

test('array conversion reads sparse proxy inputs without querying index descriptors', () => {
  const input = new Proxy([1, , 3], {
    getOwnPropertyDescriptor(target, key) {
      if (key === '0') throw Error('unexpected descriptor lookup');
      return Reflect.getOwnPropertyDescriptor(target, key);
    },
  });
  const rows = observable.array(input);
  expect(rows.slice(0, 3)).toStrictEqual([1, , 3]);
});

test('a saved slice observes changes, supports borrowed calls and copies holes', () => {
  const rows = observable.array([1, 2, 3]);
  delete rows[1];
  const slice = rows.slice;
  const copies: number[][] = [];
  const stop = autorun(() => copies.push(slice.call(rows, -3, 2)));
  rows[1] = 5;
  stop();
  expect(slice).toBe(rows.slice);
  expect(1 in copies[0]).toBe(false);
  expect(copies[1]).toEqual([1, 5]);
  expect(slice.call([6, 7], 1, 2)).toEqual([7]);
  copies[1][0] = 9;
  expect(rows[0]).toBe(1);
});

test('slice checks the current descriptors after an observation hook runs', () => {
  const rows = observable.array([1, 2]);
  const slice = rows.slice;
  const off = onBecomeObserved(rows, () => {
    Object.defineProperty(rows, 0, {
      get() {
        return this === rows ? 7 : -1;
      },
    });
  });
  const copies: number[][] = [];
  const stop = autorun(() => copies.push(slice.call(rows, 0, 2)));
  stop();
  off();
  expect(copies).toEqual([[7, 2]]);
});

test('a saved slice reads length before the first observation hook can grow the array', () => {
  const rows = observable.array([1, 2]);
  const slice = rows.slice;
  const off = onBecomeObserved(rows, () => rows.push(3));
  const copies: number[][] = [];
  const stop = autorun(() => copies.push(slice.call(rows, 0, 3)));
  stop();
  off();
  expect(copies).toEqual([[1, 2]]);
  expect(rows).toEqual([1, 2, 3]);
});

test('slice preserves the receiver of an accessor returned by a custom map method', () => {
  let receiver: unknown;
  const input = new Proxy([1], {
    get(target, key, self) {
      if (key === 'map')
        return () =>
          Object.defineProperty([1], 0, {
            get() {
              receiver = this;
              return 3;
            },
          });
      return Reflect.get(target, key, self);
    },
  });
  const rows = observable.array(input);
  expect(rows.slice(0, 1)).toEqual([3]);
  expect(receiver).toBe(rows);
});

test.each(['bound', 'constructor', 'species'] as const)(
  'slice keeps the proxy receiver for getters installed by a custom %s',
  (hook) => {
    const rows = observable.array([1, 2]);
    const slice = rows.slice;
    let receiver: unknown;
    let calls = 0;
    function install() {
      calls++;
      Object.defineProperty(rows, 1, {
        get() {
          receiver = this;
          return 7;
        },
      });
      return 0;
    }
    const species = Object.getOwnPropertyDescriptor(Array, Symbol.species)!;
    let copy: number[];
    try {
      if (hook === 'constructor') {
        Reflect.set(rows, 'constructor', {
          get [Symbol.species]() {
            install();
            return Array;
          },
        });
      } else if (hook === 'species') {
        Object.defineProperty(Array, Symbol.species, {
          get() {
            install();
            return Array;
          },
        });
      }
      const from = hook === 'bound' ? ({ valueOf: install } as unknown as number) : 0;
      copy = slice.call(rows, from, 2);
    } finally {
      if (hook === 'species') Object.defineProperty(Array, Symbol.species, species);
    }
    expect(calls).toBe(1);
    expect(receiver).toBe(rows);
    expect(copy).toEqual([1, 7]);
  },
);

test('slice checks the current array prototype and respects a replacement method', () => {
  const rows = observable.array([1]);
  rows.length = 2;
  const slice = rows.slice;
  const prototype = Object.create(Array.prototype);
  Object.defineProperty(prototype, 1, {
    get() {
      return this === rows ? 2 : -1;
    },
  });
  Object.setPrototypeOf(rows, prototype);
  expect(slice.call(rows, 0, 2)).toEqual([1, 2]);
  Object.defineProperty(rows, 'slice', { value: () => [8] });
  expect(rows.slice(0, 2)).toEqual([8]);
});

test.each([true, false])(
  'slice preserves the receiver when a proxy supplies its own array species, deep=%s',
  (deep) => {
    let rows: number[];
    let reads = 0;
    function Species(length: number) {
      return new Proxy(new Array<number>(length), {
        defineProperty(target, key, descriptor) {
          if (key === '0') {
            descriptor = {
              configurable: true,
              enumerable: true,
              get() {
                return this === rows ? 9 : -1;
              },
            };
          }
          return Reflect.defineProperty(target, key, descriptor);
        },
      });
    }
    const input = new Proxy([1], {
      get(target, key, receiver) {
        if (key === 'constructor') {
          reads++;
          return { [Symbol.species]: Species };
        }
        return Reflect.get(target, key, receiver);
      },
    });
    rows = observable.array(input, { deep });
    expect(rows.slice(0, 1)).toEqual([9]);
    expect(reads).toBe(1);
  },
);

test('replacing a map in the same order leaves NaN keys stable', () => {
  const rows = observable.map([
    [NaN, 'one'],
    [2, 'two'],
  ] as const);
  const orders: number[][] = [];
  const stop = autorun(() => orders.push([...rows.keys()]));
  rows.replace([
    [NaN, 'one'],
    [2, 'two'],
  ]);
  rows.replace([
    [2, 'two'],
    [NaN, 'one'],
  ]);
  stop();
  expect(orders).toEqual([
    [NaN, 2],
    [2, NaN],
  ]);
});
