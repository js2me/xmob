import { expect, test, vi } from 'vitest';
import {
  Reaction,
  observable,
  onBecomeObserved,
  onBecomeUnobserved,
  createAtom,
  autorun,
  computed,
  runInAction,
} from '@xmob/core';

test('computed filters equivalent values, detaches and reattaches on demand', () => {
  const start = vi.fn();
  const stop = vi.fn();
  const atom = createAtom('counter', start, stop);
  let n = 0;
  const parity = computed(() => {
    atom.reportObserved();
    return n % 2;
  });
  const seen: number[] = [];
  const dispose = autorun(() => seen.push(parity.get()));
  runInAction(() => {
    n++;
    atom.reportChanged();
    n++;
    atom.reportChanged();
  });
  expect(seen).toEqual([0]);
  n++;
  atom.reportChanged();
  expect(seen).toEqual([0, 1]);
  expect(start).toHaveBeenCalledTimes(1);
  dispose();
  expect(stop).toHaveBeenCalledTimes(1);
  autorun(() => parity.get())();
  expect(start).toHaveBeenCalledTimes(2);
  expect(stop).toHaveBeenCalledTimes(2);
});

test('a speculative computed read rechecks the first observation hook on commit', () => {
  let value = 'pending';
  const label = computed(() => value);
  const events: string[] = [];
  onBecomeObserved(label, () => {
    events.push('start');
    value = 'ready';
  });
  onBecomeUnobserved(label, () => events.push('stop'));
  const staged = new Reaction('render', vi.fn());
  const reads: Array<() => boolean> = [];
  staged.capture = reads;
  try {
    expect(staged.track(() => label.get())).toBe('pending');
    expect(events).toEqual([]);
    staged.capture = undefined;
    expect(staged.track(() => reads.map((read) => read()))).toEqual([true]);
    expect(label.get()).toBe('ready');
    expect(events).toEqual(['start']);
  } finally {
    staged.dispose();
  }
  expect(events).toEqual(['start', 'stop']);
});

test('a new reader inside the last-reader hook keeps the computed connected', () => {
  const input = observable.box(2);
  const read = vi.fn(() => input.get() * 2);
  const doubled = computed(read);
  const released = vi.fn();
  const results: number[] = [];
  const next = new Reaction('replacement', () => next.track(render));
  function render() {
    results.push(doubled.get());
  }
  onBecomeUnobserved(input, released);
  const off = onBecomeUnobserved(doubled, () => {
    off();
    next.track(render);
  });
  const first = autorun(() => doubled.get());
  try {
    first();
    expect(released).not.toHaveBeenCalled();
    expect(read).toHaveBeenCalledOnce();
    input.set(3);
    expect(results).toEqual([4, 6]);
  } finally {
    next.dispose();
  }
  expect(released).toHaveBeenCalledOnce();
});

test('a batch alone does not retain an unobserved computed result in xmob', () => {
  const count = observable.box(1);
  const read = vi.fn(() => ({ count: count.get() }));
  const current = computed(read);
  runInAction(() => {
    const first = current.get();
    expect(current.get()).not.toBe(first);
    count.set(2);
    expect(current.get().count).toBe(2);
  });
  expect(read).toHaveBeenCalledTimes(3);
});
