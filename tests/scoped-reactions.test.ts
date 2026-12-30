import { expect, test, vi } from 'vitest';
import {
  Injector,
  autorun,
  computed,
  createInjector,
  inject,
  isBoxedObservable,
  isObservable,
  observable,
  reaction,
  runInAction,
  toJS,
  untracked,
  when,
} from '@xmob/core';
import { createBatchScheduler, signal } from '@xmob/core/internal';

test('renderer notifications run once after queued reactions, even in nested actions', () => {
  const count = signal(0);
  const render = vi.fn(() => count.get());
  const schedule = createBatchScheduler(render);
  const stop = reaction(count.get, (n) => {
    schedule();
    if (n < 3) count.set(n + 1);
  });
  try {
    runInAction(() => {
      schedule();
      runInAction(() => count.set(1));
      expect(render).not.toHaveBeenCalled();
    });
    expect(render).toHaveBeenCalledTimes(1);
    expect(render).toHaveReturnedWith(3);
    schedule();
    expect(render).toHaveBeenCalledTimes(2);
  } finally {
    stop();
  }
});

test('a failing renderer does not block another renderer or a later transaction', () => {
  const render = vi.fn().mockImplementationOnce(() => {
    throw Error('render');
  });
  const first = createBatchScheduler(render);
  const second = createBatchScheduler(render);
  expect(() =>
    runInAction(() => {
      first();
      second();
    }),
  ).toThrow('render');
  expect(render).toHaveBeenCalledTimes(2);
  runInAction(first);
  expect(render).toHaveBeenCalledTimes(3);
});

test('internal boxes share the observable graph without converting snapshots', () => {
  const source = { nested: { count: 1 }, items: ['one'] };
  const box = signal(source);
  const shallow = observable.box(source, { deep: false });
  const deep = observable.box(source);
  expect(isBoxedObservable(box)).toBe(true);
  expect(isObservable(box)).toBe(true);
  expect(box.get()).toBe(source);
  expect(shallow.get()).toBe(source);
  expect(toJS(box)).toBe(source);
  expect(isObservable(deep.get().items)).toBe(true);
  const seen: number[] = [];
  const stop = autorun(() => seen.push(box.get().nested.count));
  source.nested.count++;
  box.set(source);
  expect(seen).toEqual([1]);
  box.set({ ...source });
  expect(seen).toEqual([1, 2]);
  stop();
});

test('autorun shares the model owner, tracks computed values and cleans up exactly once', () => {
  const scope = createInjector();
  const count = observable.box(1);
  const state = observable({ step: 2 });
  const product = computed(() => state.step * count.get());
  const log: number[] = [];
  const stop = scope.run(() =>
    autorun(({ onCleanup }) => {
      expect(inject.get(Injector)).toBe(scope);
      const value = product.get();
      log.push(value);
      onCleanup(() => log.push(-value));
    }),
  );
  runInAction(() => {
    count.set(count.get() + 1);
    state.step++;
  });
  expect(log).toEqual([2, -2, 6]);
  scope.destroy();
  stop();
  count.set(3);
  expect(log).toEqual([2, -2, 6, -6]);
});

test('a bound read function exposes neither writes nor unwanted dependencies', () => {
  const count = observable.box(1, { equals: (a, b) => a % 2 === b % 2 });
  const other = observable.box(2);
  const read = count.get;
  const log: number[] = [];
  const dispose = autorun(() => log.push(read() + untracked(other.get)));
  other.set(3);
  count.set(3);
  expect('set' in read).toBe(false);
  count.set(2);
  expect(log).toEqual([3, 5]);
  dispose();
});

