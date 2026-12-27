import {
  action,
  computed,
  createAtom,
  makeAutoObservable,
  observable,
  runInAction,
  transaction,
} from '@xmob/core';
import { expect, test, vi } from 'vitest';
import { record } from './record';

test.each([
  { name: 'runInAction', batch: runInAction },
  { name: 'transaction', batch: transaction },
  { name: 'action', batch: <T>(fn: () => T) => action(fn)() },
])(
  '$name shares a lazy result through nested batches until a dependency changes',
  ({ batch }) => {
    const count = observable.box(1);
    const other = observable.box(0);
    const read = vi.fn(() => ({ count: count.get() }));
    const current = computed(read);
    const last = batch(() => {
      const first = current.get();
      other.set(1);
      count.set(1);
      expect(runInAction(() => current.get())).toBe(first);
      expect(current.get()).toBe(first);
      transaction(() => count.set(2));
      count.set(3);
      expect(read).toHaveBeenCalledOnce();
      const next = current.get();
      expect(next).toEqual({ count: 3 });
      expect(current.get()).toBe(next);
      return next;
    });
    expect(read).toHaveBeenCalledTimes(2);
    expect(batch(() => current.get())).not.toBe(last);
    expect(current.get()).not.toBe(last);
    expect(read).toHaveBeenCalledTimes(4);
  },
);

test('auto actions reuse a computed service until its constructor input changes', () => {
  class Avatar {
    compact = false;
    constructor() {
      makeAutoObservable(this);
    }
    get images() {
      return { size: this.compact ? 64 : 128 };
    }
    resize() {
      const before = this.images;
      const same = this.images;
      this.compact = true;
      return [before, same, this.images];
    }
  }
  const [before, same, after] = new Avatar().resize();
  expect(same).toBe(before);
  expect(before.size).toBe(128);
  expect(after.size).toBe(64);
});

test('an equal intermediate result keeps the outer cached object inside a batch', () => {
  const count = observable.box(0);
  const parity = computed(() => count.get() % 2);
  const read = vi.fn(() => ({ odd: !!parity.get() }));
  const result = computed(read);
  runInAction(() => {
    const first = result.get();
    count.set(2);
    expect(result.get()).toBe(first);
    count.set(3);
    expect(result.get()).toEqual({ odd: true });
    expect(read).toHaveBeenCalledTimes(2);
  });
});

test('one standalone getter evaluation shares nested results without retaining them', () => {
  const read = vi.fn(() => ({}));
  const service = computed(read);
  const pair = computed(() => [service.get(), service.get()]);
  const [first, same] = pair.get();
  expect(first).toBe(same);
  expect(pair.get()[0]).not.toBe(first);
  expect(read).toHaveBeenCalledTimes(2);
});

test('an external atom invalidates a batch cache without opening a subscription', () => {
  const hook = vi.fn();
  const source = createAtom('external', hook, hook);
  const read = vi.fn(() => ({ active: source.reportObserved() }));
  const value = computed(read);
  runInAction(() => {
    const first = value.get();
    expect(first.active).toBe(false);
    expect(value.get()).toBe(first);
    source.reportChanged();
    expect(value.get()).not.toBe(first);
  });
  expect(read).toHaveBeenCalledTimes(2);
  expect(hook).not.toHaveBeenCalled();
});

test('a failed read is shared until recovery and a throwing action releases its cache', () => {
  const valid = observable.box(false);
  const read = vi.fn(() => {
    if (!valid.get()) throw Error('invalid');
    return undefined;
  });
  const item = computed(read);
  expect(() =>
    runInAction(() => {
      expect(() => item.get()).toThrow('invalid');
      expect(() => item.get()).toThrow('invalid');
      valid.set(true);
      expect(item.get()).toBeUndefined();
      expect(item.get()).toBeUndefined();
      throw Error('interrupted');
    }),
  ).toThrow('interrupted');
  expect(read).toHaveBeenCalledTimes(2);
  expect(item.get()).toBeUndefined();
  expect(read).toHaveBeenCalledTimes(3);
});

test('the cache survives a branch change and the last observer leaving until batch end', () => {
  const show = observable.box(true);
  const item = computed(() => ({}));
  const selected = computed(() => show.get() && item.get());
  const view = record(() => selected.get());
  runInAction(() => {
    view.stop();
    expect(selected.get()).toBe(view.values[0]);
    show.set(false);
    expect(selected.get()).toBe(false);
    expect(item.get()).toBe(view.values[0]);
  });
  expect(item.get()).not.toBe(view.values[0]);
});

test('a reader that starts at batch end takes over the cached object and its dependencies', () => {
  const value = observable.box(1);
  const result = computed(() => ({ value: value.get() }));
  const { first, view } = runInAction(() => ({
    first: result.get(),
    view: record(() => result.get()),
  }));
  expect(view.values[0]).toBe(first);
  value.set(2);
  expect(view.values).toEqual([{ value: 1 }, { value: 2 }]);
  view.stop();
  expect(result.get()).not.toBe(view.values[1]);
});

test('a subscriber starting after a branch switch only connects to the current source', () => {
  const enabled = observable.box(true);
  const old = vi.fn();
  const current = vi.fn();
  const before = createAtom('before', old, old);
  const after = createAtom('after', current, current);
  const selected = computed(() => {
    const source = enabled.get() ? before : after;
    source.reportObserved();
    return source;
  });
  const view = runInAction(() => {
    expect(selected.get()).toBe(before);
    enabled.set(false);
    return record(() => selected.get());
  });
  expect(view.values[0]).toBe(after);
  expect(current).toHaveBeenCalledOnce();
  view.stop();
  expect(current).toHaveBeenCalledTimes(2);
  expect(old).not.toHaveBeenCalled();
});

test('keepAlive preserves an unobserved value across batches until an input changes', () => {
  const size = observable.box(128);
  const read = vi.fn(() => ({ size: size.get() }));
  const images = computed(read, { keepAlive: true });
  const first = runInAction(() => images.get());
  expect(transaction(() => images.get())).toBe(first);
  expect(images.get()).toBe(first);
  runInAction(() => size.set(64));
  expect(read).toHaveBeenCalledOnce();
  expect(images.get()).toEqual({ size: 64 });
  expect(read).toHaveBeenCalledTimes(2);
});

test('a batch cache ends at the first await', async () => {
  const image = computed(() => ({}));
  await runInAction(async () => {
    const first = image.get();
    expect(image.get()).toBe(first);
    await Promise.resolve();
    expect(image.get()).not.toBe(first);
  });
});
