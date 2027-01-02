import { expect, onTestFinished, test, vi } from 'vitest';
import {
  Reaction,
  observable,
  getAtom,
  isObservable,
  isObservableProp,
  reaction,
  onBecomeObserved,
  onBecomeUnobserved,
  createAtom,
  autorun,
  computed,
  runInAction,
  untracked,
} from '@xmob/core';

test('alternating readers reuse the first live box and computed links until they detach', () => {
  const n = observable.box(0);
  const twice = computed(() => n.get() * 2);
  const log: number[] = [];
  const readers = [n, n, twice, twice].map((input) => autorun(() => log.push(input.get())));
  using boxReads = vi.spyOn(getAtom(n), 'reportObserved');
  using computedReads = vi.spyOn(getAtom(twice), 'reportObserved');
  try {
    n.set(1);
    n.set(2);
    expect(log).toEqual([0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 4, 4]);
    expect(boxReads).not.toHaveBeenCalled();
    expect(computedReads).not.toHaveBeenCalled();
  } finally {
    readers.forEach((stop) => stop());
  }
  onTestFinished(autorun(() => log.push(twice.get())));
  expect(boxReads).toHaveBeenCalledOnce();
  expect(computedReads).toHaveBeenCalledOnce();
  n.set(3);
  expect(log.slice(-2)).toEqual([4, 6]);
});

test('a reader can drop its first input and keep a different cached source', () => {
  const a = observable.box(1);
  const b = observable.box(2);
  const chooseA = observable.box(true);
  const log: number[] = [];
  let first = true;
  const detach = vi.fn();
  onBecomeUnobserved(a, detach);
  onTestFinished(
    autorun(() => {
      if (first) a.get();
      first = false;
      log.push((chooseA.get() ? a : b).get());
    }),
  );
  chooseA.set(false);
  expect(detach).toHaveBeenCalledOnce();
  a.set(3);
  b.set(4);
  chooseA.set(true);
  b.set(5);
  expect(log).toEqual([1, 2, 4, 3]);
});

test('a standalone write cannot revisit a reader added by the only subscriber', () => {
  const n = observable.box(0);
  const log: (number | string)[] = [];
  using nested = new Reaction('nested', () => log.push('nested'));
  onTestFinished(
    autorun(() => {
      const value = n.get();
      log.push(value);
      if (value === 1)
        nested.track(() => {
          n.get();
          n.set(2);
        });
    }),
  );
  n.set(1);
  expect(log).toEqual([0, 1]);
  n.set(3);
  expect(log).toEqual([0, 1, 3, 'nested']);
});

test('a lone reader can queue another failure without losing the original error', () => {
  const source = observable.box(0);
  const nested = observable.box(0);
  const first = new Error('first');
  using outer = new Reaction('outer', () => {
    nested.set(1);
    throw first;
  });
  const fail = vi.fn(() => {
    throw new Error('second');
  });
  using inner = new Reaction('inner', fail);
  outer.track(source.get);
  inner.track(nested.get);
  expect(() => source.set(1)).toThrow(first);
  expect(fail).toHaveBeenCalledOnce();
});

test.each([1, 1000])(
  'an equal computed result needs one check with %i subscriber(s)',
  (readers) => {
    const count = observable.box(0);
    const read = vi.fn(() => count.get() % 2);
    const parity = computed(read);
    const render = vi.fn(() => parity.get());
    const stops = Array.from({ length: readers }, () => autorun(render));
    const check = vi.spyOn(Reaction.prototype, 'changed');
    try {
      count.set(2);
      expect(check).toHaveBeenCalledOnce();
      expect(read).toHaveBeenCalledTimes(2);
      expect(render).toHaveBeenCalledTimes(readers);
      count.set(3);
      expect(render).toHaveBeenCalledTimes(2 * readers);
      check.mockClear();
      count.set(5);
      expect(check).toHaveBeenCalledOnce();
      expect(render).toHaveBeenCalledTimes(2 * readers);
    } finally {
      check.mockRestore();
      stops.forEach((stop) => stop());
    }
  },
);

