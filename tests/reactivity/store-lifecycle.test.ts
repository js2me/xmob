import {
  action,
  autorun,
  computed,
  isObservable,
  makeAutoObservable,
  makeObservable,
  observable,
  onBecomeUnobserved,
  reaction,
  runInAction,
  toJS,
  transaction,
  when,
} from '@xmob/core';
import { expect, onTestFinished, test, vi } from 'vitest';
import { record } from './record';

test('a late disconnect cannot clear the replacement device or keep the old one live', () => {
  const first = { level: observable.box(1) };
  const second = { level: observable.box(1) };
  const rack = makeAutoObservable(
    {
      device: null as typeof first | null,
      get level() {
        return this.device?.level.get();
      },
      connect(device: typeof first) {
        this.device = device;
        return action(() => {
          if (this.device === device) this.device = null;
        });
      },
    },
    {},
    { autoBind: true, deep: false },
  );
  const { connect } = rack;
  const meter = record(() => rack.level);
  const disconnectFirst = connect(first);
  const disconnectSecond = connect(second);
  disconnectFirst();
  expect(rack.device).toBe(second);
  first.level.set(5);
  second.level.set(2);
  disconnectSecond();
  second.level.set(3);
  expect(meter.values).toEqual([undefined, 1, 2, undefined]);
});

test('pausing a mirror keeps its snapshot and resuming publishes the latest edits together', () => {
  const live = observable({ range: { start: 1 }, tags: ['a'] });
  const paused = observable.box(false);
  const mirror = observable.box<typeof live | undefined>(undefined, { deep: false });
  onTestFinished(
    reaction(
      () => (paused.get() ? undefined : toJS(live)),
      (snapshot) => {
        if (snapshot) mirror.set(snapshot);
      },
      { fireImmediately: true },
    ),
  );
  const history = record(() => mirror.get());
  expect(isObservable(mirror.get()!.range)).toBe(false);
  live.range.start = 2;
  paused.set(true);
  live.tags.push('b');
  live.range.start = 3;
  expect(mirror.get()).toEqual({ range: { start: 2 }, tags: ['a'] });
  paused.set(false);
  runInAction(() => {
    live.tags.shift();
    live.range.start = 4;
  });
  expect(history.values).toEqual([
    { range: { start: 1 }, tags: ['a'] },
    { range: { start: 2 }, tags: ['a'] },
    { range: { start: 3 }, tags: ['a', 'b'] },
    { range: { start: 4 }, tags: ['b'] },
  ]);
});

test('pausing a group replaces cleanup callbacks without losing the registrations', () => {
  type Start = () => () => void;
  class Group {
    readonly handles = observable.map<Start, ReturnType<Start> | undefined>();
    active = false;
    constructor() {
      makeObservable(this, { active: observable, count: computed, toggle: action });
    }
    get count() {
      return this.active ? this.handles.size : 0;
    }
    toggle() {
      this.active = !this.active;
      for (const [start, stop] of this.handles) {
        stop?.();
        this.handles.set(start, this.active ? start() : undefined);
      }
    }
  }
  const first = vi.fn(() => vi.fn());
  const second = vi.fn(() => vi.fn());
  const group = new Group();
  const { handles } = group;
  handles.set(first, undefined);
  const registered = record(() => [...handles.keys()]);
  const count = record(() => group.count);
  const running = record(() => [...handles.values()].filter(Boolean).length);
  group.toggle();
  group.toggle();
  handles.set(second, undefined);
  group.toggle();
  group.toggle();
  expect(registered.values).toEqual([[first], [first, second]]);
  expect(count.values).toEqual([0, 1, 0, 2, 0]);
  expect(running.values).toEqual([0, 1, 0, 0, 2, 0]);
  expect(first).toHaveBeenCalledTimes(2);
  expect(second).toHaveBeenCalledOnce();
  for (const stop of [...first.mock.results, ...second.mock.results]) {
    expect(stop.value).toHaveBeenCalledOnce();
  }
});

test('closing a view cancels its effects and pending wait without cancelling another view', async () => {
  const view = new AbortController();
  const { signal } = view;
  const state = observable({ page: 1, ready: false });
  const pages: number[] = [];
  const titles: string[] = [];
  const released = vi.fn();
  onBecomeUnobserved(state, 'page', released);
  onTestFinished(autorun(() => pages.push(state.page), { signal }));
  onTestFinished(
    reaction(
      () => 'Page ' + state.page,
      (title) => titles.push(title),
      { signal, fireImmediately: true },
    ),
  );
  const ready = computed(() => state.ready);
  const idle = vi.fn();
  onBecomeUnobserved(ready, idle);
  const cancelled = when(() => ready.get(), { signal });
  const remaining = when(() => ready.get());
  state.page = 2;
  view.abort();
  await expect(cancelled).rejects.toThrow('WHEN_ABORTED');
  expect(released).toHaveBeenCalledOnce();
  expect(idle).not.toHaveBeenCalled();
  state.page = 3;
  state.ready = true;
  await remaining;
  expect(idle).toHaveBeenCalledOnce();
  expect(pages).toEqual([1, 2]);
  expect(titles).toEqual(['Page 1', 'Page 2']);
});

test('replacing a default listener during setup only starts the final listener', () => {
  const mode = observable.box('initial');
  const events: string[] = [];
  const listen = (name: string) =>
    reaction(
      () => mode.get(),
      (value) => events.push(name + ' ' + value),
      { fireImmediately: true },
    );
  const stop = transaction(() => {
    const detach = listen('default');
    mode.set('draft');
    detach();
    const stop = listen('custom');
    mode.set('ready');
    return stop;
  });
  mode.set('saved');
  stop();
  mode.set('closed');
  expect(events).toEqual(['custom ready', 'custom saved']);
});
