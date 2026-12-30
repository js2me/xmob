/// <reference lib="es2023.array" />

import { computed, isObservable, observable, runInAction } from '@xmob/core';
import { expect, test, vi } from 'vitest';
import { record } from './record';

test('an out-of-bounds index becomes readable and goes missing again on truncation', () => {
  const rows = observable.array(['a']);
  const third = computed(() => rows[2]);
  const view = record(() => third.get());
  rows.push('b');
  rows.push('c');
  rows[0] = 'd';
  rows.length = 2;
  expect(view.values).toEqual([undefined, 'c', undefined]);
});

test('index and length assignments ignore the current value', () => {
  const rows = observable.array([1, 2]);
  const view = record(() => rows.slice());
  rows[1] = 2;
  rows.length = 2;
  rows[1] = 3;
  rows.length = 1;
  expect(view.values).toEqual([[1, 2], [1, 3], [1]]);
});

test('a computed length filters in-place edits but follows extensions and removals', () => {
  const rows = observable.array([1]);
  const length = computed(() => rows.length);
  const view = record(() => length.get());
  rows[0] = 2;
  rows[1] = 3;
  rows.splice(0, 1, 4);
  rows.pop();
  expect(view.values).toEqual([1, 2, 1]);
});

test.each([
  { name: 'splice', edit: (xs: number[]) => xs.splice(1, 1, 4, 5), expected: [3, 4, 5, 2] },
  { name: 'unshift', edit: (xs: number[]) => xs.unshift(0, 4), expected: [0, 4, 3, 1, 2] },
  { name: 'shift', edit: (xs: number[]) => xs.shift(), expected: [1, 2] },
  { name: 'reverse', edit: (xs: number[]) => xs.reverse(), expected: [2, 1, 3] },
  { name: 'sort', edit: (xs: number[]) => xs.sort((a, b) => a - b), expected: [1, 2, 3] },
])('$name exposes one completed array to iteration', ({ edit, expected }) => {
  const list = observable.array([3, 1, 2]);
  const view = record(() => [...list]);
  edit(list);
  expect(view.values).toEqual([[3, 1, 2], expected]);
});

test('replace, remove and clear publish snapshots and return the removed elements', () => {
  const list = observable.array([1, 2, 1]);
  const view = record(() => list.join(','));
  expect(list.remove(1)).toBe(true);
  expect(list.remove(3)).toBe(false);
  expect(list.replace([5, 6])).toEqual([2, 1]);
  expect(list.clear()).toEqual([5, 6]);
  expect(list.clear()).toEqual([]);
  expect(view.values).toEqual(['1,2,1', '2,1', '5,6', '']);
});

test('replace handles large arrays in both directions and publishes one snapshot per call', () => {
  const rows = observable.array([-1, -2]);
  const input = Array.from({ length: 150_000 }, (_, i) => i);
  const view = record(() => [rows.length, rows[0], rows[rows.length - 1]]);
  expect(rows.replace(input)).toEqual([-1, -2]);
  input[0] = -1;
  expect(rows[0]).toBe(0);
  const removed = rows.replace([7]);
  expect(removed).toHaveLength(150_000);
  expect(removed.every((value, index) => value === index)).toBe(true);
  expect(view.values).toEqual([
    [2, -1, -2],
    [150_000, 0, 149_999],
    [1, 7, 7],
  ]);
});

test('replace snapshots its own input and reports nonempty replacements even when equal', () => {
  const rows = observable.array([1, 2]);
  const view = record(() => rows.slice());
  const replace = rows.replace;
  const removed = rows.replace(rows);
  expect(removed).toEqual([1, 2]);
  expect(removed).not.toBe(rows);
  expect(rows.replace).toBe(replace);
  removed[0] = 0;
  rows.replace([1, 2]);
  rows.replace([]);
  rows.replace([]);
  expect(view.values).toEqual([[1, 2], [1, 2], [1, 2], []]);
});

test('replace preserves shallow values and converts deep objects before publishing', () => {
  const source = { n: 1 };
  const deep = observable.array<{ n: number }>();
  const shallow = observable.array<{ n: number }>([], { deep: false });
  const view = record(() => deep[0]?.n);
  shallow.replace([source]);
  deep.replace([source]);
  expect(shallow[0]).toBe(source);
  expect(isObservable(deep[0])).toBe(true);
  expect(deep[0]).not.toBe(source);
  deep[0].n++;
  expect(view.values).toEqual([undefined, 1, 2]);
});

test('shift and replace invalidate an already read computed inside the same action', () => {
  const rows = observable.array([{ n: 1 }, { n: 2 }, { n: 3 }]);
  const sum = computed(() => rows.reduce((total, row) => total + row.n, 0));
  const view = record(() => sum.get());
  const last = rows[2];
  runInAction(() => {
    expect(rows.shift()!.n).toBe(1);
    expect(sum.get()).toBe(5);
    expect(rows.replace([last, { n: 4 }])[1]).toBe(last);
    expect(sum.get()).toBe(7);
    expect(rows.shift()).toBe(last);
    expect(sum.get()).toBe(4);
  });
  last.n++;
  rows[0].n++;
  expect(view.values).toEqual([6, 4, 5]);
});

