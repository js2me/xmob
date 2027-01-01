import { Reaction, computed, observable, onBecomeUnobserved, runInAction } from '@xmob/core';
import { expect, test, vi } from 'vitest';
import { record } from './record';

test('a long chain shares one evaluation at each level and releases the source', () => {
  const n = observable.box(2);
  const released = vi.fn();
  onBecomeUnobserved(n, released);
  const calls = Array<number>(64).fill(0);
  const sum = calls.reduce<{ get(): number }>(
    (previous, _, i) =>
      computed(() => {
        calls[i]++;
        return previous.get() + 1;
      }),
    n,
  );
  const left = record(() => sum.get());
  const right = record(() => sum.get());
  expect(calls).toEqual(Array(64).fill(1));
  runInAction(() => {
    n.set(3);
    n.set(4);
  });
  left.stop();
  expect(released).not.toHaveBeenCalled();
  n.set(5);
  right.stop();
  n.set(6);
  expect(released).toHaveBeenCalledOnce();
  expect(calls).toEqual(Array(64).fill(3));
  expect(left.values).toEqual([66, 68]);
  expect(right.values).toEqual([66, 68, 69]);
});

test('a wide diamond never publishes a mix of old and new branches', () => {
  const counter = observable.box(0);
  const read = vi.fn(() => counter.get() + 1);
  const base = computed(read);
  const branches = Array.from({ length: 32 }, (_, i) => computed(() => base.get() + i));
  const total = computed(() => branches.reduce((sum, b) => sum + b.get(), 0));
  const view = record(() => [branches[31].get(), total.get(), branches[0].get()]);
  for (let i = 1; i <= 10; i++) counter.set(i);
  expect(view.values).toEqual(
    Array.from({ length: 11 }, (_, i) => [32 + i, 528 + i * 32, 1 + i]),
  );
  expect(read).toHaveBeenCalledTimes(11);
});

test('a total follows replacements, duplicate rows and a shorter list of prices', () => {
  const rows = observable.array(Array.from({ length: 100 }, () => ({ price: 1 })));
  const old = rows[75];
  const released = vi.fn();
  onBecomeUnobserved(old, 'price', released);
  const read = vi.fn(() => rows.reduce((sum, row) => sum + row.price, 0));
  const total = computed(read);
  const view = record(() => total.get());

  rows[99].price++;
  rows[75] = { price: 1 };
  expect(released).toHaveBeenCalledOnce();
  old.price++;
  expect(read).toHaveBeenCalledTimes(3);
  rows[75].price++;
  rows[99] = rows[75];
  rows[75].price++;
  const removed = rows[75];
  rows.length = 50;
  removed.price++;
  rows[49].price++;
  expect(read).toHaveBeenCalledTimes(8);
  expect(view.values).toEqual([100, 101, 102, 104, 50, 51]);
});

test('a wide reader keeps the prefix it read before throwing and recovers the tail', () => {
  const inputs = Array.from({ length: 100 }, () => observable.box(1));
  const read = vi.fn(() => {
    let sum = 0;
    for (const input of inputs) {
      const n = input.get();
      if (n < 0) throw Error('invalid');
      sum += n;
    }
    return sum;
  });
  const total = computed(read);
  const view = record(() => {
    try {
      return total.get();
    } catch {
      return null;
    }
  });
  inputs[10].set(2);
  inputs[64].set(-1);
  inputs[99].set(3);
  expect(read).toHaveBeenCalledTimes(3);
  inputs[64].set(1);
  inputs[99].set(4);
  expect(view.values).toEqual([100, 101, null, 103, 104]);
});

test('readers can reorder and release shared inputs independently', () => {
  const inputs = Array.from({ length: 100 }, () => observable.box(1));
  const order = observable.box(inputs, { deep: false });
  const sum = (items: typeof inputs) => items.reduce((n, item) => n + item.get(), 0);
  const all = record(() => sum(inputs));
  const selection = record(() => sum(order.get()));
  const released = vi.fn();
  onBecomeUnobserved(inputs[99], released);

  inputs[99].set(2);
  order.set(inputs.slice().reverse());
  order.set(inputs.slice(0, 50));
  inputs[99].set(3);
  expect(released).not.toHaveBeenCalled();
  all.stop();
  expect(released).toHaveBeenCalledOnce();
  inputs[0].set(2);
  order.set(inputs);
  inputs[99].set(4);
  expect(all.values).toEqual([100, 101, 102]);
  expect(selection.values).toEqual([100, 101, 101, 50, 51, 103, 104]);
});

