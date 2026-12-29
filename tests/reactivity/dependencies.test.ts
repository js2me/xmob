import {
  action,
  computed,
  observable,
  reaction,
  runInAction,
  transaction,
  untracked,
} from '@xmob/core';
import { expect, onTestFinished, test, vi } from 'vitest';
import { record } from './record';

test('an equal branch switch rewires dependencies without invalidating consumers', () => {
  const state = observable({ left: 1, right: 1, side: 'left' as 'left' | 'right' });
  const read = vi.fn(() => state[state.side]);
  const selected = computed(read);
  const view = record(() => selected.get());
  state.side = 'right';
  state.left++;
  expect(read).toHaveBeenCalledTimes(2);
  expect(view.values).toEqual([1]);
  state.right = 3;
  expect(view.values).toEqual([1, 3]);
});

test('switching the order and multiplicity of reads keeps each live dependency once', () => {
  const state = observable({ a: 1, b: 2, reverse: false });
  const read = vi.fn(() => (state.reverse ? state.b + state.a : state.a + state.b + state.a));
  const sum = computed(read);
  const view = record(() => sum.get());
  state.a++;
  state.reverse = true;
  state.b++;
  state.a++;
  expect(view.values).toEqual([4, 6, 4, 5, 6]);
  expect(read).toHaveBeenCalledTimes(5);
});

test('a computed can stop reading any of its former sources', () => {
  const active = observable.box(true);
  const query = observable.box('one');
  const read = vi.fn(() => query.get().toUpperCase());
  const result = computed(read);
  const view = record(() => (active.get() ? result.get() : null));
  active.set(false);
  query.set('two');
  query.set('three');
  expect(read).toHaveBeenCalledOnce();
  active.set(true);
  expect(view.values).toEqual(['ONE', null, 'THREE']);
  expect(read).toHaveBeenCalledTimes(2);
});

test('the unused branch of a nested conditional stays cold when both inputs change', () => {
  const state = observable({ first: true, a: 1, b: 2 });
  const readA = vi.fn(() => state.a);
  const readB = vi.fn(() => state.b);
  const a = computed(readA);
  const b = computed(readB);
  const selected = computed(() => (state.first ? a.get() : b.get()));
  const view = record(() => selected.get());
  expect(readB).not.toHaveBeenCalled();
  runInAction(() => {
    state.a++;
    state.b++;
    state.first = false;
  });
  expect(view.values).toEqual([1, 3]);
  expect(readA).toHaveBeenCalledOnce();
  expect(readB).toHaveBeenCalledOnce();
});

test('a stable intermediate stops work at its level of a chain', () => {
  const source = observable.box(0);
  const readPage = vi.fn(() => Math.floor(source.get() / 10));
  const page = computed(readPage);
  const readLabel = vi.fn(() => (page.get() ? 'next' : 'first'));
  const label = computed(readLabel);
  const render = vi.fn(() => label.get().toUpperCase());
  const title = computed(render);
  const view = record(() => title.get());
  for (const value of [1, 10, 11, 20, 0]) source.set(value);
  expect(readPage).toHaveBeenCalledTimes(6);
  expect(readLabel).toHaveBeenCalledTimes(4);
  expect(render).toHaveBeenCalledTimes(3);
  expect(view.values).toEqual(['FIRST', 'NEXT', 'FIRST']);
});

test.each(['left', 'right'])(
  'a diamond is consistent when the %s branch is also read directly',
  (side) => {
    const value = observable.box(2);
    const read = vi.fn(() => value.get() + 1);
    const base = computed(read);
    const left = computed(() => base.get() * 2);
    const right = computed(() => base.get() ** 2);
    const total = computed(() => left.get() + right.get());
    const direct = side === 'left' ? left : right;
    const view = record(() => [direct.get(), total.get(), base.get()]);
    runInAction(() => {
      value.set(4);
      value.set(5);
    });
    expect(view.values).toEqual([
      [side === 'left' ? 6 : 9, 15, 3],
      [side === 'left' ? 12 : 36, 48, 6],
    ]);
    expect(read).toHaveBeenCalledTimes(2);
  },
);

test('a changed second dependency propagates even if the first one compares equal', () => {
  const state = observable({ n: 1, offset: 0 });
  const parity = computed(() => state.n % 2);
  const sum = computed(() => parity.get() + state.offset);
  const view = record(() => sum.get());
  runInAction(() => {
    state.n += 2;
    state.offset++;
  });
  state.n += 2;
  expect(view.values).toEqual([1, 2]);
});

test('one branch can be refreshed mid-transaction without leaving its sibling stale', () => {
  const n = observable.box(1);
  const left = computed(() => n.get() * 2);
  const right = computed(() => n.get() * 3);
  const pair = computed(() => [left.get(), right.get()]);
  const view = record(() => pair.get());
  transaction(() => {
    n.set(2);
    expect(left.get()).toBe(4);
    transaction(() => {
      n.set(3);
      expect(right.get()).toBe(9);
    });
    expect(view.values).toEqual([[2, 3]]);
  });
  expect(view.values).toEqual([
    [2, 3],
    [6, 9],
  ]);
});

