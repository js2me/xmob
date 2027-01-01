import {
  autorun,
  computed,
  observable,
  onBecomeUnobserved,
  untracked,
  type IComputedValue,
} from '@xmob/core';
import { expect, onTestFinished, test, vi } from 'vitest';
import { record } from './record';

test('autorun logs uncaught failures and retries on changes, including after a failed start', () => {
  using log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const source = observable.box(0);
  const values: number[] = [];
  const stop = autorun(() => {
    const n = source.get();
    if (n % 2 === 0) throw Error('even');
    values.push(n);
  });
  try {
    expect(log).toHaveBeenCalledOnce();
    source.set(1);
    source.set(2);
    source.set(3);
  } finally {
    stop();
  }
  source.set(4);
  expect(log).toHaveBeenCalledTimes(2);
  expect(values).toEqual([1, 3]);
});

test('an observed failure is cached and shared until the failing input changes', () => {
  const id = observable.box(0);
  const failure = new Error('missing id');
  const read = vi.fn(() => {
    if (!id.get()) throw failure;
    return id.get();
  });
  const item = computed(read);
  const errors: unknown[] = [];
  const values: number[] = [];
  const start = () =>
    autorun(() => values.push(item.get()), { onError: (e) => errors.push(e) });
  onTestFinished(start());
  onTestFinished(start());
  expect(() => item.get()).toThrow(failure);
  expect(read).toHaveBeenCalledOnce();
  expect(errors).toEqual([failure, failure]);
  id.set(1);
  expect(values).toEqual([1, 1]);
  expect(read).toHaveBeenCalledTimes(2);
});

test('a recovered result equal to the last successful value must still reach the reader', () => {
  const broken = observable.box(false);
  const status = computed(() => {
    if (broken.get()) throw new Error('unavailable');
    return undefined;
  });
  const events: string[] = [];
  onTestFinished(
    autorun(
      () => {
        status.get();
        events.push('ready');
      },
      { onError: (e) => events.push(e.message) },
    ),
  );
  broken.set(true);
  broken.set(false);
  expect(events).toEqual(['ready', 'unavailable', 'ready']);
});

test('a failed branch drops stale dependencies and can follow a new branch', () => {
  const state = observable({ useFallback: false, value: 1, fallback: 10 });
  const read = vi.fn(() => {
    if (!state.useFallback) return state.value;
    if (state.fallback < 0) throw new Error('offline');
    return state.fallback;
  });
  const result = computed(read);
  const values: number[] = [];
  const onError = vi.fn();
  onTestFinished(autorun(() => values.push(result.get()), { onError }));
  state.fallback = -1;
  state.useFallback = true;
  state.value = 2;
  expect(read).toHaveBeenCalledTimes(2);
  expect(onError).toHaveBeenCalledOnce();
  state.fallback = 20;
  state.useFallback = false;
  expect(values).toEqual([1, 20, 2]);
});

test('a parent computed can catch an error, track a fallback and stop using it after recovery', () => {
  const state = observable({ data: '', fallback: 'loading' });
  const response = computed(() => {
    if (!state.data) throw new Error('empty');
    return state.data;
  });
  const read = vi.fn(() => {
    try {
      return response.get();
    } catch {
      return state.fallback;
    }
  });
  const label = computed(read);
  const view = record(() => label.get());
  state.fallback = 'retry';
  state.data = 'loaded';
  state.fallback = 'ignored';
  expect(read).toHaveBeenCalledTimes(3);
  expect(view.values).toEqual(['loading', 'retry', 'loaded']);
});

test('a throwing computed releases even the dependencies read before the error', () => {
  const input = observable.box(0);
  const released = vi.fn();
  onBecomeUnobserved(input, released);
  const failed = computed(() => {
    input.get();
    throw new Error('invalid');
  });
  const onError = vi.fn();
  const stop = autorun(() => failed.get(), { onError });
  stop();
  input.set(1);
  expect(onError).toHaveBeenCalledOnce();
  expect(released).toHaveBeenCalledOnce();
});

test('a cycle through another getter can be broken by changing an observable condition', () => {
  const recursive = observable.box(true);
  const a: IComputedValue<number> = computed(() => (recursive.get() ? b.get() : 2));
  const b: IComputedValue<number> = computed(() => a.get() * 3);
  const values: number[] = [];
  const onError = vi.fn();
  onTestFinished(autorun(() => values.push(b.get()), { onError }));
  expect(onError).toHaveBeenCalledOnce();
  recursive.set(false);
  expect(values).toEqual([6]);
});

test('a standalone recursive read resets the running flag even on failure', () => {
  let recurse = true;
  const value: IComputedValue<number> = computed(() => (recurse ? value.get() : 7));
  expect(() => value.get()).toThrow();
  recurse = false;
  expect(value.get()).toBe(7);
});

test('tracking resumes after an exception inside untracked', () => {
  const state = observable({ ignored: 0, fallback: 1 });
  const result = computed(() => {
    try {
      return untracked(() => {
        if (!state.ignored) throw new Error('empty');
        return state.ignored;
      });
    } catch {
      return state.fallback;
    }
  });
  const view = record(() => result.get());
  state.fallback = 2;
  state.ignored = 3;
  expect(view.values).toEqual([1, 2]);
  state.fallback = 4;
  expect(view.values).toEqual([1, 2, 3]);
});

test('a throwing setter leaves both the batch and later assignments usable', () => {
  const n = observable.box(1);
  const positive = computed(() => n.get(), {
    set: (value: number) => {
      if (value < 0) throw new Error('negative');
      n.set(value);
    },
  });
  const view = record(() => positive.get());
  expect(() => positive.set(-1)).toThrow('negative');
  n.set(2);
  positive.set(3);
  expect(view.values).toEqual([1, 2, 3]);
});

test('comparers see only successive successful results within one subscription', () => {
  const n = observable.box(1);
  const equals = vi.fn((a: number, b: number) => a === b);
  const value = computed(
    () => {
      if (n.get() < 0) throw new Error('negative');
      return n.get();
    },
    { equals },
  );
  const onError = vi.fn();
  const stop = autorun(() => value.get(), { onError });
  for (const next of [2, -1, -2, 3, 4]) n.set(next);
  stop();
  const again = record(() => value.get());
  expect(again.values).toEqual([4]);
  expect(onError).toHaveBeenCalledTimes(2);
  expect(equals.mock.calls).toEqual([
    [1, 2],
    [3, 4],
  ]);
});

test('a cycle through two standalone getters releases both after a caught error', () => {
  const condition = observable.box(true);
  const left: IComputedValue<number> = computed(() => (condition.get() ? right.get() : 1));
  const right: IComputedValue<number> = computed(() => left.get() + 1);
  expect(() => right.get()).toThrow();
  condition.set(false);
  expect(right.get()).toBe(2);
  const view = record(() => right.get());
  expect(view.values).toEqual([2]);
});
