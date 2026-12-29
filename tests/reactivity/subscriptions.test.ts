import {
  autorun,
  computed,
  observable,
  onBecomeUnobserved,
  Reaction,
  reaction,
  runInAction,
  transaction,
  when,
} from '@xmob/core';
import { expect, onTestFinished, test, vi } from 'vitest';
import { record } from './record';

test('a new reader waits for the outermost transaction before evaluating a getter', () => {
  const id = observable.box(1);
  const read = vi.fn(() => id.get() * 2);
  const label = computed(read);
  const view = transaction(() => {
    const view = transaction(() => {
      const view = record(() => label.get());
      id.set(2);
      return view;
    });
    expect(read).not.toHaveBeenCalled();
    id.set(3);
    return view;
  });
  expect(view.values).toEqual([6]);
  expect(read).toHaveBeenCalledOnce();
});

test('a reader disposed before its first scheduled run never activates the computation', () => {
  const value = observable.box(1);
  const read = vi.fn(() => value.get());
  const result = computed(read);
  runInAction(() => {
    const stop = autorun(() => result.get());
    value.set(2);
    stop();
  });
  value.set(3);
  expect(read).not.toHaveBeenCalled();
});

test('inner and outer autoruns subscribe independently when replacing a nested reader', () => {
  const tab = observable.box<'a' | 'b'>('a');
  const data = observable({ a: 1, b: 2 });
  const outer: string[] = [];
  const inner: number[] = [];
  let stop: (() => void) | undefined;
  onTestFinished(
    autorun(() => {
      const key = tab.get();
      outer.push(key);
      stop?.();
      stop = autorun(() => inner.push(data[key]));
    }),
  );
  onTestFinished(() => stop?.());
  data.a++;
  tab.set('b');
  data.a++;
  data.b++;
  expect(outer).toEqual(['a', 'b']);
  expect(inner).toEqual([1, 2, 2, 3]);
});

test('a manually retracked reaction skips the queued version it already saw', () => {
  const source = observable.box(1);
  const twice = computed(() => source.get() * 2);
  const values: number[] = [];
  const read = () => values.push(twice.get());
  const view = new Reaction('manual', () => view.track(read));
  onTestFinished(() => view.dispose());
  view.track(read);
  transaction(() => {
    source.set(2);
    view.track(read);
  });
  expect(values).toEqual([2, 4]);
  transaction(() => {
    source.set(3);
    view.track(read);
    source.set(4);
  });
  expect(values).toEqual([2, 4, 6, 8]);
});

test('a reaction effect reads the latest state without subscribing to it', () => {
  const form = observable({ name: 'a', revision: 0 });
  const label = computed(() => form.name.toUpperCase());
  const revisions: [string, string | undefined, number][] = [];
  onTestFinished(
    reaction(
      () => label.get(),
      (name, old) => {
        revisions.push([name, old, form.revision]);
      },
      { fireImmediately: true },
    ),
  );
  form.revision++;
  form.name = 'A';
  form.name = 'b';
  form.revision++;
  expect(revisions).toEqual([
    ['A', undefined, 0],
    ['B', 'A', 1],
  ]);
});

test('writing several fields from a reaction exposes only the completed result', () => {
  const input = observable.box(0);
  const point = observable({ x: 1, y: 2 });
  const distance = computed(() => point.x ** 2 + point.y ** 2);
  const view = record(() => distance.get());
  onTestFinished(
    reaction(
      () => input.get(),
      (n) => {
        point.x = n;
        point.y = n + 1;
      },
    ),
  );
  input.set(3);
  expect(view.values).toEqual([5, 25]);
});

test('a when effect releases a computed condition and fires exactly once', () => {
  const count = observable.box(0);
  const read = vi.fn(() => count.get() >= 2);
  const enough = computed(read);
  const stop = vi.fn();
  const effect = vi.fn();
  onBecomeUnobserved(count, stop);
  onTestFinished(when(() => enough.get(), effect));
  count.set(1);
  expect(effect).not.toHaveBeenCalled();
  count.set(2);
  expect(stop).toHaveBeenCalledOnce();
  count.set(0);
  count.set(3);
  expect(effect).toHaveBeenCalledOnce();
  expect(read).toHaveBeenCalledTimes(3);
});