test('a shared computed keeps the cached value when its custom comparer accepts a write', () => {
  const n = observable.box(0);
  const value = computed(() => ({ n: n.get() }), {
    equals: (a, b) => a.n % 2 === b.n % 2,
  });
  const seen: { n: number }[] = [];
  const stops = [autorun(() => seen.push(value.get())), autorun(() => value.get())];
  try {
    n.set(2);
    expect(value.get()).toBe(seen[0]);
    expect(seen).toEqual([{ n: 0 }]);
    n.set(3);
    expect(seen).toEqual([{ n: 0 }, { n: 3 }]);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('a shared computed preserves subscription order when a reader disposes a sibling', () => {
  const input = observable.box(0);
  const parity = computed(() => input.get() % 2);
  const log: string[] = [];
  const stops = [
    reaction(
      () => parity.get(),
      () => {
        log.push('first');
        stops[1]();
      },
    ),
    reaction(
      () => parity.get(),
      () => log.push('second'),
    ),
    reaction(
      () => parity.get(),
      () => log.push('third'),
    ),
  ];
  try {
    input.set(1);
    expect(log).toEqual(['first', 'third']);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('a write from an observation hook cannot move a later reader ahead of its sibling', () => {
  const input = observable.box(0);
  const extra = observable.box(0);
  const resource = createAtom('resource', () => extra.set(1));
  const shared = computed(() => {
    const value = input.get();
    if (value) resource.reportObserved();
    return value;
  });
  const log: string[] = [];
  onTestFinished(
    autorun(() => {
      if (shared.get()) {
        log.push('first');
        stopSecond();
      }
    }),
  );
  const stopSecond = autorun(() => {
    const value = shared.get();
    extra.get();
    if (value) log.push('second');
  });
  onTestFinished(stopSecond);

  input.set(1);
  expect(extra.get()).toBe(1);
  expect(log).toEqual(['first']);
});

test('an observation hook starts new reactions after the existing subscribers', () => {
  const input = observable.box(0);
  const log: string[] = [];
  const resource = createAtom('resource', () => {
    onTestFinished(autorun(() => log.push('new')));
  });
  const shared = computed(() => {
    const value = input.get();
    if (value) resource.reportObserved();
    return value;
  });
  for (const name of ['first', 'second'])
    onTestFinished(autorun(() => shared.get() && log.push(name)));

  input.set(1);
  expect(log).toEqual(['first', 'second', 'new']);
  input.set(2);
  expect(log.slice(3)).toEqual(['first', 'second']);
});

test.each(['box', 'computed'])(
  '1000 independent autoruns keep their own dependencies and disposal order on a %s',
  (kind) => {
    const source = observable.box(0);
    const input = kind === 'box' ? source : computed(() => source.get());
    const extra = observable.box(0);
    const calls = Array<number>(1000).fill(0);
    const log: number[] = [];
    const stops = calls.map((_, i) =>
      autorun((handle) => {
        const n = input.get();
        calls[i]++;
        if (n === 2) {
          log.push(i);
          if (i === 0) {
            stops[500]();
            stops.push(autorun(() => log.push(1000 + input.get())));
          }
          if (i === 1) extra.get();
          if (i === 2) handle.dispose();
        }
      }),
    );
    try {
      source.set(1);
      expect(calls).toEqual(Array(1000).fill(2));
      source.set(2);
      expect(log).toEqual([...calls.keys()].filter((i) => i !== 500).concat(1002));
      log.length = 0;
      extra.set(1);
      expect(log).toEqual([1]);
      source.set(3);
      extra.set(2);
      expect(calls).toEqual(
        calls.map((_, i) => (i === 1 ? 5 : i === 2 ? 3 : i === 500 ? 2 : 4)),
      );
    } finally {
      stops.forEach((stop) => stop());
    }
  },
);

test('a nested write requeues earlier readers and leaves later readers in place', () => {
  const a = observable.box(0);
  const b = observable.box(0);
  const log: string[] = [];
  onTestFinished(autorun(() => log.push('first ' + a.get() + b.get())));
  onTestFinished(
    autorun(() => {
      const n = a.get();
      log.push('second ' + n);
      if (n === 2) b.set(1);
    }),
  );
  onTestFinished(autorun(() => log.push('third ' + a.get() + b.get())));
  a.set(1);
  log.length = 0;
  a.set(2);
  expect(log).toEqual(['first 20', 'second 2', 'third 21', 'first 21']);
});

test('cleanup registered by an earlier reader runs before the next callback', () => {
  const n = observable.box(0);
  const log: string[] = [];
  let defer!: (cleanup: () => void) => void;
  onTestFinished(
    autorun(() => {
      if (n.get() === 2) defer(() => log.push('cleanup'));
    }),
  );
  onTestFinished(
    autorun((r) => {
      defer = r.onCleanup;
      log.push('read ' + n.get());
    }),
  );
  n.set(1);
  n.set(2);
  n.set(3);
  expect(log).toEqual(['read 0', 'read 1', 'cleanup', 'read 2', 'read 3']);
});

test('one reaction can deliver a shared value without tracking listener reads', () => {
  const left = observable.box(0);
  const right = observable.box(1);
  const useLeft = observable.box(true);
  const read = vi.fn(() => (useLeft.get() ? left : right).get());
  const values = new Array<number>(1000);
  const listeners = new Set(
    Array.from({ length: values.length }, (_, id) => (value: number) => {
      right.get();
      values[id] = value;
    }),
  );
  using stop = reaction(
    read,
    (value) => {
      for (const listener of listeners) listener(value);
    },
    { fireImmediately: true },
  );
  expect(values).toEqual(Array(1000).fill(0));
  right.set(2);
  expect(read).toHaveBeenCalledOnce();
  useLeft.set(false);
  expect(values).toEqual(Array(1000).fill(2));
  listeners.delete(listeners.values().next().value!);
  runInAction(() => {
    left.set(3);
    right.set(4);
    right.set(5);
  });
  expect(read).toHaveBeenCalledTimes(3);
  expect(values).toEqual([2, ...Array(999).fill(5)]);
  stop();
  right.set(6);
  expect(read).toHaveBeenCalledTimes(3);
});

test('reading a shared value mid-batch cannot swallow a published version', () => {
  const n = observable.box(0);
  const odd = computed(() => Boolean(n.get() % 2));
  const first: boolean[] = [];
  const second: boolean[] = [];
  const one = autorun(() => first.push(odd.get()));
  const two = autorun(() => second.push(odd.get()));
  try {
    runInAction(() => {
      n.set(1);
      expect(odd.get()).toBe(true);
      n.set(2);
      expect(odd.get()).toBe(false);
    });
    expect(first).toEqual([false, false]);
    expect(second).toEqual(first);
  } finally {
    one();
    two();
  }
});

test('reading a new derived value mid-batch preserves the order of existing subscribers', () => {
  const input = observable.box(0);
  const shared = computed(() => input.get() % 3);
  const label = computed(() => String(shared.get()));
  const log: (number | string)[] = [];
  const stops = [1, -1].map((sign) => autorun(() => log.push(sign * shared.get())));
  try {
    log.length = 0;
    runInAction(() => {
      input.set(1);
      expect(label.get()).toBe('1');
      stops.push(autorun(() => log.push(label.get())));
      input.set(2);
    });
    expect(log).toEqual([2, -2, '2']);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('a branch first read during a shared update already sees the current source version', () => {
  const input = observable.box(0);
  const read = vi.fn(() => input.get() * 2);
  const branch = computed(read);
  const shared = computed(() => (input.get() ? branch.get() : 0));
  const seen: number[] = [];
  const stops = [autorun(() => seen.push(shared.get())), autorun(() => shared.get())];
  try {
    input.set(1);
    expect(read).toHaveBeenCalledOnce();
    input.set(2);
    expect(read).toHaveBeenCalledTimes(2);
    expect(seen).toEqual([0, 2, 4]);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('a direct write invalidates both sides of a diamond before checking a shared value', () => {
  const n = observable.box(0);
  const left = computed(() => n.get() + 1);
  const right = computed(() => n.get() * 2);
  const total = computed(() => left.get() + right.get());
  const log: number[] = [];
  const stops = [autorun(() => log.push(total.get())), autorun(() => left.get())];
  try {
    n.set(1);
    expect(log).toEqual([1, 4]);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('a failing reader does not prevent a sibling from recovering on the next write', () => {
  const n = observable.box(0);
  const value = computed(() => {
    if (n.get() === 1) throw Error('offline');
    return n.get();
  });
  const seen: number[] = [];
  const error = vi.fn();
  const first = autorun(() => value.get(), {
    onError: (cause) => {
      throw cause;
    },
  });
  const second = autorun(() => seen.push(value.get()), { onError: error });
  try {
    expect(() => n.set(1)).toThrow('offline');
    expect(error).toHaveBeenCalledOnce();
    n.set(2);
    expect(seen).toEqual([0, 2]);
  } finally {
    first();
    second();
  }
});

test('a shared computed can acquire a derived reader and a second input', () => {
  const n = observable.box(0);
  const extra = observable.box(0);
  const parity = computed(() => n.get() % 2);
  const label = computed(() => String(parity.get()));
  const values: number[] = [];
  const labels: string[] = [];
  const stops = [
    autorun(() => parity.get()),
    autorun(() => values.push(parity.get() && extra.get())),
  ];
  try {
    n.set(1);
    runInAction(() => {
      n.set(3);
      extra.set(2);
    });
    stops.push(autorun(() => labels.push(label.get())));
    runInAction(() => {
      n.set(4);
      expect(label.get()).toBe('0');
    });
    extra.set(5);
    expect(values).toEqual([0, 0, 2, 0]);
    expect(labels).toEqual(['1', '0']);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('a shared computed stays lazy while every reader is waiting for its scheduler', () => {
  const n = observable.box(0);
  const read = vi.fn(() => n.get() % 2);
  const parity = computed(read);
  const queue: Array<() => void> = [];
  const renders: number[] = [];
  const stops = Array.from({ length: 2 }, () =>
    autorun(() => renders.push(parity.get()), { scheduler: (run) => queue.push(run) }),
  );
  try {
    queue.splice(0).forEach((run) => run());
    n.set(1);
    n.set(2);
    n.set(3);
    expect(queue).toHaveLength(2);
    expect(read).toHaveBeenCalledTimes(2);
    queue.splice(0).forEach((run) => run());
    expect(renders).toEqual([0, 0, 1, 1]);
    n.set(5);
    expect(queue).toHaveLength(0);
  } finally {
    stops.forEach((stop) => stop());
  }
});

test('an indexed selection reevaluates only the previous and next row', () => {
  const selected = observable.map([[0, true]]);
  const checks: number[] = [];
  const rows: boolean[] = [];
  const stops = Array.from({ length: 1000 }, (_, id) => {
    const active = computed(() => {
      checks.push(id);
      return selected.has(id);
    });
    return autorun(() => (rows[id] = active.get()));
  });
  try {
    checks.length = 0;
    selected.replace([[73, true]]);
    expect(checks).toEqual([0, 73]);
    expect(rows[0]).toBe(false);
    expect(rows[73]).toBe(true);
    selected.replace([[73, true]]);
    expect(checks).toHaveLength(2);
  } finally {
    stops.forEach((stop) => stop());
  }
});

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

test('a speculative render shares a computed result and releases its map keys without committing', () => {
  const rows = observable.map({ avatar: 128 });
  const hook = vi.fn();
  const read = vi.fn(() => ({ size: rows.get('avatar') }));
  const images = computed(read);
  onBecomeObserved(images, hook);
  onBecomeUnobserved(images, hook);
  const staged = new Reaction('render', hook);
  staged.capture = [];
  const render = () => [images.get(), images.get()];
  const [first, same] = staged.track(render)!;
  expect(same).toBe(first);
  expect(isObservableProp(rows, 'avatar')).toBe(false);
  rows.set('avatar', 64);
  const [next, again] = staged.track(render)!;
  expect(next).toEqual({ size: 64 });
  expect(again).toBe(next);
  expect(read).toHaveBeenCalledTimes(2);
  staged.dispose();
  expect(hook).not.toHaveBeenCalled();
  expect(isObservableProp(rows, 'avatar')).toBe(false);
});

test('activating a cached chain subscribes once and picks up data supplied by the first reader', () => {
  const count = observable.box(0);
  const first = computed(() => count.get() + 1);
  const last = computed(() => first.get() * 2);
  const events: string[] = [];
  for (const [name, source] of Object.entries({ count, first, last })) {
    onBecomeObserved(source, () => events.push('+' + name));
    onBecomeUnobserved(source, () => events.push('-' + name));
  }
  onBecomeObserved(count, () => count.set(2));
  const values: number[] = [];
  const stop = runInAction(() => {
    expect(last.get()).toBe(2);
    expect(events).toEqual([]);
    return autorun(() => values.push(last.get()));
  });
  count.set(3);
  stop();
  expect(values).toEqual([6, 8]);
  expect(events).toEqual(['+last', '+first', '+count', '-last', '-first', '-count']);
});

test('a temporary keyed subscription is released when an action or a reaction fails', () => {
  const rows = observable.map<string, number>();
  const item = computed(() => ({ count: rows.get('a') }));
  for (const phase of ['action', 'reaction']) {
    expect(() =>
      runInAction(() => {
        const before = item.get();
        rows.set('b', 1);
        expect(item.get()).toBe(before);
        rows.set('a', 1);
        expect(item.get()).toEqual({ count: 1 });
        const fail = () => {
          throw Error(phase);
        };
        if (phase === 'action') fail();
        else
          autorun(fail, {
            onError(error) {
              throw error;
            },
          });
      }),
    ).toThrow(phase);
    expect(isObservableProp(rows, 'a')).toBe(false);
    rows.clear();
  }
});

test('a circular reaction does not retain the batch cache', () => {
  const rows = observable.map({ a: 1 });
  const result = computed(() => rows.get('a'));
  const tick = observable.box(0);
  const stop = reaction(
    () => tick.get(),
    (next) => tick.set(next + 1),
  );
  try {
    expect(() =>
      runInAction(() => {
        result.get();
        tick.set(1);
      }),
    ).toThrow(/Circular reaction/);
  } finally {
    stop();
  }
  expect(isObservableProp(rows, 'a')).toBe(false);
  expect(result.get()).toBe(1);
});

test('the global graph and atoms from an incompatible graph are not observables', () => {
  const previous = { [Symbol.for('@xmob/4/a')]: 'computed' };
  const legacy = { [Symbol.for('@xmob')]: 'computed' };
  for (const value of [
    globalThis,
    legacy,
    previous,
    { [Symbol.for('@xmob/4/m')]: new Map() },
  ]) {
    expect(isObservable(value)).toBe(false);
    expect(() => getAtom(value)).toThrow(/No observable/);
  }
});

test('explicit detach releases a reaction outside a transaction without disposing it', () => {
  const start = vi.fn();
  const stop = vi.fn();
  const source = createAtom('detachable', start, stop);
  const invalidate = vi.fn();
  const reader = new Reaction('reader', invalidate);
  const read = () => source.reportObserved();
  reader.track(read);
  reader.detach();
  source.reportChanged();
  expect(invalidate).not.toHaveBeenCalled();
  expect(stop).toHaveBeenCalledOnce();
  expect(reader.track(read)).toBe(true);
  source.reportChanged();
  expect(invalidate).toHaveBeenCalledOnce();
  reader.dispose();
  expect(start).toHaveBeenCalledTimes(2);
  expect(stop).toHaveBeenCalledTimes(2);
});

test('a staged keepAlive read stays temporary until the view commits', () => {
  const enter = vi.fn();
  const leave = vi.fn();
  const ticks = createAtom('clock', enter, leave);
  const read = vi.fn(() => {
    ticks.reportObserved();
    return {};
  });
  const value = computed(read, { keepAlive: true });
  const staged = new Reaction('preview', vi.fn());
  const reads: Array<() => boolean> = [];
  staged.capture = reads;
  const [first, same] = staged.track(() => [value.get(), value.get()])!;
  expect(same).toBe(first);
  expect(read).toHaveBeenCalledOnce();
  expect(enter).not.toHaveBeenCalled();
  expect(leave).not.toHaveBeenCalled();

  reads.length = 0;
  const next = staged.track(() => value.get());
  expect(next).not.toBe(first);
  expect(enter).not.toHaveBeenCalled();
  staged.capture = undefined;
  expect(staged.track(() => reads.map((replay) => replay()))).toEqual([true]);
  expect(enter).toHaveBeenCalledOnce();
  staged.dispose();

  const committed = value.get();
  expect(value.get()).toBe(committed);
  expect(read).toHaveBeenCalledTimes(3);
  expect(leave).not.toHaveBeenCalled();
});

test('nested untracked actions keep a speculative keepAlive read temporary', () => {
  const source = observable.box(3);
  const start = vi.fn();
  const read = vi.fn(() => source.get());
  const value = computed(read, { keepAlive: true });
  const preview = new Reaction('preview', vi.fn());
  preview.capture = [];
  const off = onBecomeObserved(source, start);
  const render = () => runInAction(() => untracked(() => value.get() + value.get()));
  try {
    expect(preview.track(render)).toBe(6);
    expect(preview.track(render)).toBe(6);
    expect(read).toHaveBeenCalledTimes(2);
    expect(preview.capture).toEqual([]);
    expect(start).not.toHaveBeenCalled();
  } finally {
    preview.dispose();
    off();
  }
});

test('replaying a caught error notices recovery even when the next answer is undefined', () => {
  let failed = true;
  const value = computed(() => {
    if (failed) throw undefined;
    return undefined;
  });
  const staged = new Reaction('recovery', vi.fn());
  const reads: Array<() => boolean> = [];
  staged.capture = reads;
  staged.track(() => expect(() => value.get()).toThrow());
  failed = false;
  staged.capture = undefined;
  expect(staged.track(() => reads.map((replay) => replay()))).toEqual([true]);
  expect(value.get()).toBeUndefined();
  staged.dispose();
});

test('a computed can consume several writes before the batch commits', () => {
  const count = observable.box(0);
  const twice = computed(() => count.get() * 2);
  const seen: number[] = [];
  const stop = autorun(() => seen.push(twice.get()));
  runInAction(() => {
    count.set(1);
    count.set(2);
    expect(twice.get()).toBe(4);
    count.set(3);
    expect(twice.get()).toBe(6);
    count.set(4);
  });
  stop();
  expect(seen).toEqual([0, 8]);
});

test('a cycle interrupted by the queue limit can recover on the next change', () => {
  const count = observable.box(0);
  const seen: number[] = [];
  let loop = true;
  const stop = reaction(
    () => count.get(),
    (next) => {
      seen.push(next);
      if (loop) count.set(next + 1);
    },
  );
  try {
    expect(() => count.set(1)).toThrow(/Circular reaction/);
    loop = false;
    count.set(-1);
    expect(seen.at(-1)).toBe(-1);
  } finally {
    stop();
  }
});

test('detaching during a track allows a later read of the same set to subscribe', () => {
  const paths = observable.set<string>();
  const invalidate = vi.fn();
  const reader = new Reaction('reader', invalidate);
  reader.track(() => {
    paths.has('a');
    reader.detach();
    paths.has('b');
  });
  paths.add('b');
  reader.dispose();
  expect(invalidate).toHaveBeenCalledOnce();
});

test('detaching after a matched read can replace the entire dependency list', () => {
  const first = observable.box(1);
  const next = observable.box(2);
  const invalidate = vi.fn();
  const reader = new Reaction('reader', invalidate);
  try {
    reader.track(() => first.get());
    reader.track(() => {
      first.get();
      reader.detach();
      next.get();
    });
    first.set(3);
    expect(invalidate).not.toHaveBeenCalled();
    next.set(4);
    expect(invalidate).toHaveBeenCalledOnce();
  } finally {
    reader.dispose();
  }
});

test('retrying a box read after a failed observation hook still subscribes', () => {
  const input = observable.box(0);
  const start = vi.fn().mockImplementationOnce(() => {
    throw Error('offline');
  });
  const stop = vi.fn();
  onBecomeObserved(input, start);
  onBecomeUnobserved(input, stop);
  const invalidate = vi.fn();
  const reader = new Reaction('reader', invalidate);
  try {
    reader.track(() => {
      expect(() => input.get()).toThrow('offline');
      expect(input.get()).toBe(0);
    });
    input.set(1);
    expect(start).toHaveBeenCalledTimes(2);
    expect(invalidate).toHaveBeenCalledOnce();
  } finally {
    reader.dispose();
  }
  expect(stop).toHaveBeenCalledOnce();
});

test('a repeated read after a write keeps the newest version of a matched input', () => {
  const first = observable.box(1);
  const last = observable.box(2);
  const invalidate = vi.fn();
  const reader = new Reaction('reader', invalidate);
  const read = () => first.get() + last.get();
  try {
    reader.track(read);
    reader.track(() => {
      read();
      last.set(3);
      return last.get();
    });
    expect(invalidate).not.toHaveBeenCalled();
    expect(reader.changed()).toBe(false);
    first.set(4);
    expect(invalidate).toHaveBeenCalledOnce();
  } finally {
    reader.dispose();
  }
});

test('a nonconsecutive read after a write updates the version of the earlier input', () => {
  const first = observable.box(1);
  const last = observable.box(2);
  const invalidate = vi.fn();
  const reader = new Reaction('reader', invalidate);
  try {
    reader.track(() => first.get() + last.get());
    reader.track(() => {
      first.get();
      first.set(3);
      last.get();
      expect(first.get()).toBe(3);
    });
    expect(invalidate).not.toHaveBeenCalled();
    expect(reader.changed()).toBe(false);
    last.set(4);
    expect(invalidate).toHaveBeenCalledOnce();
  } finally {
    reader.dispose();
  }
});

test('direct atom reads and box reads share the latest version in either order', () => {
  const box = observable.box(0);
  const atom = getAtom(box);
  const invalidate = vi.fn();
  const reader = new Reaction('box', invalidate);
  try {
    reader.track(() => box.get());
    reader.track(() => {
      box.get();
      box.set(1);
      atom.reportObserved();
    });
    reader.track(() => {
      atom.reportObserved();
      box.set(2);
      box.get();
    });
    expect(invalidate).not.toHaveBeenCalled();
    expect(reader.changed()).toBe(false);
    box.set(3);
    expect(invalidate).toHaveBeenCalledOnce();
  } finally {
    reader.dispose();
  }
});

test('nested set readers subscribe independently, including after a write and a branch switch', () => {
  const paths = observable.set(['a']);
  const other = observable.set<string>();
  const active = observable.box(true);
  const first: boolean[] = [];
  const second: boolean[] = [];
  const inner = computed(() => paths.has('a'));
  const stop = autorun(() => {
    const current = active.get() ? paths : other;
    first.push(current.has('a'));
    second.push(inner.get() && current.has('b'));
  });
  runInAction(() => {
    paths.delete('a');
    expect(inner.get()).toBe(false);
    paths.add('a');
    paths.add('b');
  });
  active.set(false);
  paths.delete('b');
  other.add('a');
  stop();
  expect(first).toEqual([true, true, false, true]);
  expect(second).toEqual([false, true, false, false]);
});

test('nested readers can reuse the same inputs at different positions and drop old branches', () => {
  const a = observable.box(1);
  const b = observable.box(2);
  const c = observable.box(3);
  const outerChange = vi.fn();
  const innerChange = vi.fn();
  const outer = new Reaction('outer', outerChange);
  const inner = new Reaction('inner', innerChange);
  try {
    outer.track(() => a.get() + b.get());
    outer.track(() => {
      a.get();
      inner.track(() => b.get() + a.get());
      a.set(4);
      b.get();
      a.get();
    });
    expect(outer.changed()).toBe(false);
    expect(outerChange).not.toHaveBeenCalled();
    expect(innerChange).toHaveBeenCalledOnce();
    inner.track(() => c.get() + b.get());
    outer.track(() => a.get() + a.get());
    b.set(5);
    expect(outerChange).not.toHaveBeenCalled();
    expect(innerChange).toHaveBeenCalledTimes(2);
    a.set(6);
    expect(outerChange).toHaveBeenCalledOnce();
  } finally {
    inner.dispose();
    outer.dispose();
  }
});
