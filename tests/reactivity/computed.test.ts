import { comparer, computed, observable, runInAction } from '@xmob/core';
import { expect, test, vi } from 'vitest';
import { record } from './record';

test('standalone reads evaluate on demand without retaining a result', () => {
  const source = observable.box(1);
  const read = vi.fn(() => ({ n: source.get() }));
  const item = computed(read);
  source.set(2);
  expect(read).not.toHaveBeenCalled();
  const first = item.get();
  expect(first).toEqual({ n: 2 });
  expect(item.get()).not.toBe(first);
  source.set(3);
  expect(read).toHaveBeenCalledTimes(2);
  expect(item.get()).toEqual({ n: 3 });
});

test('one cached result is shared by repeated reads, independent readers and direct get', () => {
  const source = observable.box(1);
  const read = vi.fn(() => ({ n: source.get() }));
  const item = computed(read);
  const first = record(() => [item.get(), item.get()]);
  const second = record(() => item.get());
  expect(read).toHaveBeenCalledOnce();
  source.set(2);
  expect(first.values).toHaveLength(2);
  expect(second.values).toEqual([{ n: 1 }, { n: 2 }]);
  for (const [i, [a, b]] of first.values.entries()) {
    expect(a).toBe(b);
    expect(a).toBe(second.values[i]);
  }
  expect(item.get()).toBe(second.values[1]);
  expect(read).toHaveBeenCalledTimes(2);
});

test('only the last reader releases the cache, even when the input stays the same', () => {
  const source = observable.box('a');
  const item = computed(() => ({ value: source.get() }));
  const first = record(() => item.get());
  const second = record(() => item.get());
  first.stop();
  expect(item.get()).toBe(first.values[0]);
  source.set('b');
  expect(first.values).toHaveLength(1);
  expect(second.values[1].value).toBe('b');
  second.stop();
  const third = record(() => item.get());
  expect(third.values[0]).toEqual(second.values[1]);
  expect(third.values[0]).not.toBe(second.values[1]);
});

test('keepAlive retains a lazy cache but does not eagerly process writes', () => {
  const source = observable.box('a');
  const read = vi.fn(() => ({ value: source.get() }));
  const item = computed(read, { keepAlive: true });
  expect(read).not.toHaveBeenCalled();
  const initial = item.get();
  const view = record(() => item.get());
  view.stop();
  expect(view.values[0]).toBe(initial);
  expect(item.get()).toBe(initial);
  source.set('b');
  source.set('c');
  expect(read).toHaveBeenCalledOnce();
  expect(item.get()).toEqual({ value: 'c' });
  expect(read).toHaveBeenCalledTimes(2);
});

test('an observed undefined result is a cache hit', () => {
  const source = observable.box(1);
  const read = vi.fn(() => (source.get() > 0 ? undefined : 'empty'));
  const status = computed(read);
  const view = record(() => status.get());
  expect(status.get()).toBeUndefined();
  source.set(2);
  expect(read).toHaveBeenCalledTimes(2);
  source.set(0);
  source.set(1);
  expect(view.values).toEqual([undefined, 'empty', undefined]);
});

test.each([
  { name: 'default', equals: comparer.default, expected: [NaN, 0, -0] },
  { name: 'identity', equals: comparer.identity, expected: [NaN, NaN, 0] },
])(
  '$name equality distinguishes NaN and signed zero according to its contract',
  ({ equals, expected }) => {
    const index = observable.box(0);
    const numbers = [NaN, NaN, 0, -0];
    const number = computed(() => numbers[index.get()], { equals });
    const view = record(() => number.get());
    for (let i = 1; i < numbers.length; i++) index.set(i);
    expect(view.values).toEqual(expected);
  },
);

test('a custom comparer keeps the previous accepted value as the next baseline', () => {
  const n = observable.box(0);
  const equals = vi.fn((before: number, after: number) => Math.abs(before - after) < 3);
  const threshold = computed(() => n.get(), { equals });
  const view = record(() => threshold.get());
  n.set(2);
  expect(threshold.get()).toBe(0);
  n.set(3);
  n.set(4);
  expect(equals.mock.calls).toEqual([
    [0, 2],
    [0, 3],
    [3, 4],
  ]);
  expect(view.values).toEqual([0, 3]);
});