test('a shallow array leaves both initial and replacement objects untouched', () => {
  const first = { n: 1 };
  const second = { n: 2 };
  const rows = observable.array([first], { deep: false });
  const view = record(() => rows[0].n);
  expect(rows[0]).toBe(first);
  first.n++;
  rows[0] = second;
  expect(rows[0]).toBe(second);
  second.n++;
  expect(view.values).toEqual([1, 2]);
});

test('a computed reduction follows inserted objects and drops spliced-out ones', () => {
  const rows = observable.array([{ count: 1 }]);
  const read = vi.fn(() => rows.reduce((sum, row) => sum + row.count, 0));
  const total = computed(read);
  const view = record(() => total.get());
  const [removed] = rows.splice(0, 1, { count: 2 }, { count: 3 });
  expect(isObservable(rows[1])).toBe(true);
  removed.count++;
  rows[1].count++;
  expect(view.values).toEqual([1, 5, 6]);
  expect(read).toHaveBeenCalledTimes(3);
});

test('find tracks only the fields visited up to the first match', () => {
  const rows = observable.array([
    { name: 'a', active: true },
    { name: 'b', active: false },
  ]);
  const read = vi.fn(() => rows.find((row) => row.active)?.name);
  const selected = computed(read);
  const view = record(() => selected.get());
  rows[1].active = true;
  expect(read).toHaveBeenCalledOnce();
  rows[0].active = false;
  rows[0].name = 'inactive';
  expect(read).toHaveBeenCalledTimes(2);
  rows[1].name = 'second';
  expect(view.values).toEqual(['a', 'b', 'second']);
});

test('a transaction can move an observable item between arrays without cloning it', () => {
  const queue = observable.array([{ id: 1 }]);
  const done = observable.array<{ id: number }>();
  const first = queue[0];
  const view = record(() => [queue.length, done.length, done[0]?.id]);
  runInAction(() => done.push(queue.shift()!));
  expect(done[0]).toBe(first);
  first.id++;
  expect(view.values).toEqual([
    [1, 0, undefined],
    [0, 1, 1],
    [0, 1, 2],
  ]);
});

test('reduce supplies the observable array and visits only the original range', () => {
  const list = observable.array([1, 2]);
  const seen: unknown[] = [];
  const sum = list.reduce((a, b, i, rows) => {
    seen.push([b, i, rows === list]);
    if (i === 0) {
      rows.push(4);
      rows[1] = 3;
    }
    return a + b;
  }, 0);
  expect(seen).toEqual([
    [1, 0, true],
    [3, 1, true],
  ]);
  expect(sum).toBe(4);
  expect([...list]).toEqual([1, 3, 4]);
});

test('reduce distinguishes a missing initial value from an explicit undefined', () => {
  const list = observable.array<number>();
  const read = vi.fn((a: number | undefined, n: number) => (a ?? 0) + n);
  expect(() => list.reduce((a, b) => a + b)).toThrow(TypeError);
  expect(list.reduce(read, undefined)).toBeUndefined();
  list.push(4);
  expect(list.reduce(read)).toBe(4);
  expect(read).not.toHaveBeenCalled();
  expect(list.reduce(read, undefined)).toBe(4);
  expect(read).toHaveBeenCalledOnce();
});

test('map, filter, forEach and find pass the receiver, index and observable array', () => {
  const list = observable.array([2, 4, 6]);
  const context = { min: 4 };
  const visits: number[] = [];
  function visit(this: typeof context, value: number, index: number, rows: number[]) {
    expect(this).toBe(context);
    expect(rows).toBe(list);
    expect(rows[index]).toBe(value);
    visits.push(value);
    return value >= this.min;
  }
  expect(list.map(visit, context)).toEqual([false, true, true]);
  expect(list.filter(visit, context)).toEqual([4, 6]);
  expect(list.forEach(visit, context)).toBeUndefined();
  expect(list.find(visit, context)).toBe(4);
  expect(visits).toEqual([2, 4, 6, 2, 4, 6, 2, 4, 6, 2, 4]);
});

test('array callbacks track changes to the collection and the visited observable fields', () => {
  const items = observable.array([{ n: 1 }, { n: 2 }]);
  const selected = computed(() => items.filter((item) => item.n > 1).map((item) => item.n));
  const view = record(() => selected.get());
  items[0].n++;
  const [removed] = items.splice(1, 1, { n: 3 });
  removed.n++;
  items[1].n++;
  expect(view.values).toEqual([[2], [2, 2], [2, 3], [2, 4]]);
});

