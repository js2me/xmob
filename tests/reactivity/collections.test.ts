import { autorun, computed, getAtom, isObservable, observable, runInAction } from '@xmob/core';
import { expect, test, vi } from 'vitest';
import { record } from './record';

test('a map distinguishes absent keys from keys with undefined values', () => {
  const items = observable.map<string, number | undefined>();
  const view = record(() => [items.has('a'), items.get('a')]);
  items.set('a', undefined);
  items.set('a', undefined);
  items.set('a', 1);
  items.delete('a');
  items.delete('a');
  expect(view.values).toEqual([
    [false, undefined],
    [true, undefined],
    [true, 1],
    [false, undefined],
  ]);
});

test('a lookup depends on the identity of an object key, even after reinsertion', () => {
  const key = { id: 1 };
  const other = { id: 1 };
  const items = observable.map<object, string>();
  const view = record(() => items.get(key));
  items.set(other, 'other');
  items.set(key, 'first');
  items.delete(other);
  items.delete(key);
  items.set(key, 'second');
  expect(view.values).toEqual([undefined, 'first', undefined, 'second']);
});

test('a computed map lookup stops reading the old key and its previous value', () => {
  const items = observable.map({ a: { n: 1 }, b: { n: 2 } });
  const key = observable.box('a');
  const read = vi.fn(() => items.get(key.get())?.n);
  const value = computed(read);
  const view = record(() => value.get());
  const old = items.get('a')!;
  key.set('b');
  old.n++;
  items.delete('a');
  items.get('b')!.n++;
  items.set('b', { n: 4 });
  expect(view.values).toEqual([1, 2, 3, 4]);
  expect(read).toHaveBeenCalledTimes(4);
});

test('a shallow map tracks replacement without wrapping the supplied values', () => {
  const initial = { label: 'a' };
  const next = { label: 'b' };
  const map = observable.map({ key: initial }, { deep: false });
  const view = record(() => map.get('key')!.label);
  expect(map.get('key')).toBe(initial);
  initial.label = 'ignored';
  map.set('key', next);
  expect(map.get('key')).toBe(next);
  next.label = 'ignored';
  expect(view.values).toEqual(['a', 'b']);
});

test('map keys and size ignore entry overwrites and react once to bulk changes', () => {
  const map = observable.map<string, number>();
  const keys = record(() => [...map.keys()]);
  const size = record(() => map.size);
  map.merge({ a: 1, b: 2 });
  map.set('a', 3);
  map.merge({ b: 4, c: 5 });
  map.clear();
  map.clear();
  expect(keys.values).toEqual([[], ['a', 'b'], ['a', 'b', 'c'], []]);
  expect(size.values).toEqual([0, 2, 3, 0]);
});

test.each([
  { name: 'values', read: (map: Map<string, number>) => [...map.values()] },
  { name: 'entries', read: (map: Map<string, number>) => [...map.entries()].map(([, n]) => n) },
  { name: 'iterator', read: (map: Map<string, number>) => [...map].map(([, n]) => n) },
  {
    name: 'forEach',
    read: (map: Map<string, number>) => {
      const values: number[] = [];
      map.forEach((value) => values.push(value));
      return values;
    },
  },
])('map $name observes insertion, replacement, reordering and removal', ({ read }) => {
  const map = observable.map<string, number>();
  const view = record(() => read(map));
  map.merge({ a: 1, b: 2 });
  map.set('b', 2);
  map.set('b', 3);
  map.replace({ b: 3, a: 1 });
  map.delete('a');
  map.clear();
  expect(view.values).toEqual([[], [1, 2], [1, 3], [3, 1], [3], []]);
});

test('map.replace leaves unchanged lookups and surviving membership subscriptions alone', () => {
  const map = observable.map({ a: 1, b: 2 });
  const a = record(() => map.get('a'));
  const b = record(() => map.has('b'));
  const keys = record(() => [...map.keys()]);
  const entries = record(() => [...map.values()]);
  map.replace({ a: 1, b: 2 });
  map.replace({ a: 1, b: 3 });
  map.replace({ a: 1, c: 4 });
  expect(a.values).toEqual([1]);
  expect(b.values).toEqual([true, false]);
  expect(keys.values).toEqual([
    ['a', 'b'],
    ['a', 'c'],
  ]);
  expect(entries.values).toEqual([
    [1, 2],
    [1, 3],
    [1, 4],
  ]);
});

test('reordering map entries invalidates iteration without changing individual lookups', () => {
  const map = observable.map({ a: 1, b: 2 });
  const order = record(() => [...map.keys()]);
  const lookup = record(() => map.get('a'));
  map.replace({ b: 2, a: 1 });
  expect(order.values).toEqual([
    ['a', 'b'],
    ['b', 'a'],
  ]);
  expect(lookup.values).toEqual([1]);
});

test('a single batch can remove and reinsert a key while keeping computed membership stable', () => {
  const map = observable.map({ a: 1 });
  const present = computed(() => map.has('a'));
  const membership = record(() => present.get());
  const data = record(() => map.get('a'));
  runInAction(() => {
    map.delete('a');
    map.set('a', 2);
  });
  expect(membership.values).toEqual([true]);
  expect(data.values).toEqual([1, 2]);
});

test('set size and iteration ignore duplicate adds, missing deletes and empty clears', () => {
  const set = observable.set<number>();
  const view = record(() => [set.size, ...set]);
  set.add(1).add(1);
  set.delete(3);
  set.add(2);
  set.delete(1);
  set.clear();
  set.clear();
  expect(view.values).toEqual([[0], [1, 1], [2, 1, 2], [1, 2], [0]]);
});

