import {
  comparer,
  computed,
  entries,
  extendObservable,
  get,
  has,
  isAction,
  isFlow,
  isObservable,
  isObservableProp,
  keys,
  makeAutoObservable,
  makeObservable,
  observable,
  remove,
  runInAction,
  set,
  toJS,
  values,
} from '@xmob/core';
import { expect, test, vi } from 'vitest';
import { record } from './record';

test('a deep box infers actions and flows on initial and subsequent values', () => {
  const callback = observable.box<() => unknown>(() => 1);
  expect(isAction(callback.get())).toBe(true);
  callback.set(function* () {});
  expect(isFlow(callback.get())).toBe(true);
});

test('deep collections convert callbacks on creation and insertion', () => {
  const fn = () => 1;
  const rows = observable.array([fn]);
  const map = observable.map({ a: fn });
  const set = observable.set([fn]);
  rows.push(fn);
  map.set('b', fn);
  set.add(() => 2);
  const callbacks = [...rows, ...map.values(), ...set];
  expect(callbacks).toHaveLength(6);
  for (const callback of callbacks) expect(isAction(callback)).toBe(true);
});

test('a box distinguishes the absence of a value from falsy values', () => {
  const box = observable.box<number | null>();
  const view = record(() => box.get());
  box.set(undefined);
  box.set(0);
  box.set(null);
  box.set(null);
  box.set(undefined);
  expect(view.values).toEqual([undefined, 0, null, undefined]);
});

test('default box equality suppresses repeated NaN and distinguishes signed zero', () => {
  const n = observable.box(NaN);
  const view = record(() => n.get());
  n.set(NaN);
  n.set(-0);
  n.set(0);
  n.set(0);
  expect(view.values).toEqual([NaN, -0, 0]);
});

test('a structural box retains the accepted reference on an equivalent assignment', () => {
  const box = observable.box({ ids: [1] }, { deep: false, equals: comparer.structural });
  const view = record(() => box.get());
  box.set({ ids: [1] });
  expect(box.get()).toBe(view.values[0]);
  box.set({ ids: [1, 2] });
  expect(view.values).toEqual([{ ids: [1] }, { ids: [1, 2] }]);
});

test('a custom comparer can publish a write of the same observable reference', () => {
  const equals = vi.fn(() => false);
  const box = observable.box({ id: 1 }, { equals });
  const current = box.get();
  const view = record(() => box.get().id);
  box.set(current);
  expect(equals).toHaveBeenCalledOnce();
  expect(equals).toHaveBeenCalledWith(current, current);
  expect(box.get()).toBe(current);
  expect(view.values).toEqual([1, 1]);
});

test('a deep box enhances each replacement and stops listening to the previous object', () => {
  const box = observable.box({ name: 'Ada' });
  const view = record(() => box.get().name);
  const old = box.get();
  old.name = 'Lin';
  box.set({ name: 'Sam' });
  old.name = 'ignored';
  box.get().name = 'Max';
  expect(view.values).toEqual(['Ada', 'Lin', 'Sam', 'Max']);
});

test('a reference box preserves opaque input while tracking replacements', () => {
  const first = { n: 0 };
  const box = observable.box(first, { deep: false });
  const view = record(() => box.get().n);
  first.n++;
  box.set(first);
  expect(box.get()).toBe(first);
  expect(view.values).toEqual([0]);
  box.set({ n: 2 });
  expect(view.values).toEqual([0, 2]);
});

test('a deep object tracks nested reads without observing its original plain input', () => {
  const input = { user: { name: 'Ada', age: 10 } };
  const state = observable(input);
  const view = record(() => state.user.name);
  input.user.name = 'plain';
  state.user.age++;
  expect(view.values).toEqual(['Ada']);
  state.user.name = 'Lin';
  expect(view.values).toEqual(['Ada', 'Lin']);
  expect(input.user.name).toBe('plain');
});

test('the same observable nested in different parents remains a single source', () => {
  const shared = observable({ n: 1 });
  const pair = observable({ left: shared, right: shared });
  const view = record(() => pair.left.n + pair.right.n);
  expect(pair.left).toBe(shared);
  expect(pair.right).toBe(shared);
  shared.n++;
  pair.left = { n: 10 };
  shared.n++;
  expect(view.values).toEqual([2, 4, 12, 13]);
});

test('a computed follows replacements with equal field values without publishing them', () => {
  const state = observable({ item: { id: 1 } });
  const old = state.item;
  const read = vi.fn(() => state.item.id);
  const id = computed(read);
  const view = record(() => id.get());
  state.item = { id: 1 };
  old.id++;
  expect(read).toHaveBeenCalledTimes(2);
  state.item.id++;
  expect(view.values).toEqual([1, 2]);
});

test('observable.ref accepts an already observable object without losing its nested tracking', () => {
  const state = observable({ item: { count: 1 } }, { item: observable.ref });
  const view = record(() => state.item.count);
  state.item.count++;
  const live = observable({ count: 3 });
  state.item = live;
  live.count++;
  expect(state.item).toBe(live);
  expect(view.values).toEqual([1, 3, 4]);
});