test('array indices use strict equality for signed zero and NaN', () => {
  const rows = observable.array([0]);
  const view = record(() => rows[0]);
  rows[0] = -0;
  rows[0] = NaN;
  rows[0] = NaN;
  expect(view.values).toEqual([0, NaN, NaN]);
});

test('shift moves the sign of zero with each element', () => {
  const rows = observable.array([0, -0, 0]);
  const view = record(() => rows[0]);
  expect(rows.shift()).toBe(0);
  expect(rows.shift()).toBe(-0);
  expect(view.values).toEqual([0, -0, 0]);
});

test('front edits and replacement enhance inserted rows and release the removed rows', () => {
  const rows = observable.array([{ n: 1 }, { n: 2 }]);
  const first = computed(() => rows[0]?.n);
  const view = record(() => first.get());
  const removed = rows.shift()!;
  removed.n++;
  const plain = { n: 3 };
  expect(rows.unshift(plain)).toBe(2);
  expect(rows[0]).not.toBe(plain);
  expect(isObservable(rows[0])).toBe(true);
  rows[0].n++;
  expect(rows.replace([{ n: 5 }])).toEqual([{ n: 4 }, { n: 2 }]);
  rows[0].n++;
  rows.clear();
  rows.pop();
  rows.shift();
  expect(view.values).toEqual([1, 2, 3, 4, 5, 6, undefined]);
});

test('short-circuiting methods drop fields after an earlier match appears', () => {
  const rows = observable.array([{ ok: false }, { ok: true }, { ok: false }]);
  const read = vi.fn(() =>
    rows.findIndex((row, i, all) => all === rows && all[i] === row && row.ok),
  );
  const selected = computed(read);
  const view = record(() => selected.get());
  rows[2].ok = true;
  rows[0].ok = true;
  rows[1].ok = false;
  expect(read).toHaveBeenCalledTimes(2);
  rows[0].ok = false;
  expect(view.values).toEqual([1, 0, 2]);
});

test.each(['some', 'every'] as const)('%s tracks only the visited prefix', (method) => {
  const rows = observable.array([{ ok: false }, { ok: true }, { ok: false }]);
  const read = vi.fn(() =>
    rows[method]((row, index, all) => {
      expect(all).toBe(rows);
      expect(row).toBe(all[index]);
      return method === 'some' ? row.ok : !row.ok;
    }),
  );
  const match = computed(read);
  const view = record(() => match.get());
  rows[2].ok = true;
  expect(read).toHaveBeenCalledOnce();
  rows[1].ok = false;
  rows[2].ok = false;
  rows[0].ok = true;
  rows[1].ok = true;
  expect(read).toHaveBeenCalledTimes(4);
  const first = method === 'some';
  expect(view.values).toEqual([first, !first, first]);
});

test('findLast tracks the visited suffix and releases a removed match', () => {
  const rows = observable.array([
    { id: 1, ok: false },
    { id: 2, ok: true },
  ]);
  const read = vi.fn(() => rows.findLast((row) => row.ok)?.id);
  const match = computed(read);
  const view = record(() => match.get());
  rows[0].ok = true;
  expect(read).toHaveBeenCalledOnce();
  const removed = rows.pop()!;
  removed.ok = false;
  rows[0].ok = false;
  expect(read).toHaveBeenCalledTimes(3);
  expect(view.values).toEqual([2, 1, undefined]);
});

test('reverse traversal passes the proxy to every callback and tracks mutations', () => {
  const rows = observable.array([1, 2, 3]);
  const view = record(() => [
    rows.reduceRight(
      (sum, item, i, all) => (all === rows && all[i] === item ? sum * 10 + item : -1),
      0,
    ),
    rows.findLast((n, _i, all) => all === rows && n % 2 === 1),
    rows.findLastIndex((n, _i, all) => all === rows && n % 2 === 1),
  ]);
  rows.pop();
  rows.reverse();
  expect(view.values).toEqual([
    [321, 3, 2],
    [21, 1, 0],
    [12, 1, 1],
  ]);
});

test('findLastIndex tracks only the visited suffix and respects the callback receiver', () => {
  const rows = observable.array([{ n: 1 }, { n: 2 }, { n: 3 }]);
  const read = vi.fn(() => rows.findLastIndex((row) => row.n > 1));
  const last = computed(read);
  const view = record(() => last.get());
  rows[0].n = 4;
  rows[1].n = 5;
  expect(read).toHaveBeenCalledOnce();
  rows[2].n = 0;
  rows[1].n = 0;
  rows[0].n = 0;
  rows.push({ n: 6 });
  rows[0].n = 2;
  expect(view.values).toEqual([2, 1, 0, -1, 3]);
  expect(read).toHaveBeenCalledTimes(5);

  const context = { n: 2 };
  const match = rows.findLastIndex(function (this: typeof context, row, index, array) {
    expect(this).toBe(context);
    expect(array).toBe(rows);
    expect(array[index]).toBe(row);
    return row.n === this.n;
  }, context);
  expect(match).toBe(0);
});