test('computed membership filters changes to other members of a set', () => {
  const selected = observable.set<string>();
  const active = computed(() => selected.has('a'));
  const view = record(() => active.get());
  selected.add('b');
  selected.add('a');
  selected.delete('b');
  selected.replace(['b', 'c']);
  expect(view.values).toEqual([false, true, false]);
});

test('set.replace updates forEach and entries in one step', () => {
  const set = observable.set([1, 2]);
  const totals = record(() => {
    let total = 0;
    set.forEach((n) => {
      total += n;
    });
    return total;
  });
  const pairs = record(() => [...set.entries()]);
  set.replace([2, 3, 2]);
  expect(totals.values).toEqual([3, 5]);
  expect(pairs.values).toEqual([
    [
      [1, 1],
      [2, 2],
    ],
    [
      [2, 2],
      [3, 3],
    ],
  ]);
});

test('a shallow set keeps identity for additions and deletions of plain objects', () => {
  const member = { id: 1 };
  const set = observable.set<typeof member>([], { deep: false });
  const view = record(() => set.has(member));
  set.add(member);
  expect([...set][0]).toBe(member);
  set.delete(member);
  expect(view.values).toEqual([false, true, false]);
});

test('iteration tracks fields of deep set members until removal', () => {
  const set = observable.set([{ name: 'one' }]);
  const [first] = set;
  const view = record(() => Array.from(set, (item) => item.name));
  expect(isObservable(first)).toBe(true);
  first.name = 'two';
  set.delete(first);
  first.name = 'removed';
  expect(view.values).toEqual([['one'], ['two'], []]);
});

test('map.replace keeps a common prefix when keys are added, removed and reordered together', () => {
  const map = observable.map({ a: 1, b: 2, c: 3, d: 4 });
  const order = record(() => [...map]);
  const kept = record(() => map.get('c'));
  const changed = record(() => map.get('d'));
  const added = record(() => map.has('e'));
  const removed = record(() => map.has('b'));
  map.replace([
    ['a', 1],
    ['e', 5],
    ['d', 6],
    ['c', 3],
  ]);
  expect(order.values).toHaveLength(2);
  expect(order.values[1]).toEqual([
    ['a', 1],
    ['e', 5],
    ['d', 6],
    ['c', 3],
  ]);
  expect(kept.values).toEqual([3]);
  expect(changed.values).toEqual([4, 6]);
  expect(added.values).toEqual([false, true]);
  expect(removed.values).toEqual([true, false]);
});

test('reordering a deep map retains observed objects and their field subscriptions', () => {
  const map = observable.map({ a: { count: 1 }, b: { count: 2 } });
  const a = map.get('a')!;
  const b = map.get('b')!;
  const view = record(() => map.get('a')!.count);
  map.replace({ b, a });
  expect(map.get('a')).toBe(a);
  expect([...map.values()]).toEqual([b, a]);
  a.count++;
  expect(view.values).toEqual([1, 2]);
});

test('a map key of NaN survives replacement and stays distinct from undefined', () => {
  const map = observable.map<number | undefined, string>([
    [NaN, 'one'],
    [undefined, 'two'],
  ]);
  const view = record(() => map.get(NaN));
  map.replace([
    [NaN, 'one'],
    [undefined, 'other'],
  ]);
  map.replace([
    [undefined, 'other'],
    [NaN, 'changed'],
  ]);
  expect(view.values).toEqual(['one', 'changed']);
  expect([...map.keys()]).toEqual([undefined, NaN]);
});

test('one edit in a table invalidates only its row, even across a full reorder', () => {
  const input = Array.from({ length: 100 }, (_, id) => [id, id] as const);
  const table = observable.map(input);
  const reads: number[] = [];
  const rows = input.map(([id]) => {
    const cell = computed(() => {
      reads.push(id);
      return table.get(id)! * 2;
    });
    return record(() => cell.get());
  });
  expect(reads).toHaveLength(input.length);
  reads.length = 0;
  table.set(33, -1);
  table.replace([...table].reverse());
  expect(reads).toEqual([33]);
  expect(rows[33].values).toEqual([66, -2]);
  expect([...table.keys()][0]).toBe(99);
});

test.each([false, true])(
  'deleting an entry on first read keeps membership (explicit atom %s)',
  (explicit) => {
    const rows = observable.map({ x: 1 });
    const seen: Array<number | undefined> = [];
    const stop = autorun(() => {
      seen.push(rows.get('x'));
      if (seen.length === 1) {
        if (explicit) getAtom(rows, 'x');
        rows.delete('x');
      }
    });
    try {
      rows.set('x', 2);
      rows.set('x', 3);
      expect(seen).toEqual([1, 2, 3]);
    } finally {
      stop();
    }
  },
);

test('a missing key inserted on first read tracks membership until read again', () => {
  const rows = observable.map<string, number>();
  const seen: Array<number | undefined> = [];
  const stop = autorun(() => {
    seen.push(rows.get('x'));
    if (seen.length === 1) rows.set('x', 1);
  });
  try {
    rows.set('x', 2);
    expect(seen).toEqual([undefined]);
    rows.delete('x');
    rows.set('x', 3);
    rows.set('x', 4);
    expect(seen).toEqual([undefined, undefined, 3, 4]);
  } finally {
    stop();
  }
});