test('a repeated input stays local to each reader as its position changes', () => {
  const a = observable.box(1);
  const b = observable.box(2);
  const c = observable.box(3);
  const compact = observable.box(false);
  const left = computed(() =>
    compact.get() ? b.get() : a.get() + b.get() + a.get() + c.get(),
  );
  const right = computed(() => c.get() + a.get() + c.get());
  const first = record(() => left.get());
  const second = record(() => right.get());
  a.set(4);
  c.set(5);
  compact.set(true);
  a.set(6);
  second.stop();
  compact.set(false);
  b.set(7);
  a.set(8);
  expect(first.values).toEqual([7, 13, 15, 2, 19, 24, 28]);
  expect(second.values).toEqual([7, 10, 14, 16]);
});

test('a conditional graph stays in sync with direct evaluation across batches', () => {
  const plan = observable({ first: 0, second: 1, includeSecond: true });
  const data = [3, 1, 4, 1, 5];
  const cells = data.map((n) => observable.box(n));
  const prices = cells.map((cell) => computed(() => cell.get() % 7));
  const first = computed(() => prices[plan.first].get());
  const second = computed(() => (plan.includeSecond ? prices[plan.second].get() : 0));
  const total = computed(() => first.get() + second.get());
  const view = record(() => total.get());

  // An independent calculation using plain numbers predicts all notifications,
  // including changes to a row that is selected twice or skipped completely.
  const expected = [4];
  for (let i = 0; i < 100; i++) {
    const a = i % data.length;
    const b = Math.floor(i / 3) % data.length;
    const include = i % 4 !== 0;
    const index = (i * 3) % data.length;
    data[index] += (i % 3) + 1;
    runInAction(() => {
      plan.first = a;
      plan.second = b;
      plan.includeSecond = include;
      cells[index].set(data[index]);
    });
    const sum = (data[a] % 7) + (include ? data[b] % 7 : 0);
    if (sum !== expected.at(-1)) expected.push(sum);
    expect(view.values.at(-1), 'batch ' + i).toBe(sum);
  }
  expect(view.values).toEqual(expected);
});

test('switching a group of readers between equal branches releases only the old inputs', () => {
  const a = observable.box(1);
  const b = observable.box(1);
  const chooseB = observable.box(false);
  const events: string[] = [];
  onBecomeUnobserved(a, () => events.push('a'));
  onBecomeUnobserved(b, () => events.push('b'));
  const readers = Array.from({ length: 12 }, () => {
    const selected = computed(() => (chooseB.get() ? b : a).get());
    return record(() => selected.get());
  });
  chooseB.set(true);
  expect(events).toEqual(['a']);
  a.set(3);
  b.set(2);
  for (const reader of readers) {
    expect(reader.values).toEqual([1, 2]);
    reader.stop();
  }
  expect(events).toEqual(['a', 'b']);
});

test('a replaced row is not evaluated after it has left a computed list', () => {
  const ids = observable.array(['a', 'b']);
  const slots = new Map<string, { get(): number }>();
  const reads: string[] = [];
  for (const id of ['a', 'b', 'c']) {
    slots.set(
      id,
      computed(() => {
        reads.push(id);
        const index = ids.indexOf(id);
        if (index < 0) throw Error('read a removed row');
        return index;
      }),
    );
  }
  const layout = computed(() => ids.map((id) => id + slots.get(id)!.get()));
  const view = record(() => layout.get());
  ids.replace(['b', 'c']);
  expect(view.values).toEqual([
    ['a0', 'b1'],
    ['b0', 'c1'],
  ]);
  expect(reads).toEqual(['a', 'b', 'b', 'c']);
});

test.each([true, false])(
  'nested readers are notified in commit order (outer re-reads %s)',
  (again) => {
    const box = observable.box(0);
    const seen: string[] = [];
    const inner = new Reaction('inner', () => seen.push('inner'));
    const outer = new Reaction('outer', () => {
      seen.push('outer');
      inner.dispose();
    });
    try {
      outer.track(() => {
        box.get();
        inner.track(() => box.get());
        if (again) box.get();
      });
      box.set(1);
      expect(seen).toEqual(['inner', 'outer']);
    } finally {
      inner.dispose();
      outer.dispose();
    }
  },
);
