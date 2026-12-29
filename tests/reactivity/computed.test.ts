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

test('a getter and setter share their context across tracked and standalone reads', () => {
  const order = observable({ price: 3, quantity: 2 });
  const total = computed(
    function (this: typeof order) {
      return this.price * this.quantity;
    },
    {
      context: order,
      set(this: typeof order, next: number) {
        this.quantity = next / this.price;
      },
    },
  );
  expect(total.get()).toBe(6);
  const view = record(() => total.get());
  total.set(12);
  order.price = 4;
  expect(view.values).toEqual([6, 12, 16]);
  view.stop();
  total.set(20);
  expect(order.quantity).toBe(5);
  expect(total.get()).toBe(20);
});

test('a standalone read can start a subscriber without leaking its own result', () => {
  const count = observable.box(0);
  let view: ReturnType<typeof record<number>> | undefined;
  let calls = 0;
  const result = computed((): number => {
    if (!calls++) view = record(() => result.get());
    return count.get();
  });
  expect(result.get()).toBe(0);
  expect(calls).toBe(2);
  count.set(1);
  expect(view!.values).toEqual([0, 1]);
  expect(result.get()).toBe(1);
  expect(calls).toBe(3);
});

test('reading a cached getter many times sees writes and tracks its final dependency', () => {
  const count = observable.box(2);
  const read = vi.fn(() => count.get() * 2);
  const doubled = computed(read, { keepAlive: true });
  const repeat = () => Array.from({ length: 10 }, () => doubled.get());
  expect(repeat()).toEqual(Array(10).fill(4));
  const view = record(repeat);
  runInAction(() => {
    count.set(3);
    expect(repeat()).toEqual(Array(10).fill(6));
    count.set(4);
  });
  expect(view.values).toEqual([Array(10).fill(4), Array(10).fill(8)]);
  expect(read).toHaveBeenCalledTimes(3);
});

test('a standalone read after disposal never reuses a stale tracked value or error', () => {
  const input = observable.box(1);
  const read = vi.fn(() => {
    if (!input.get()) throw Error('empty');
    return { id: input.get() };
  });
  const item = computed(read);
  const initial = record(() => item.get());
  initial.stop();
  expect(item.get()).not.toBe(initial.values[0]);
  input.set(0);
  expect(() => item.get()).toThrow('empty');
  input.set(2);
  const direct = item.get();
  const next = record(() => item.get());
  expect(next.values).toEqual([{ id: 2 }]);
  expect(next.values[0]).not.toBe(direct);
  expect(read).toHaveBeenCalledTimes(5);
});

test.each(['structural', 'shallow'] as const)(
  '%s equality publishes a new map when the order of the same entries changes',
  (kind) => {
    const rows = observable.map({ a: 1, b: 2 });
    const snapshot = computed(() => new Map(rows), { equals: comparer[kind] });
    const view = record(() => [...snapshot.get().keys()]);
    rows.replace({ b: 2, a: 1 });
    rows.replace({ b: 2, a: 1 });
    expect(view.values).toEqual([
      ['a', 'b'],
      ['b', 'a'],
    ]);
  },
);

test.each(['structural', 'shallow'] as const)(
  '%s map comparison preserves NaN keys, missing values and key order',
  (kind) => {
    const compare = comparer[kind];
    const original = new Map([
      [NaN, undefined],
      [0, 'zero'],
    ]);
    expect(
      compare(
        original,
        new Map([
          [NaN, undefined],
          [-0, 'zero'],
        ]),
      ),
    ).toBe(true);
    expect(
      compare(
        original,
        new Map([
          [1, undefined],
          [0, 'zero'],
        ]),
      ),
    ).toBe(false);
    expect(
      compare(
        original,
        new Map([
          [0, 'zero'],
          [NaN, undefined],
        ]),
      ),
    ).toBe(false);
    expect(
      compare(
        original,
        new Map([
          [NaN, undefined],
          [0, 'other'],
        ]),
      ),
    ).toBe(false);
  },
);

test('a cached error is rethrown on a direct read and clears on a later write', () => {
  const id = observable.box(0);
  const failure = new Error('invalid id');
  const read = vi.fn(() => {
    if (!id.get()) throw failure;
    return id.get();
  });
  const current = computed(read, { keepAlive: true });
  expect(() => current.get()).toThrow(failure);
  expect(() => current.get()).toThrow(failure);
  expect(read).toHaveBeenCalledOnce();
  id.set(1);
  expect(current.get()).toBe(1);
  id.set(0);
  expect(() => current.get()).toThrow(failure);
  expect(read).toHaveBeenCalledTimes(3);
});

test('a cached result read between writes is checked again at the end of the action', () => {
  const source = observable.box(0);
  const page = computed(() => source.get() % 3, { keepAlive: true });
  const view = record(() => page.get());
  runInAction(() => {
    source.set(3);
    expect(page.get()).toBe(0);
    source.set(4);
    expect(page.get()).toBe(1);
    source.set(6);
  });
  expect(view.values).toEqual([0, 0]);
  expect(page.get()).toBe(0);
});