test('observable.shallow enhances the container and keeps inserted values plain', () => {
  const state = observable({ items: [{ n: 1 }] }, { items: observable.shallow });
  const view = record(() => state.items.map((row) => row.n));
  state.items[0].n++;
  expect(view.values).toEqual([[1]]);
  const second = { n: 3 };
  state.items.push(second);
  expect(state.items[1]).toBe(second);
  state.items = [{ n: 4 }];
  expect(isObservable(state.items)).toBe(true);
  expect(isObservable(state.items[0])).toBe(false);
  state.items[0].n++;
  expect(view.values).toEqual([[1], [2, 3], [4]]);
});

test('observable.struct suppresses equivalent fields and keeps nested data plain', () => {
  const state = observable({ filter: { ids: [1] } }, { filter: observable.struct });
  const view = record(() => state.filter);
  state.filter = { ids: [1] };
  expect(state.filter).toBe(view.values[0]);
  state.filter = { ids: [2] };
  expect(isObservable(state.filter.ids)).toBe(false);
  expect(view.values).toEqual([{ ids: [1] }, { ids: [2] }]);
});

test('deep: false also applies to fields added after object creation', () => {
  const state = observable.object<Record<string, { id: number }>>({}, {}, { deep: false });
  const item = { id: 1 };
  const view = record(() => state.item?.id);
  state.item = item;
  item.id++;
  expect(state.item).toBe(item);
  state.item = { id: 3 };
  expect(view.values).toEqual([undefined, 1, 3]);
});

test('an observable symbol field is independent from a string with the same description', () => {
  const label = Symbol('label');
  const state = observable({ [label]: 'a', label: 'b' });
  const view = record(() => state[label]);
  state.label = 'c';
  state[label] = 'd';
  expect(isObservableProp(state, label)).toBe(true);
  expect(view.values).toEqual(['a', 'd']);
});

test.each([
  { name: 'subscript', read: (state: Record<string, number>) => state.count },
  { name: 'get', read: (state: Record<string, number>) => get(state, 'count') },
])('$name follows the complete life of a missing, deleted and re-added field', ({ read }) => {
  const state = observable<Record<string, number>>({});
  const view = record(() => read(state));
  set(state, 'count', 1);
  state.count++;
  remove(state, 'count');
  expect(isObservableProp(state, 'count')).toBe(false);
  state.count = 3;
  expect(view.values).toEqual([undefined, 1, 2, undefined, 3]);
});

test.each([
  { name: 'in', read: (state: object) => 'status' in state },
  { name: 'has', read: (state: object) => has(state, 'status') },
])('$name tracks membership independently of the field value', ({ read }) => {
  const state = observable<Record<string, number | undefined>>({});
  const view = record(() => read(state));
  state.status = undefined;
  state.status = 1;
  delete state.status;
  delete state.status;
  expect(view.values).toEqual([false, true, false]);
});

test('reading a missing property does not subscribe to unrelated additions and deletions', () => {
  const state = observable<Record<string, string>>({});
  const view = record(() => state.name);
  state.other = 'x';
  delete state.other;
  state.name = 'Ada';
  expect(view.values).toEqual([undefined, 'Ada']);
});

test('an existence check ignores changes to other keys before and after insertion', () => {
  const state = observable<Record<string, number>>({});
  const view = record(() => 'a' in state);
  state.b = 1;
  state.a = 2;
  delete state.b;
  delete state.a;
  expect(view.values).toEqual([false, true, false]);
});

test('key enumeration only follows shape while values and entries follow assignments too', () => {
  const state = observable<Record<string, number>>({ a: 1 });
  const names = record(() => keys(state));
  const data = record(() => values(state));
  const pairs = record(() => entries(state));
  state.a++;
  set(state, { a: 3, b: 4 });
  delete state.a;
  expect(names.values).toEqual([['a'], ['a', 'b'], ['b']]);
  expect(data.values).toEqual([[1], [2], [3, 4], [4]]);
  expect(pairs.values).toEqual([
    [['a', 1]],
    [['a', 2]],
    [
      ['a', 3],
      ['b', 4],
    ],
    [['b', 4]],
  ]);
});

test.each([
  { name: 'extendObservable', create: () => extendObservable({}, { a: 1 }) },
  { name: 'makeObservable', create: () => makeObservable({ a: 1 }, { a: observable }) },
  { name: 'makeAutoObservable', create: () => makeAutoObservable({ a: 1 }) },
])('enumeration follows fields added in place after $name', ({ create }) => {
  const state = create();
  const names = record(() => keys(state));
  const data = record(() => values(state));
  const pairs = record(() => entries(state));

  const extended = extendObservable(state, { b: 2, c: 3 });
  extended.b = 4;

  expect(names.values).toEqual([['a'], ['a', 'b', 'c']]);
  expect(data.values).toEqual([[1], [1, 2, 3], [1, 4, 3]]);
  expect(pairs.values).toEqual(
    [{ a: 1 }, { a: 1, b: 2, c: 3 }, { a: 1, b: 4, c: 3 }].map(Object.entries),
  );
});

