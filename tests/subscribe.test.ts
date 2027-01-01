import { expect, onTestFinished, test, vi } from 'vitest';
import {
  autorun,
  computed,
  getAtom,
  observable,
  onBecomeObserved,
  onBecomeUnobserved,
  reaction,
  runInAction,
  type IReactionDisposer,
} from '@xmob/core';
import { subscribe } from '@xmob/core/subscribe';

test('duplicate listeners own independent disposers and share one observation lifetime', () => {
  const n = observable.box(0);
  const started = vi.fn();
  const stopped = vi.fn();
  onBecomeObserved(n, started);
  onBecomeUnobserved(n, stopped);
  const log: number[] = [];
  const listener = (v: number) => log.push(v);
  const a = subscribe(n, listener);
  const b = subscribe(n, listener);
  expect(started).toHaveBeenCalledOnce();
  n.set(1);
  a();
  a();
  expect(stopped).not.toHaveBeenCalled();
  n.set(2);
  b[Symbol.dispose]();
  expect(stopped).toHaveBeenCalledOnce();
  n.set(3);
  const c = subscribe(n, listener);
  a();
  n.set(4);
  c();
  expect(started).toHaveBeenCalledTimes(2);
  expect(stopped).toHaveBeenCalledTimes(2);
  expect(log).toEqual([0, 0, 1, 1, 2, 3, 4]);
});

test('one source read serves all listeners and changes inside a batch publish once', () => {
  const n = observable.box(0);
  const read = vi.spyOn(n, 'get');
  const callback = vi.fn();
  const dispose = Array.from({ length: 1000 }, () => subscribe(n, callback));
  try {
    expect(callback).toHaveBeenCalledTimes(1000);
    read.mockClear();
    n.set(1);
    expect(read).toHaveBeenCalledOnce();
    expect(callback).toHaveBeenCalledTimes(2000);
    runInAction(() => {
      n.set(2);
      n.set(3);
      expect(callback).toHaveBeenCalledTimes(2000);
    });
    expect(read).toHaveBeenCalledTimes(2);
    expect(callback).toHaveBeenCalledTimes(3000);
    expect(callback).toHaveBeenLastCalledWith(3);
  } finally {
    dispose.forEach((stop) => stop());
    read.mockRestore();
  }
});

