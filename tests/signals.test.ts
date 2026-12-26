import { expect, test } from 'vitest';
import { autorun, observable } from '@xmob/core';
import { createInjector } from '@xmob/core/di';
import { batch, signal, computed, effect, untracked } from '@xmob/core/signals';

test('signals interoperate with observable stores and dispose alongside their injector', () => {
  const scope = createInjector();
  const count = signal(1);
  const state = observable({ step: 2 });
  const product = computed(() => state.step * count());
  const log: number[] = [];
  const ref = scope.run(() =>
    effect((onCleanup) => {
      const value = product();
      log.push(value);
      onCleanup(() => log.push(-value));
    }),
  );
  batch(() => {
    count.update((n) => n + 1);
    state.step++;
  });
  expect(log).toEqual([2, -2, 6]);
  scope.destroy();
  ref.destroy();
  count.set(3);
  expect(log).toEqual([2, -2, 6, -6]);
});

test('readonly signals, equality and untracked reads', () => {
  const count = signal(1, { equal: (a, b) => a % 2 === b % 2 });
  const other = signal(2);
  const read = count.asReadonly();
  const log: number[] = [];
  const dispose = autorun(() => log.push(read() + untracked(other)));
  other.set(3);
  count.set(3);
  expect('set' in read).toBe(false);
  count.set(2);
  expect(log).toEqual([3, 5]);
  dispose();
});

test('standalone computed signals are lazy and cached between writes', () => {
  const source = signal(1);
  let calls = 0;
  const view = computed(
    () => {
      calls++;
      return { n: source() % 2 };
    },
    { equal: (a, b) => a.n === b.n },
  );
  expect(calls).toBe(0);
  const first = view();
  expect(view()).toBe(first);
  expect(calls).toBe(1);
  source.set(3);
  expect(view()).toBe(first);
  source.set(4);
  expect(view().n).toBe(0);
});

test('manual effects stay active after scope destruction and release every cleanup', () => {
  const injector = createInjector();
  const source = signal(1);
  const log: number[] = [];
  const ref = effect(
    (onCleanup) => {
      const n = source();
      log.push(n);
      onCleanup(() => log.push(-n));
      if (n === 2)
        onCleanup(() => {
          throw new Error('cleanup failed');
        });
    },
    { injector, manualCleanup: true },
  );
  injector.destroy();
  source.set(2);
  expect(() => ref.destroy()).toThrow(AggregateError);
  source.set(3);
  expect(log).toEqual([1, -1, 2, -2]);
  expect(() => effect(() => {}, { injector })).toThrow(/destroyed/);
});