test('two consumers may depend on different subsets of the same chain', () => {
  const source = observable.box(1);
  const odd = computed(() => !!(source.get() % 2));
  const label = computed(() => (odd.get() ? 'odd' : 'even'));
  const compact = record(() => label.get());
  const detail = record(() => [source.get(), label.get()]);
  source.set(3);
  source.set(4);
  detail.stop();
  source.set(5);
  expect(compact.values).toEqual(['odd', 'even', 'odd']);
  expect(detail.values).toEqual([
    [1, 'odd'],
    [3, 'odd'],
    [4, 'even'],
  ]);
});

test.each([
  { name: 'untracked', read: (fn: () => number) => untracked(fn) },
  { name: 'action', read: (fn: () => number) => action(fn)() },
  { name: 'runInAction', read: (fn: () => number) => runInAction(fn) },
])('$name reads do not leak into a computed or disable subsequent tracking', ({ read }) => {
  const state = observable({ a: 1, b: 2, c: 3 });
  const sum = computed(() => state.a + read(() => state.b) + state.c);
  const view = record(() => sum.get());
  state.b = 20;
  expect(sum.get()).toBe(6);
  state.c++;
  state.a++;
  expect(view.values).toEqual([6, 25, 26]);
});

test('an untracked read can use an observed computed without subscribing to it', () => {
  const state = observable({ n: 1, tick: 0 });
  const twice = computed(() => 2 * state.n);
  const live = record(() => twice.get());
  const snapshot = record(() => [state.tick, untracked(() => twice.get())]);
  state.n++;
  state.tick++;
  expect(live.values).toEqual([2, 4]);
  expect(snapshot.values).toEqual([
    [0, 2],
    [1, 4],
  ]);
});

test('a scheduled reaction uses the latest branch and drops its old reads after execution', () => {
  const state = observable({ first: true, a: 1, b: 10 });
  const value = computed(() => (state.first ? state.a : state.b));
  const queue: Array<() => void> = [];
  const changes: number[][] = [];
  onTestFinished(
    reaction(
      () => value.get(),
      (next, old) => changes.push([old, next]),
      { scheduler: (run) => queue.push(run) },
    ),
  );
  state.a++;
  state.first = false;
  state.b++;
  expect(queue).toHaveLength(1);
  expect(changes).toEqual([]);
  queue.shift()!();
  state.a++;
  expect(queue).toHaveLength(0);
  state.b++;
  queue.shift()!();
  expect(changes).toEqual([
    [1, 11],
    [11, 12],
  ]);
});

test('a derived value that returns to its original value before the scheduler runs is silent', () => {
  const n = observable.box(0);
  const parity = computed(() => n.get() % 2);
  const queue: Array<() => void> = [];
  const effect = vi.fn();
  onTestFinished(reaction(() => parity.get(), effect, { scheduler: (run) => queue.push(run) }));
  n.set(1);
  n.set(2);
  queue.shift()!();
  expect(effect).not.toHaveBeenCalled();
  n.set(3);
  queue.shift()!();
  expect(effect).toHaveBeenCalledOnce();
  expect(effect.mock.calls[0].slice(0, 2)).toEqual([1, 0]);
});

test('a nested action sees its own writes while a reader waits for the outer commit', () => {
  const state = observable({ rows: [1, 2], discount: 1 });
  const total = computed(() => state.rows.reduce((a, b) => a + b, 0) - state.discount);
  const view = record(() => total.get());
  runInAction(() => {
    state.rows.push(4);
    expect(total.get()).toBe(6);
    runInAction(() => {
      state.discount = 2;
      expect(total.get()).toBe(5);
    });
    expect(view.values).toEqual([2]);
    state.rows.shift();
  });
  expect(view.values).toEqual([2, 4]);
});

test('a thrown transaction publishes completed writes and leaves later derivations usable', () => {
  const n = observable.box(1);
  const squared = computed(() => n.get() ** 2);
  const view = record(() => squared.get());
  expect(() =>
    runInAction(() => {
      n.set(2);
      n.set(3);
      throw new Error('interrupted');
    }),
  ).toThrow('interrupted');
  expect(view.values).toEqual([1, 9]);
  n.set(4);
  expect(view.values).toEqual([1, 9, 16]);
});

test('a direct write still drops the old branch after an indirect invalidation', () => {
  const compact = observable.box(false);
  const enabled = observable.box(true);
  const data = observable.box(1);
  const read = vi.fn(() => data.get());
  const details = computed(read);
  const label = computed(() => {
    if (compact.get()) return enabled.get() ? details.get() : null;
    return details.get() + Number(enabled.get());
  });
  const view = record(() => label.get());
  compact.set(true);
  runInAction(() => {
    data.set(2);
    enabled.set(false);
  });
  data.set(3);
  expect(read).toHaveBeenCalledOnce();
  enabled.set(true);
  expect(view.values).toEqual([2, 1, null, 3]);
  expect(read).toHaveBeenCalledTimes(2);
});
