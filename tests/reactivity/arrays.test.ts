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