test('when ignores a condition that was true only inside an action', async () => {
  const status = observable.box('loading');
  const ready = computed(() => status.get() === 'ready');
  const resolved = vi.fn();
  const pending = when(() => ready.get()).then(resolved);
  runInAction(() => {
    status.set('ready');
    status.set('offline');
  });
  await Promise.resolve();
  expect(resolved).not.toHaveBeenCalled();
  status.set('ready');
  await pending;
  expect(resolved).toHaveBeenCalledOnce();
});

test('cancelling an unresolved when releases its entire computed chain', async () => {
  const id = observable.box(0);
  const valid = computed(() => id.get() > 0);
  const release = vi.fn();
  onBecomeUnobserved(id, release);
  const pending = when(() => valid.get());
  pending.cancel();
  await expect(pending).rejects.toThrow('WHEN_CANCELLED');
  expect(release).toHaveBeenCalledOnce();
  id.set(1);
  expect(release).toHaveBeenCalledOnce();
});

test('direct reads before a scheduled autorun never leave part of a chain stale', () => {
  const count = observable.box(1);
  const twice = computed(() => count.get() * 2);
  const label = computed(() => String(twice.get()));
  const pending: Array<() => void> = [];
  const snapshots: unknown[] = [];
  const stop = autorun(() => snapshots.push([count.get(), twice.get(), label.get()]), {
    scheduler: (run) => pending.push(run),
  });
  try {
    runInAction(() => {
      count.set(2);
      expect(label.get()).toBe('4');
    });
    pending.shift()!();
    count.set(3);
    expect(label.get()).toBe('6');
    count.set(4);
    expect(twice.get()).toBe(8);
    expect(pending).toHaveLength(1);
    pending.shift()!();
    expect(snapshots).toEqual([
      [2, 4, '4'],
      [4, 8, '8'],
    ]);
  } finally {
    stop();
  }
});

test('one reaction can enqueue two readers followed by another single update', () => {
  const start = observable.box(0);
  const middle = observable.box(0);
  const end = observable.box(0);
  const order: string[] = [];
  const stops = [
    reaction(
      () => start.get(),
      (value) => {
        order.push('start');
        middle.set(value);
      },
    ),
    reaction(
      () => middle.get(),
      (value) => {
        order.push('left');
        end.set(value);
      },
    ),
    reaction(
      () => middle.get(),
      () => order.push('right'),
    ),
    reaction(
      () => end.get(),
      (value) => order.push('end ' + value),
    ),
  ];
  try {
    runInAction(() => {
      start.set(1);
      start.set(2);
    });
    expect(order).toEqual(['start', 'left', 'right', 'end 2']);
    stops[2]();
    order.length = 0;
    start.set(3);
    expect(order).toEqual(['start', 'left', 'end 3']);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('a reader can dispose a queued sibling without skipping the following reader', () => {
  const source = observable.box(0);
  const seen: string[] = [];
  const stopFirst = reaction(
    () => source.get(),
    () => stopMiddle(),
  );
  const stopMiddle = autorun(() => seen.push('middle ' + source.get()));
  const stopLast = autorun(() => seen.push('last ' + source.get()));
  try {
    source.set(1);
    source.set(2);
    expect(seen).toEqual(['middle 0', 'last 0', 'last 1', 'last 2']);
  } finally {
    stopFirst();
    stopMiddle();
    stopLast();
  }
});

test('delay defers an autorun but a reaction reads its initial value synchronously', () => {
  vi.useFakeTimers();
  const source = observable.box(0);
  const seen: number[] = [];
  const pairs: [number, number][] = [];
  const read = vi.fn(() => source.get());
  const stopView = autorun(() => seen.push(source.get()), { delay: 10 });
  const stopEffect = reaction(read, (next, previous) => pairs.push([previous, next]), {
    delay: 10,
  });
  try {
    expect(read).toHaveBeenCalledOnce();
    source.set(1);
    source.set(2);
    vi.advanceTimersByTime(9);
    expect(seen).toEqual([]);
    expect(pairs).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(seen).toEqual([2]);
    expect(pairs).toEqual([[0, 2]]);
    source.set(3);
    stopEffect();
    stopView();
    vi.advanceTimersByTime(10);
    expect(read).toHaveBeenCalledTimes(2);
    expect(seen).toEqual([2]);
  } finally {
    stopEffect();
    stopView();
    vi.useRealTimers();
  }
});
