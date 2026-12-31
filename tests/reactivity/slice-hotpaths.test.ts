import { observable, onBecomeObserved, Reaction } from '@xmob/core';
import { expect, test } from 'vitest';
import { record } from './record';

test('native slice remains observable and the saved method can be borrowed', () => {
  const rows = observable.array([1, 2, 3]);
  const slice = rows.slice;
  expect(rows.slice).toBe(slice);
  expect(slice.call([4, 5], 1)).toEqual([5]);
  expect(rows.slice(-2, Infinity)).toEqual([2, 3]);
  expect(rows.slice(NaN, 1)).toEqual([1]);
  const view = record(() => slice.call(rows, 1));
  rows[1] = 7;
  rows.push(8);
  expect(view.values).toEqual([
    [2, 3],
    [7, 3],
    [7, 3, 8],
  ]);
  view.stop();
});

test('slice preserves holes and argument coercion order', () => {
  const sparse = observable.array([1, , 3]);
  const copied = sparse.slice();
  expect(copied.length).toBe(3);
  expect(1 in copied).toBe(false);
  const rows = observable.array([1, 2, 3]);
  const start = {
    valueOf() {
      rows.push(4);
      return 1;
    },
  };
  expect(rows.slice(start as unknown as number)).toEqual([2, 3]);
  expect(rows).toEqual([1, 2, 3, 4]);
});

test('a cached slice honors subsequent species and own index descriptors', () => {
  const rows = observable.array([1, 2]);
  const slice = rows.slice;
  class Custom<T> extends Array<T> {}
  const original = Object.getOwnPropertyDescriptor(Array, Symbol.species)!;
  let calls = 0;
  let copied: number[] | undefined;
  try {
    Object.defineProperty(Array, Symbol.species, {
      configurable: true,
      get() {
        calls++;
        return Custom;
      },
    });
    copied = slice.call(rows, 1);
  } finally {
    Object.defineProperty(Array, Symbol.species, original);
  }
  expect(calls).toBe(1);
  expect(copied).toBeInstanceOf(Custom);
  const value = observable.box(5);
  Object.defineProperty(rows, '0', {
    configurable: true,
    get() {
      return this === rows ? value.get() : -1;
    },
  });
  const view = record(() => slice.call(rows));
  value.set(7);
  expect(view.values).toEqual([
    [5, 2],
    [7, 2],
  ]);
  view.stop();
});

test('a Proxy input can return a custom species despite ordinary prototype checks', () => {
  let reads = 0;
  let rows: number[];
  function Species(length: number) {
    return new Proxy(new Array<number>(length), {
      defineProperty(target, key, desc) {
        return Reflect.defineProperty(
          target,
          key,
          key === '0'
            ? {
                configurable: true,
                enumerable: true,
                get() {
                  return this === rows ? 9 : -1;
                },
              }
            : desc,
        );
      },
    });
  }
  const source = new Proxy([1], {
    get(target, key, receiver) {
      if (key === 'constructor') {
        reads++;
        return { [Symbol.species]: Species };
      }
      return Reflect.get(target, key, receiver);
    },
  });
  rows = observable.array(source);
  expect(reads).toBe(1);
  expect(rows.slice()).toEqual([9]);
});

test('a borrowed-at-rest slice preserves the initial length before observation hooks', () => {
  const rows = observable.array([1, 2]);
  const slice = rows.slice;
  const stop = onBecomeObserved(rows, () => rows.push(3));
  const reader = new Reaction('slice', () => {});
  try {
    expect(reader.track(() => slice.call(rows))).toEqual([1, 2]);
    expect(rows).toEqual([1, 2, 3]);
  } finally {
    reader.dispose();
    stop();
  }
});

test('default array copies create own data even when an inherited index is a setter', () => {
  const length = Array.prototype.length;
  const index = length + 127;
  const source = Array.from({ length: index + 1 }, (_, i) => i);
  let setterCalls = 0;
  let rows: number[] | undefined;
  let copied: number[] | undefined;
  try {
    Object.defineProperty(Array.prototype, index, {
      configurable: true,
      set() {
        setterCalls++;
      },
    });
    rows = observable.array(source);
    copied = rows.slice();
  } finally {
    Reflect.deleteProperty(Array.prototype, index);
    Array.prototype.length = length;
  }
  expect(setterCalls).toBe(0);
  expect(Object.hasOwn(rows!, index)).toBe(true);
  expect(rows![index]).toBe(index);
  expect(Object.hasOwn(copied!, index)).toBe(true);
  expect(copied![index]).toBe(index);
});

test('native conversion caches a proxy length coercion that freezes its original target', () => {
  const target = [1, 2];
  let lengthReads = 0;
  let constructorReads = 0;
  const source = new Proxy(target, {
    get(raw, key, receiver) {
      if (key === 'length') {
        lengthReads++;
        return {
          valueOf() {
            Object.freeze(raw);
            return 1;
          },
        };
      }
      if (key === 'constructor') {
        constructorReads++;
        return { [Symbol.species]: Array };
      }
      return Reflect.get(raw, key, receiver);
    },
  });
  const rows = observable.array(source);
  expect(lengthReads).toBe(1);
  expect(constructorReads).toBe(1);
  expect(rows).toEqual([1]);
});
