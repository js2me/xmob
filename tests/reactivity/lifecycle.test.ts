import {
  computed,
  createAtom,
  getAtom,
  observable,
  onBecomeObserved,
  onBecomeUnobserved,
  runInAction,
  untracked,
} from '@xmob/core';
import { expect, test, vi } from 'vitest';
import { record } from './record';

test('standalone reads through a chain never activate observation hooks', () => {
  const source = observable.box(2);
  const first = computed(() => source.get() + 1);
  const last = computed(() => first.get() * 2);
  const event = vi.fn();
  for (const target of [source, first, last]) {
    onBecomeObserved(target, event);
    onBecomeUnobserved(target, event);
  }
  expect(last.get()).toBe(6);
  expect(runInAction(() => last.get())).toBe(6);
  expect(untracked(() => last.get())).toBe(6);
  expect(event).not.toHaveBeenCalled();
});

test('observation starts at the outer getter and ends before releasing its dependencies', () => {
  const source = observable.box(0);
  const first = computed(() => source.get());
  const last = computed(() => first.get());
  const events: string[] = [];
  for (const [name, target] of Object.entries({ source, first, last })) {
    onBecomeObserved(target, () => events.push('+' + name));
    onBecomeUnobserved(target, () => events.push('-' + name));
  }
  const view = record(() => last.get());
  source.set(1);
  view.stop();
  expect(events).toEqual(['+last', '+first', '+source', '-last', '-first', '-source']);
});

test('a computed can initialize its data from the first observation hook', () => {
  let label = '';
  const title = computed(() => label.toUpperCase());
  onBecomeObserved(title, () => {
    label = 'ready';
  });
  expect(title.get()).toBe('');
  const view = record(() => title.get());
  expect(view.values).toEqual(['READY']);
});

test('a box remains observed while any direct or transitive reader is active', () => {
  const n = observable.box(0);
  const sum = computed(() => n.get() + n.get());
  const enter = vi.fn();
  const leave = vi.fn();
  onBecomeObserved(n, enter);
  onBecomeUnobserved(n, leave);
  const direct = record(() => n.get());
  const indirect = record(() => sum.get());
  direct.stop();
  n.set(1);
  expect(indirect.values).toEqual([0, 2]);
  expect(enter).toHaveBeenCalledOnce();
  expect(leave).not.toHaveBeenCalled();
  indirect.stop();
  indirect.stop();
  expect(leave).toHaveBeenCalledOnce();
});

test('keepAlive keeps the input subscribed after its own consumers leave', () => {
  const n = observable.box(1);
  const cached = computed(() => n.get() + 1, { keepAlive: true });
  const events: string[] = [];
  onBecomeObserved(n, () => events.push('start'));
  onBecomeUnobserved(n, () => events.push('stop'));
  onBecomeUnobserved(cached, () => events.push('idle'));
  expect(cached.get()).toBe(2);
  const view = record(() => cached.get());
  view.stop();
  n.set(2);
  expect(cached.get()).toBe(3);
  expect(events).toEqual(['start', 'idle']);
});

test('field hooks follow conditional reads and can be removed independently', () => {
  const state = observable({ show: false, value: 1 });
  const enter = vi.fn();
  const leave = vi.fn();
  const offStart = onBecomeObserved(state, 'value', enter);
  const offEnd = onBecomeUnobserved(state, 'value', leave);
  const view = record(() => (state.show ? state.value : null));
  state.value++;
  expect(enter).not.toHaveBeenCalled();
  state.show = true;
  state.show = false;
  offStart();
  state.show = true;
  state.show = false;
  offEnd();
  state.show = true;
  view.stop();
  expect(enter).toHaveBeenCalledOnce();
  expect(leave).toHaveBeenCalledTimes(2);
});

test('switching between two derived paths does not restart a shared source', () => {
  const source = observable.box(2);
  const left = computed(() => source.get() + 1);
  const right = computed(() => source.get() - 1);
  const flag = observable.box(true);
  const events: string[] = [];
  onBecomeObserved(source, () => events.push('start'));
  onBecomeUnobserved(source, () => events.push('stop'));
  const view = record(() => (flag.get() ? left : right).get());
  flag.set(false);
  flag.set(true);
  view.stop();
  expect(view.values).toEqual([3, 1, 3]);
  expect(events).toEqual(['start', 'stop']);
});

test('an inactive external atom stops producing work and reconnects on demand', () => {
  let value = 0;
  const start = vi.fn();
  const stop = vi.fn();
  const sensor = createAtom('sensor', start, stop);
  const read = vi.fn(() => {
    sensor.reportObserved();
    return Math.round(value);
  });
  const rounded = computed(read);
  const active = observable.box(true);
  const view = record(() => (active.get() ? rounded.get() : undefined));
  value = 0.1;
  sensor.reportChanged();
  active.set(false);
  value = 5.2;
  sensor.reportChanged();
  expect(read).toHaveBeenCalledTimes(2);
  active.set(true);
  view.stop();
  expect(start).toHaveBeenCalledTimes(2);
  expect(stop).toHaveBeenCalledTimes(2);
  expect(view.values).toEqual([0, undefined, 5]);
});