test('cleanup belongs to the last reaction effect, even across equal selector results', () => {
  const scope = createInjector();
  const source = observable.box(1);
  const other = observable.box(0);
  const log: number[] = [];
  const stop = scope.run(() =>
    reaction(
      source.get,
      (n, _, { onCleanup }) => {
        expect(inject.get(Injector)).toBe(scope);
        log.push(n);
        onCleanup(() => log.push(-n));
        onCleanup(() => log.push(other.get()));
      },
      { fireImmediately: true, equals: (a, b) => a % 2 === b % 2 },
    ),
  );
  source.set(3);
  expect(log).toEqual([1]);
  other.set(9);
  source.set(4);
  expect(log).toEqual([1, 9, -1, 4]);
  scope.destroy();
  stop[Symbol.dispose]();
  source.set(5);
  expect(log).toEqual([1, 9, -1, 4, 9, -4]);
});

test('manual subscriptions survive their owner and drain every cleanup on disposal', () => {
  const injector = createInjector();
  const source = observable.box(1);
  const log: number[] = [];
  const stop = injector.run(() =>
    autorun(
      ({ onCleanup }) => {
        const n = source.get();
        log.push(n);
        onCleanup(() => log.push(-n));
        if (n === 2)
          onCleanup(() => {
            throw new Error('cleanup failed');
          });
      },
      { manualCleanup: true },
    ),
  );
  injector.destroy();
  source.set(2);
  expect(() => stop()).toThrow(AggregateError);
  source.set(3);
  expect(log).toEqual([1, -1, 2, -2]);
  expect(() => injector.run(() => autorun(() => {}))).toThrow(/destroyed/);
});

test('aborting a scheduled subscription runs cleanup and cancels the pending callback', () => {
  const controller = new AbortController();
  const scope = createInjector();
  const source = observable.box(1);
  const cleanup = vi.fn();
  const schedule: Array<() => void> = [];
  const log: number[] = [];
  scope.run(() =>
    autorun(
      ({ onCleanup }) => {
        log.push(source.get());
        onCleanup(cleanup);
      },
      { scheduler: (run) => schedule.push(run), signal: controller.signal },
    ),
  );
  schedule.shift()!();
  source.set(2);
  controller.abort();
  schedule.shift()!();
  scope.destroy();
  expect(log).toEqual([1]);
  expect(cleanup).toHaveBeenCalledOnce();
});

test('cleanup reads never become dependencies of the next run or its caller', () => {
  const tick = observable.box(0);
  const other = observable.box(0);
  const runs = vi.fn();
  const stop = autorun(({ onCleanup }) => {
    runs(tick.get());
    onCleanup(other.get);
  });
  tick.set(1);
  other.set(2);
  const caller = vi.fn(() => stop());
  const dispose = autorun(caller);
  other.set(3);
  expect(runs).toHaveBeenCalledTimes(2);
  expect(caller).toHaveBeenCalledOnce();
  dispose();
});

test('self-disposal still releases a cleanup registered at the end of the callback', () => {
  const cleanup = vi.fn();
  const stop = autorun(({ dispose, onCleanup }) => {
    dispose();
    onCleanup(cleanup);
  });
  stop();
  expect(cleanup).toHaveBeenCalledOnce();
});

test('when is aborted with the declaring scope even without a UI adapter', async () => {
  const root = createInjector();
  const done = observable.box(false);
  const started = vi.fn();
  const waiting = root.run(() => when(done.get));
  root.run(() => when(done.get, started));
  root.destroy();
  await expect(waiting).rejects.toThrow('WHEN_ABORTED');
  done.set(true);
  expect(started).not.toHaveBeenCalled();
});

test('discarding a prepared scope rejects a pending wait without starting it', async () => {
  const owner = new Injector([], undefined, true);
  const controller = new AbortController();
  const listen = vi.spyOn(controller.signal, 'addEventListener');
  const predicate = vi.fn(() => false);
  const task = owner.run(() => when(predicate, { signal: controller.signal, timeout: 50 }));
  const aborted = expect(task).rejects.toThrow('WHEN_ABORTED');
  owner.destroy();
  owner.activate();
  await aborted;
  expect(listen).not.toHaveBeenCalled();
  expect(predicate).not.toHaveBeenCalled();
});