test('observing keys before extension preserves the receiver of new fields', () => {
  const first = makeAutoObservable({});
  const second = makeAutoObservable({ count: 2 });
  const names = record(() => keys(first));
  const store = extendObservable(first, { count: 1 });

  expect(Reflect.get(store, 'count', second)).toBe(2);
  Reflect.set(store, 'count', 3, second);
  expect([store.count, second.count]).toEqual([1, 3]);
  expect(names.values).toEqual([[], ['count']]);
});

test('extendObservable makes a new computed getter reactive without enumerating it', () => {
  const base = observable({ count: 1 });
  const state = extendObservable(base, {
    get total() {
      return base.count * 2;
    },
  });
  const view = record(() => state.total);
  base.count++;
  expect(state).toBe(base);
  expect(Object.keys(state)).toEqual(['count']);
  expect(view.values).toEqual([2, 4]);
});

test('toJS inside a derivation records deep reads but leaves earlier snapshots untouched', () => {
  const state = observable({ rows: [{ id: 1 }], selected: new Set<number>() });
  const view = record(() => toJS(state));
  runInAction(() => {
    state.rows[0].id++;
    state.selected.add(2);
  });
  state.rows.push({ id: 3 });
  expect(view.values).toEqual([
    { rows: [{ id: 1 }], selected: new Set() },
    { rows: [{ id: 2 }], selected: new Set([2]) },
    { rows: [{ id: 2 }, { id: 3 }], selected: new Set([2]) },
  ]);
});

test('a bulk extension notifies missing fields once and ignores unrelated additions', () => {
  const state = observable<Record<string, number>>({});
  const view = record(() => [state.left, 'right' in state]);
  extendObservable(state, { ignored: 1 });
  extendObservable(state, { left: 2, right: 3 });
  state.right++;
  expect(view.values).toEqual([
    [undefined, false],
    [2, true],
  ]);
});

test('a frozen input can be used to create an independent mutable observable', () => {
  const input = { title: 'one', list: [1] };
  Object.freeze(input.list);
  Object.freeze(input);
  const state = observable(input);
  const view = record(() => [state.title, ...state.list]);
  runInAction(() => {
    state.title = 'two';
    state.list.push(2);
  });
  expect(view.values).toEqual([
    ['one', 1],
    ['two', 1, 2],
  ]);
  expect(input).toEqual({ title: 'one', list: [1] });
});

test('a prototype-free dictionary supports new observable values and computed reads', () => {
  const state = Object.create(null) as Record<string, number>;
  const store = extendObservable(state, { count: 1 });
  const twice = computed(() => store.count * 2);
  const view = record(() => twice.get());
  store.count++;
  expect(view.values).toEqual([2, 4]);
});

test('a reference to a class instance keeps its prototype and observes only replacement', () => {
  class File {
    constructor(public path: string) {}
    name() {
      return this.path.split('/').pop();
    }
  }
  const file = new File('src/first');
  const state = observable({ file });
  const view = record(() => state.file.name());
  expect(state.file).toBe(file);
  expect(isObservable(file)).toBe(false);
  file.path = 'src/second';
  state.file = new File('src/third');
  expect(view.values).toEqual(['first', 'third']);
});

test('a missing field stays reactive when a read is forwarded with a different receiver', () => {
  const state = observable<Record<string, string>>({});
  const receiver = {};
  const view = record(() => Reflect.get(state, 'name', receiver));
  state.other = 'unused';
  state.name = 'Ada';
  delete state.name;
  state.name = 'Lin';
  expect(view.values).toEqual([undefined, 'Ada', undefined, 'Lin']);
});

test('a deep box keeps the previous subscription until a new id is accepted', () => {
  const box = observable.box({ id: 1, n: 1 }, { equals: (a, b) => a.id === b.id });
  const view = record(() => box.get().n);
  const previous = box.get();
  box.set({ id: 1, n: 100 });
  expect(box.get()).toBe(previous);
  previous.n++;
  const plain = { id: 2, n: 3 };
  box.set(plain);
  expect(isObservable(box.get())).toBe(true);
  expect(box.get()).not.toBe(plain);
  previous.n++;
  box.get().n++;
  expect(view.values).toEqual([1, 2, 3, 4]);
});

test('a box with a throwing comparer keeps its last accepted value and subscription', () => {
  const box = observable.box(
    { id: 1 },
    {
      equals(previous, next) {
        if (!next.id) throw Error('invalid');
        return previous.id === next.id;
      },
    },
  );
  const initial = box.get();
  const view = record(() => box.get().id);
  expect(() => box.set({ id: 0 })).toThrow('invalid');
  expect(box.get()).toBe(initial);
  initial.id++;
  box.set({ id: 3 });
  initial.id++;
  expect(view.values).toEqual([1, 2, 3]);
});