test('unobserved reads inside an action see writes without starting external subscriptions', () => {
  const count = observable.box(1);
  const double = computed(() => count.get() * 2);
  const label = computed(() => 'total ' + double.get());
  const hook = vi.fn();
  for (const source of [count, double, label]) {
    onBecomeObserved(source, hook);
    onBecomeUnobserved(source, hook);
  }
  runInAction(() => {
    expect(label.get()).toBe('total 2');
    count.set(2);
    expect(label.get()).toBe('total 4');
    expect(label.get()).toBe('total 4');
  });
  expect(hook).not.toHaveBeenCalled();
  const view = record(() => label.get());
  expect(hook).toHaveBeenCalledTimes(3);
  view.stop();
  expect(hook).toHaveBeenCalledTimes(6);
});

test.each(['before', 'after'])(
  'map entry hooks installed %s the first read survive resubscription',
  (when) => {
    const data = observable.map({ a: 1 });
    const events: string[] = [];
    const first = when === 'after' ? record(() => data.get('a')) : undefined;
    const offStart = onBecomeObserved(data, 'a', () => events.push('start'));
    const offEnd = onBecomeUnobserved(data, 'a', () => events.push('stop'));
    first?.stop();
    expect(events).toEqual(first ? ['stop'] : []);
    events.length = 0;

    const membership = record(() => data.has('a'));
    const view = record(() => data.get('a'));
    const other = record(() => data.get('a'));
    view.stop();
    expect(events).toEqual(['start']);
    other.stop();
    record(() => data.get('a')).stop();
    offStart();
    offEnd();
    record(() => data.get('a')).stop();
    membership.stop();
    expect(events).toEqual(['start', 'stop', 'start', 'stop']);
  },
);

test('looking up an entry atom does not subscribe to membership or retain deleted keys', () => {
  const data = observable.map([[42, undefined]]);
  const lookup = record(() => getAtom(data, 42));
  data.delete(42);
  expect(() => getAtom(data, 42)).toThrow();
  data.set(42, undefined);
  expect(lookup.values).toHaveLength(1);
  expect(getAtom(data, 42)).not.toBe(lookup.values[0]);
});

test('a cache keeps a late response until its last reader leaves', () => {
  vi.useFakeTimers();
  try {
    const cache = observable.map<number, string>();
    const request = vi.fn(() => 'Item 42');
    const label = record(() => cache.get(42) ?? request());
    const expire = () => setTimeout(() => cache.delete(42), 60_000);
    runInAction(() => {
      cache.set(42, 'Report');
      let timer = expire();
      onBecomeObserved(cache, 42, () => clearTimeout(timer));
      onBecomeUnobserved(cache, 42, () => {
        timer = expire();
      });
    });

    vi.advanceTimersByTime(120_000);
    expect(request).toHaveBeenCalledOnce();
    expect(label.values).toEqual(['Item 42', 'Report']);
    expect(cache.get(42)).toBe('Report');
    label.stop();
    vi.advanceTimersByTime(60_000);
    expect(cache.has(42)).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

test('replacing a map value preserves its hooks, deleting and reinserting it starts new ones', () => {
  const cache = observable.map({ task: 1 });
  const events: string[] = [];
  const view = record(() => cache.get('task'));
  const first = getAtom(cache, 'task');
  onBecomeUnobserved(cache, 'task', () => events.push('stop first'));
  cache.set('task', 2);
  expect(getAtom(cache, 'task')).toBe(first);
  expect(events).toEqual([]);
  runInAction(() => {
    cache.delete('task');
    cache.set('task', 3);
    onBecomeObserved(cache, 'task', () => events.push('start next'));
    onBecomeUnobserved(cache, 'task', () => events.push('stop next'));
  });
  expect(getAtom(cache, 'task')).not.toBe(first);
  cache.clear();
  cache.set('task', 4);
  view.stop();
  expect(view.values).toEqual([1, 2, 3, undefined, 4]);
  expect(events).toEqual(['start next', 'stop first', 'stop next']);
});

test('map observation hooks count enumeration and size readers independently of lookups', () => {
  const data = observable.map({ a: 1 });
  const events: string[] = [];
  onBecomeObserved(data, () => events.push('+'));
  onBecomeUnobserved(data, () => events.push('-'));
  const one = record(() => data.get('a'));
  expect(events).toEqual([]);
  const size = record(() => data.size);
  const keys = record(() => [...data.keys()]);
  size.stop();
  expect(events).toEqual(['+']);
  keys.stop();
  record(() => [...data.values()]).stop();
  record(() => [...data]).stop();
  one.stop();
  expect(events).toEqual(['+', '-', '+', '-', '+', '-']);
});

test('forEach observes map values while size readers only follow the keys', () => {
  const data = observable.map({ a: 1 });
  const events: string[] = [];
  onBecomeObserved(data, () => events.push('+'));
  onBecomeUnobserved(data, () => events.push('-'));
  const sum = record(() => {
    let result = 0;
    data.forEach((value) => {
      result += value;
    });
    return result;
  });
  const size = record(() => data.size);
  data.set('a', 2);
  data.set('b', 3);
  expect(sum.values).toEqual([1, 2, 5]);
  expect(size.values).toEqual([1, 2]);
  size.stop();
  expect(events).toEqual(['+']);
  sum.stop();
  expect(events).toEqual(['+', '-']);
});