test('an equal structural result preserves the entire previous object', () => {
  const value = observable.box(1);
  const group = computed(() => ({ keys: [value.get() % 2] }), { equals: comparer.structural });
  const view = record(() => group.get());
  value.set(3);
  expect(group.get()).toBe(view.values[0]);
  value.set(4);
  expect(view.values).toEqual([{ keys: [1] }, { keys: [0] }]);
  expect(group.get().keys).not.toBe(view.values[0].keys);
});

test('shallow comparison ignores a new container but notices new member identities', () => {
  const row = observable.box({ id: 1 });
  const tick = observable.box(0);
  const list = computed(
    () => {
      tick.get();
      return [row.get()];
    },
    { equals: comparer.shallow },
  );
  const view = record(() => list.get());
  tick.set(1);
  expect(list.get()).toBe(view.values[0]);
  row.set({ id: 1 });
  expect(view.values).toHaveLength(2);
  expect(view.values[1][0]).not.toBe(view.values[0][0]);
});

test('reading a dirty computed inside a batch returns each intermediate result immediately', () => {
  const n = observable.box(1);
  const read = vi.fn(() => n.get() * 2);
  const twice = computed(read);
  const view = record(() => twice.get());
  runInAction(() => {
    n.set(2);
    expect(twice.get()).toBe(4);
    expect(twice.get()).toBe(4);
    n.set(3);
    expect(twice.get()).toBe(6);
    expect(view.values).toEqual([2]);
  });
  expect(view.values).toEqual([2, 6]);
  expect(read).toHaveBeenCalledTimes(3);
});

test('a writable computed batches its setter and reads the normalized result back', () => {
  const clock = observable({ hours: 0, minutes: 0 });
  const total = computed(() => 60 * clock.hours + clock.minutes, {
    set: (input: number) => {
      const minutes = Math.max(0, Math.round(input));
      clock.hours = Math.floor(minutes / 60);
      clock.minutes = minutes % 60;
    },
  });
  const view = record(() => [clock.hours, clock.minutes, total.get()]);
  total.set(66.9);
  total.set(-10);
  expect(view.values).toEqual([
    [0, 0, 0],
    [1, 7, 67],
    [0, 0, 0],
  ]);
});

test('a structural comparison treats nested NaN values as stable', () => {
  const value = observable.box('x');
  const parsed = computed(() => ({ readings: [Number(value.get())] }), {
    equals: comparer.structural,
  });
  const view = record(() => parsed.get());
  value.set('y');
  value.set('2');
  value.set('02');
  expect(view.values).toEqual([{ readings: [NaN] }, { readings: [2] }]);
});

test('a comparison can suppress downstream recalculation after the input branch changes', () => {
  const data = observable({ current: 'a' as 'a' | 'b', a: 'A', b: 'a' });
  const label = computed(() => data[data.current], {
    equals: (a, b) => a.toLowerCase() === b.toLowerCase(),
  });
  const read = vi.fn(() => '(' + label.get() + ')');
  const title = computed(read);
  const view = record(() => title.get());
  data.current = 'b';
  data.a = 'old';
  expect(read).toHaveBeenCalledOnce();
  data.b = 'next';
  expect(view.values).toEqual(['(A)', '(next)']);
});

test('a getter reading a previously returned box follows the new box even if both contain zero', () => {
  const first = observable.box(0);
  const second = observable.box(0);
  const current = observable.box(first, { deep: false });
  const active = computed(() => current.get());
  const read = vi.fn(() => active.get().get());
  const value = computed(read);
  const view = record(() => value.get());
  current.set(second);
  first.set(1);
  second.set(2);
  expect(view.values).toEqual([0, 2]);
  expect(read).toHaveBeenCalledTimes(3);
});
