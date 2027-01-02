import { expect, test, vi } from 'vitest';
import {
  Reaction,
  action,
  autorun,
  computed,
  observable,
  reaction,
  runInAction,
  onBecomeUnobserved,
  when,
} from '@xmob/core';

test('subscriptions created inside a batch first see the committed state', () => {
  const ready = observable.box(false);
  const log: boolean[] = [];
  const stop = runInAction(() => {
    const dispose = reaction(
      () => ready.get(),
      (value) => log.push(value),
      { fireImmediately: true },
    );
    expect(log).toEqual([]);
    ready.set(true);
    return dispose;
  });
  expect(log).toEqual([true]);
  stop();
});

test('a just-attached ref can be initialized during its first read', () => {
  const current = observable.box<string | null>(null);
  const invalidated = vi.fn();
  const render = new Reaction('ref', invalidated);
  render.track(() => {
    if (current.get() === null) runInAction(() => current.set('node'));
  });
  expect(invalidated).not.toHaveBeenCalled();
  current.set(null);
  expect(invalidated).toHaveBeenCalledOnce();
  render.dispose();
});

test('an autorun error is reported without stranding a sibling or losing the subscription', () => {
  using log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const state = observable.box(0);
  const failure = new Error('failure');
  const seen: number[] = [];
  const recovered: number[] = [];
  const stop = autorun(
    () => {
      const value = state.get();
      if (value === 1) throw failure;
      recovered.push(value);
    },
    { name: 'reader' },
  );
  const dispose = autorun(() => seen.push(state.get()));
  state.set(1);
  state.set(2);
  dispose();
  stop();
  expect(log).toHaveBeenCalledExactlyOnceWith('Uncaught error in autorun', 'reader', failure);
  expect(recovered).toEqual([0, 2]);
  expect(seen).toEqual([0, 1, 2]);
});

test('a scheduled autorun keeps only the reads and cleanup from its failed branch', () => {
  using log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const active = observable.box(false);
  const old = observable.box(1);
  const next = observable.box(0);
  const tasks: (() => void)[] = [];
  const values: number[] = [];
  const cleaned: number[] = [];
  const stop = autorun(
    (r) => {
      const n = (active.get() ? next : old).get();
      r.onCleanup(() => cleaned.push(n));
      if (!n) throw Error('missing value');
      values.push(n);
    },
    { scheduler: (run) => tasks.push(run) },
  );
  tasks.shift()!();
  active.set(true);
  tasks.shift()!();
  expect(log).toHaveBeenCalledOnce();
  expect(cleaned).toEqual([1]);
  old.set(2);
  expect(tasks).toHaveLength(0);
  next.set(3);
  tasks.shift()!();
  stop();
  expect(values).toEqual([1, 3]);
  expect(cleaned).toEqual([1, 0, 3]);
});

test('a logger reading observable context does not subscribe an enclosing reaction', () => {
  const context = observable.box('first');
  using log = vi.spyOn(console, 'error').mockImplementation(() => {
    context.get();
  });
  const invalidate = vi.fn();
  const parent = new Reaction('parent', invalidate);
  const tasks: (() => void)[] = [];
  const stop = autorun(
    () => {
      throw Error('invalid');
    },
    { scheduler: (run) => tasks.push(run) },
  );
  try {
    parent.track(tasks.shift()!);
    context.set('second');
    expect(log).toHaveBeenCalledOnce();
    expect(invalidate).not.toHaveBeenCalled();
    expect(tasks).toHaveLength(0);
  } finally {
    stop();
    parent.dispose();
  }
});

test.each(['reaction', 'cleanup'])(
  'multiple %s failures preserve the first thrown value',
  (phase) => {
    const source = observable.box(false);
    const failures = [undefined, new Error('second')];
    const seen: unknown[] = [];
    for (const failure of failures) {
      const fail = () => {
        seen.push(failure);
        throw failure;
      };
      if (phase === 'reaction') reaction(() => source.get(), fail);
      else onBecomeUnobserved(source, fail);
    }
    const stop = autorun(() => source.get());
    const caught: unknown[] = [];
    try {
      if (phase === 'reaction') source.set(true);
      else stop();
    } catch (error) {
      caught.push(error);
    } finally {
      stop();
    }
    expect(seen).toEqual(failures);
    expect(caught).toStrictEqual([undefined]);
  },
);

test('dirty diamonds update once and computed equality gates downstream work', () => {
  const source = observable.box(0);
  const even = computed(() => source.get() % 2 === 0);
  const count = vi.fn(() => (even.get() ? 'even' : 'odd'));
  const parity = computed(count);
  const both = computed(() => parity.get() + ':' + source.get());
  const seen: string[] = [];
  const dispose = autorun(() => seen.push(both.get()));
  runInAction(() => {
    source.set(1);
    expect(both.get()).toBe('odd:1');
    source.set(2);
  });
  source.set(4);
  expect(count).toHaveBeenCalledTimes(3);
  expect(seen).toEqual(['even:0', 'even:2', 'even:4']);
  dispose();
});