test('nested writes publish after the current value, including a listener added during delivery', () => {
  const n = observable.box(0);
  const log: string[] = [];
  const stops: IReactionDisposer[] = [];
  stops.push(
    subscribe(n, (v) => {
      log.push('a' + v);
      if (v === 1) {
        stops[1]();
        stops.push(subscribe(n, (x) => log.push('d' + x)));
        n.set(2);
        stops.push(subscribe(n, (x) => log.push('e' + x)));
      }
    }),
  );
  stops.push(subscribe(n, (v) => log.push('b' + v)));
  stops.push(subscribe(n, (v) => log.push('c' + v)));
  log.length = 0;
  try {
    n.set(1);
    expect(log).toEqual(['a1', 'd1', 'e2', 'c1', 'a2', 'c2', 'd2']);
    log.length = 0;
    n.set(3);
    expect(log).toEqual(['a3', 'c3', 'd3', 'e3']);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('joining a pending publication starts with the current version exactly once', () => {
  const n = observable.box(0);
  const shared = computed(() => n.get() * 2);
  const logs: number[][] = [[], [], []];
  const stops = [subscribe(shared, (v) => logs[0].push(v))];
  try {
    runInAction(() => {
      n.set(1);
      stops.push(subscribe(shared, (v) => logs[1].push(v)));
      n.set(2);
      stops.push(subscribe(shared, (v) => logs[2].push(v)));
    });
    n.set(3);
    expect(logs).toEqual([
      [0, 4, 6],
      [2, 4, 6],
      [4, 6],
    ]);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('computed subscriptions follow conditional inputs and respect custom equality', () => {
  const choose = observable.box(false);
  const a = observable.box(0);
  const b = observable.box(1);
  const read = vi.fn(() => (choose.get() ? b : a).get());
  const selected = computed(read, { equals: (x, y) => x % 2 === y % 2 });
  const log: number[] = [];
  const stop = subscribe(selected, (v) => log.push(v));
  a.set(2);
  choose.set(true);
  a.set(3);
  b.set(4);
  stop();
  b.set(5);
  expect(log).toEqual([0, 1, 4]);
  expect(read).toHaveBeenCalledTimes(4);
});

test('fixed subscriptions do not collect listener or parent reads', () => {
  const source = observable.box(0);
  const extra = observable.box('x');
  const seen: string[] = [];
  let stop!: IReactionDisposer;
  const owner = vi.fn(() => {
    stop = subscribe(source, (n) => seen.push(n + extra.get()));
  });
  const release = autorun(owner);
  extra.set('y');
  source.set(1);
  extra.set('z');
  release();
  stop();
  expect(owner).toHaveBeenCalledOnce();
  expect(seen).toEqual(['0x', '1y']);
});

test('direct listeners and tracked consumers see committed values as the graph changes', () => {
  const source = observable.box(0);
  const values: number[] = [];
  const sums: number[] = [];
  const stop = subscribe(source, (v) => values.push(v));
  source.set(1);
  const twice = computed(() => 2 * source.get());
  const track = reaction(
    () => source.get() + twice.get(),
    (v) => sums.push(v),
  );
  source.set(2);
  runInAction(() => {
    source.set(3);
    source.set(4);
  });
  track();
  source.set(5);
  stop();
  expect(values).toEqual([0, 1, 2, 4, 5]);
  expect(sums).toEqual([6, 12]);
});

test('an exception on subscription releases its edge, including a failed computed read', () => {
  const source = observable.box(0);
  const cleanup = vi.fn();
  onBecomeUnobserved(source, cleanup);
  const fail = () => {
    throw Error('initial');
  };
  expect(() => subscribe(source, fail)).toThrow('initial');
  expect(cleanup).toHaveBeenCalledOnce();
  const derived = computed(() => source.get() || fail());
  expect(() => subscribe(derived, vi.fn())).toThrow('initial');
  expect(cleanup).toHaveBeenCalledTimes(2);
  source.set(1);
  const values: number[] = [];
  const stop = subscribe(derived, (v) => values.push(v));
  expect(() => subscribe(derived, fail)).toThrow('initial');
  source.set(2);
  stop();
  expect(values).toEqual([1, 2]);
  expect(cleanup).toHaveBeenCalledTimes(3);
});

test('listener failures reach the writer after delivery and do not prevent recovery', () => {
  const source = observable.box(0);
  const values: number[] = [];
  const stops = [undefined, Error('second')].map((error) =>
    subscribe(source, (v) => {
      if (v === 1) throw error;
    }),
  );
  stops.push(subscribe(source, (v) => values.push(v)));
  const errors: unknown[] = [];
  try {
    source.set(1);
  } catch (e) {
    errors.push(e);
  }
  source.set(2);
  stops.forEach((stop) => stop());
  expect(errors).toStrictEqual([undefined]);
  expect(values).toEqual([0, 1, 2]);
});

test('a nested failure cannot replace the first error from a standalone listener', () => {
  const n = observable.box(0);
  const seen: number[] = [];
  const first = Error('first');
  onTestFinished(
    subscribe(n, (value) => {
      seen.push(value);
      if (value === 1) {
        n.set(2);
        throw first;
      }
      if (value === 2) throw Error('second');
    }),
  );
  expect(() => n.set(1)).toThrow(first);
  n.set(3);
  expect(seen).toEqual([0, 1, 2, 3]);
});

test('a failed derived value recovers, including a new value of undefined', () => {
  const n = observable.box(0);
  const value = computed(() => {
    if (n.get() === 1) throw Error('failed read');
    return undefined;
  });
  const receive = vi.fn();
  const stop = subscribe(value, receive);
  expect(() => n.set(1)).toThrow('failed read');
  n.set(2);
  expect(receive).toHaveBeenCalledTimes(2);
  stop();
});

test('observation hooks can supply a first value and release the last listener', () => {
  const source = observable.box(0);
  onBecomeObserved(source, () => source.set(5));
  const seen: number[] = [];
  const stop = subscribe(source, (v) => seen.push(v));
  getAtom(source).reportChanged();
  stop();
  expect(seen).toEqual([5, 5]);
});

test.each([false, true])(
  'subscriptions made inside a first observation hook survive it (throws %s)',
  (fail) => {
    for (const derived of [false, true]) {
      const n = observable.box(0);
      const source = derived ? computed(() => n.get()) : n;
      const nested: number[] = [];
      const outer: number[] = [];
      const released = vi.fn();
      onBecomeUnobserved(source, released);
      let stopNested!: IReactionDisposer;
      const observe = vi.fn(() => {
        stopNested = subscribe(source, (value) => nested.push(value));
        n.set(1);
        if (fail) throw Error('observation failed');
      });
      onBecomeObserved(source, observe);
      const start = () => subscribe(source, (value) => outer.push(value));
      let stopOuter: IReactionDisposer | undefined;
      try {
        if (fail) expect(start).toThrow('observation failed');
        else stopOuter = start();
        expect(observe).toHaveBeenCalledOnce();
        n.set(2);
        expect(nested).toEqual([0, 1, 2]);
        expect(outer).toEqual(fail ? [] : [1, 2]);
        expect(released).not.toHaveBeenCalled();
      } finally {
        stopNested();
        stopOuter?.();
      }
      expect(released).toHaveBeenCalledOnce();
    }
  },
);

test('a nested listener can stop before a failed observation finishes its batch', () => {
  const input = observable.box(1);
  const source = computed(() => input.get());
  const released = vi.fn();
  const stopped = vi.fn();
  onBecomeUnobserved(input, released);
  onBecomeUnobserved(source, stopped);
  let stop!: IReactionDisposer;
  const off = onBecomeObserved(source, () => {
    stop = subscribe(source, () => {});
    throw Error('failed hook');
  });
  runInAction(() => {
    expect(() => subscribe(source, () => {})).toThrow('failed hook');
    off();
    stop();
  });
  expect(released).toHaveBeenCalledOnce();
  expect(stopped).toHaveBeenCalledOnce();
  const seen: number[] = [];
  onTestFinished(subscribe(source, (value) => seen.push(value)));
  input.set(2);
  expect(seen).toEqual([1, 2]);
});

test('an initial write runs after the initial callback and respects box equality', () => {
  const n = observable.box(0);
  const log: string[] = [];
  onTestFinished(
    subscribe(n, (value) => {
      log.push('start ' + value);
      if (!value) n.set(1);
      log.push('end ' + value);
    }),
  );
  n.set(1);
  n.set(2);
  expect(log).toEqual(['start 0', 'end 0', 'start 1', 'end 1', 'start 2', 'end 2']);
});

test('an initial callback that writes and throws does not receive the queued value', () => {
  const n = observable.box(0);
  const seen: number[] = [];
  onTestFinished(subscribe(n, (v) => seen.push(v)));
  const fail = vi.fn(() => {
    n.set(1);
    throw Error('failed to start');
  });
  expect(() => subscribe(n, fail)).toThrow('failed to start');
  n.set(2);
  expect(fail).toHaveBeenCalledOnce();
  expect(seen).toEqual([0, 1, 2]);
});

test('replacing the last listener during delivery does not replay an old version', () => {
  const n = observable.box(0);
  const seen: string[] = [];
  const released = vi.fn();
  onBecomeUnobserved(n, released);
  let stop = subscribe(n, (v) => {
    seen.push('a' + v);
    if (v) {
      stop();
      stop = subscribe(n, (next) => seen.push('b' + next));
      n.set(2);
    }
  });
  n.set(1);
  n.set(3);
  expect(released).not.toHaveBeenCalled();
  stop();
  expect(released).toHaveBeenCalledOnce();
  expect(seen).toEqual(['a0', 'a1', 'b1', 'b2', 'b3']);
});

test('a listener joining a batch can become the only listener before commit', () => {
  const n = observable.box(0);
  const first = subscribe(n, () => {});
  const log: number[] = [];
  onTestFinished(
    runInAction(() => {
      n.set(1);
      const next = subscribe(n, (v) => log.push(v));
      first();
      return next;
    }),
  );
  n.set(2);
  expect(log).toEqual([1, 2]);
});

test('a pending scheduled reader stays independent of a fixed subscription', () => {
  const n = observable.box(0);
  const parity = computed(() => n.get() % 2);
  const queue: Array<() => void> = [];
  const tracked: number[] = [];
  const fixed: number[] = [];
  onTestFinished(
    autorun(() => tracked.push(parity.get()), { scheduler: (fn) => queue.push(fn) }),
  );
  queue.shift()!();
  onTestFinished(subscribe(parity, (v) => fixed.push(v)));
  n.set(1);
  n.set(2);
  n.set(3);
  expect(queue).toHaveLength(1);
  expect(tracked).toEqual([0]);
  expect(fixed).toEqual([0, 1, 0, 1]);
  queue.shift()!();
  expect(tracked).toEqual([0, 1]);
});

test('a plain getter cannot silently become a subscription', () => {
  const receive = vi.fn();
  expect(() => subscribe({ get: () => 1 }, receive)).toThrow('No observable');
  expect(receive).not.toHaveBeenCalled();
});