test('scheduled updates coalesce and abort before a delayed execution', () => {
  const n = observable.box(1);
  const runs: (() => void)[] = [];
  const controller = new AbortController();
  const values: number[] = [];
  reaction(
    () => n.get(),
    (value) => values.push(value),
    {
      signal: controller.signal,
      fireImmediately: true,
      scheduler: (run) => runs.push(run),
    },
  );
  n.set(2);
  n.set(3);
  expect(runs).toHaveLength(1);
  runs.shift()!();
  expect(values).toEqual([1, 3]);
  n.set(4);
  controller.abort();
  runs.shift()!();
  expect(values).toEqual([1, 3]);
});

test('computed errors recover on a later change and handled actions always leave the batch', () => {
  const source = observable.box(0);
  const value = computed(() => {
    if (!source.get()) throw new Error('empty');
    return source.get();
  });
  const errors = vi.fn();
  const log: number[] = [];
  const stop = autorun(() => log.push(value.get()), { onError: errors });
  expect(errors).toHaveBeenCalledOnce();
  expect(
    action(() => {
      source.set(1);
      throw new Error('action failed');
    }),
  ).toThrow('action failed');
  expect(log).toEqual([1]);
  stop();
});

test('disposing inside a running reaction releases old and new dependencies', () => {
  const a = observable.box(true);
  const b = observable.box(0);
  const releases = vi.fn();
  onBecomeUnobserved(a, releases);
  onBecomeUnobserved(b, releases);
  autorun((r) => {
    if (!a.get()) {
      b.get();
      r.dispose();
    }
  });
  a.set(false);
  expect(releases).toHaveBeenCalledTimes(2);
});

test('an exception in the initial error handler cannot leak a subscription', () => {
  const state = observable.box(0);
  const released = vi.fn();
  onBecomeUnobserved(state, released);
  expect(() =>
    autorun(
      () => {
        state.get();
        throw new Error('read');
      },
      {
        onError: () => {
          throw new Error('handler');
        },
      },
    ),
  ).toThrow('handler');
  expect(released).toHaveBeenCalledOnce();
  expect(() => state.set(1)).not.toThrow();
});

test('a failed scheduler releases tracked dependencies', () => {
  const state = observable.box(0);
  const released = vi.fn();
  onBecomeUnobserved(state, released);
  reaction(
    () => state.get(),
    () => {},
    {
      scheduler: () => {
        throw new Error('scheduler');
      },
    },
  );
  expect(() => state.set(1)).toThrow('scheduler');
  expect(released).toHaveBeenCalledOnce();
});

test('a failed unobserved callback does not strand other resources', () => {
  const a = observable.box(0);
  const b = observable.box(0);
  const cleaned = vi.fn();
  onBecomeUnobserved(a, () => {
    throw new Error('release');
  });
  onBecomeUnobserved(a, cleaned);
  onBecomeUnobserved(b, cleaned);
  const stop = autorun(() => a.get() + b.get());
  expect(stop).toThrow('release');
  stop();
  expect(cleaned).toHaveBeenCalledTimes(2);
});

test('when releases observers on a predicate error or a failing callback', async () => {
  const flag = observable.box(false);
  const release = vi.fn();
  const onError = vi.fn();
  onBecomeUnobserved(flag, release);
  const task = when(() => {
    flag.get();
    throw Error('predicate');
  });
  await expect(task).rejects.toThrow('predicate');
  const stop = when(
    () => flag.get(),
    () => {
      throw Error('callback');
    },
    { onError },
  );
  flag.set(true);
  expect(onError).toHaveBeenCalledOnce();
  expect(onError.mock.calls[0]?.[0]).toMatchObject({ message: 'callback' });
  stop();
  expect(release).toHaveBeenCalledTimes(2);
});

test('when invokes its predicate without the autorun handle, including after a change', async () => {
  const flag = observable.box(false);
  const ready = vi.fn(() => flag.get());
  const wait = when(ready);
  flag.set(true);
  await wait;
  expect(ready.mock.calls).toEqual([[], []]);
});

test('custom schedulers run unbound and scheduled work respects disposal', () => {
  const source = observable.box(0);
  const events: number[] = [];
  const tasks: Array<() => void> = [];
  function scheduler(this: unknown, run: () => void) {
    expect(this).toBeUndefined();
    tasks.push(run);
  }
  const stop = reaction(
    () => source.get(),
    (value) => events.push(value),
    { scheduler },
  );
  source.set(1);
  source.set(2);
  expect(tasks).toHaveLength(1);
  tasks.shift()!();
  expect(events).toEqual([2]);
  source.set(3);
  stop();
  tasks.shift()!();
  expect(events).toEqual([2]);
});

test('a scheduled autorun batches cleanup with the following read outside the writer', () => {
  const input = observable.box(0);
  const first = observable.box(0);
  const last = observable.box(0);
  const pairs: number[][] = [];
  const tasks: Array<() => void> = [];
  const stop = autorun(() => pairs.push([first.get(), last.get()]));
  const delayed = autorun(
    (r) => {
      const n = input.get();
      last.set(n);
      r.onCleanup(() => first.set(n + 1));
    },
    { scheduler: (run) => tasks.push(run) },
  );
  try {
    tasks.shift()!();
    input.set(1);
    expect(pairs).toEqual([[0, 0]]);
    tasks.shift()!();
    expect(pairs).toEqual([
      [0, 0],
      [1, 1],
    ]);
  } finally {
    stop();
    delayed();
  }
});
