// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  action,
  autorun,
  computed,
  makeAutoObservable,
  observable,
  reaction,
  runInAction,
  Reaction,
} from '@xmob/core';
import type { DevRegistry } from '../packages/core/src/devtools-protocol.js';

const registry: DevRegistry = Reflect.get(globalThis, Symbol.for('@xmob/5')).devtools;
const events = registry.events;
beforeEach(() => {
  registry.recordUntil = Infinity;
});
afterEach(() => {
  registry.recordUntil = 0;
  registry.captureChanges = false;
  events.length = 0;
});

test('two actions and coalesced writes explain one effect, even with identical timestamps', () => {
  const a = observable.box(0),
    b = observable.box(0);
  const stop = autorun(() => a.get() + b.get(), { name: 'Total' });
  const add = action(() => {
    a.set(1);
    a.set(2);
  });
  runInAction(() => {
    add();
    action(() => b.set(2))();
  });
  const writes = events.filter((e) => e.kind === 'write');
  expect(writes).toHaveLength(3);
  expect(writes[0].observableId).toBe(writes[1].observableId);
  expect(writes[2].observableId).not.toBe(writes[0].observableId);
  expect(events.at(-1)).toMatchObject({
    label: 'Total',
    phase: 'effect',
    causes: writes.map((e) => ({ write: e.seq })),
  });
  expect(events[0].reactionId).toBe(events.at(-1)?.reactionId);
  stop();
});

test('computed equality suppresses invalidations and paths only cross published versions', () => {
  const a = observable.box(0);
  const parity = computed(() => a.get() % 2, { name: 'parity' });
  const text = computed(() => String(parity.get()), { name: 'text' });
  const stop = autorun(() => text.get());
  a.set(2);
  expect(events.at(-1)?.kind).toBe('write');
  a.set(3);
  expect(events.at(-1)?.causes).toMatchObject([
    {
      write: events.at(-2)?.seq,
      via: [expect.stringMatching(/^parity #/), expect.stringMatching(/^text #/)],
    },
  ]);
  stop();
  a.set(4);
  expect(events.at(-1)?.kind).toBe('write');
});

test('observers are notifications, scheduled effects are recorded only when actually invoked', () => {
  const a = observable.box(0);
  const observer = new Reaction('Observer', () => {});
  observer.track(() => a.get());
  let run: (() => void) | undefined;
  const stop = reaction(
    () => a.get(),
    () => {},
    { name: 'delayed', scheduler: (fn) => (run = fn) },
  );
  a.set(1);
  const notice = events.at(-1)!;
  expect(notice).toMatchObject({ label: 'delayed', phase: 'notified' });
  expect(events.at(-2)).toMatchObject({ label: 'Observer', phase: 'notified' });
  a.set(2);
  run!();
  expect(events.at(-1)).toMatchObject({ phase: 'effect', notificationSeq: notice.seq });
  expect(events.at(-1)?.causes?.map((c) => c.write)).toEqual(
    events.filter((e) => e.kind === 'write').map((e) => e.seq),
  );
  a.set(3);
  stop();
  run!();
  expect(events.at(-1)?.phase).toBe('notified');
  observer.dispose();
});

test('captures bounded plain and observable field previews without evaluating getters', () => {
  const spy = vi.fn(() => 'secret');
  class UserStore {
    payload = { id: 1 };
    constructor() {
      makeAutoObservable(this);
    }
    setPayload(id: number) {
      this.payload = { id };
    }
  }
  const store = new UserStore();
  store.setPayload(2);
  expect(events.at(-1)).toMatchObject({ modelName: 'UserStore', label: 'payload' });
  expect(events.at(-1)?.change).toBeUndefined();
  registry.captureChanges = true;
  store.setPayload(3);
  expect(events.at(-1)?.change).toEqual({ before: '{"id":2}', after: '{"id":3}' });
  const box = observable.box<object>({}, { deep: false });
  box.set({
    get secret() {
      return spy();
    },
    long: 'x'.repeat(5000),
  });
  expect(spy).not.toHaveBeenCalled();
  expect(events.at(-1)?.change?.after).toContain('[Getter]');
  expect(events.at(-1)?.change?.after.length).toBeLessThan(250);
  expect(events.some((e) => e.args)).toBe(false);
});

test('capturing observable arguments does not subscribe the caller to object keys', () => {
  const payload = observable({} as Record<string, number>);
  const trigger = observable.box(0);
  const consume = action(vi.fn((_input: object) => {}));
  const view = vi.fn(() => {
    consume(payload);
    trigger.get();
  });
  registry.captureValues = true;
  const stop = autorun(view);
  try {
    runInAction(() => {
      payload.extra = 1;
    });
    expect(view).toHaveBeenCalledTimes(1);
    trigger.set(1);
    expect(view).toHaveBeenCalledTimes(2);
  } finally {
    stop();
    registry.captureValues = false;
  }
});

test('a scheduled computed effect explains every published input even across recording gaps', () => {
  const a = observable.box(0);
  const double = computed(() => a.get() * 2, { name: 'double' });
  let run!: () => void;
  const values: number[] = [];
  const stop = reaction(
    () => double.get(),
    (value) => values.push(value),
    { scheduler: (fn) => (run = fn) },
  );
  a.set(1);
  a.set(2);
  run();
  expect(values).toEqual([4]);
  expect(events.at(-1)?.causes).toEqual(
    events
      .filter((e) => e.kind === 'write')
      .map((e) => ({ write: e.seq, via: [expect.stringMatching(/^double #/)] })),
  );
  expect(events.at(-1)?.partial).toBeFalsy();
  stop();
  const dispose = reaction(
    () => a.get(),
    () => {},
    { scheduler: (fn) => (run = fn) },
  );
  a.set(3);
  registry.recordUntil = 0;
  a.set(4);
  registry.recordUntil = Infinity;
  a.set(5);
  run();
  expect(events.at(-1)).toMatchObject({ phase: 'effect', partial: true });
  expect(events.at(-1)?.causes).toHaveLength(2);
  dispose();
});

test('custom stack formatting cannot break actions or inject non-text stacks', () => {
  const original = Object.getOwnPropertyDescriptor(Error, 'prepareStackTrace');
  const call = action(() => 42);
  try {
    for (const value of [
      () => [],
      () => {
        throw Error('bad stack');
      },
    ]) {
      Object.defineProperty(Error, 'prepareStackTrace', { configurable: true, value });
      expect(call()).toBe(42);
      expect(events.at(-1)?.stack).toBeUndefined();
    }
  } finally {
    if (original) Object.defineProperty(Error, 'prepareStackTrace', original);
    else Reflect.deleteProperty(Error, 'prepareStackTrace');
  }
});

test('automatic methods inside a reader have no pending action scope', () => {
  class Store {
    constructor() {
      makeAutoObservable(this);
    }
    read() {
      return 1;
    }
  }
  const store = new Store();
  const stop = autorun(() => store.read());
  const method = events.find((e) => e.kind === 'action')!;
  expect(method.endSeq).toBe(method.seq);
  stop();
});

test('a scheduled autorun cannot cause its own invocation', () => {
  const a = observable.box(0);
  let run!: () => void;
  const stop = autorun(
    () => {
      if (a.get() === 1) runInAction(() => a.set(2));
    },
    { scheduler: (fn) => (run = fn) },
  );
  run();
  a.set(1);
  run();
  const writes = events.filter((event) => event.kind === 'write');
  expect(writes).toHaveLength(2);
  expect(events.filter((event) => event.phase === 'effect').at(-1)?.causes).toEqual([
    { write: writes[0].seq },
  ]);
  stop();
});

test('stack formatters cannot add dependencies to an action caller', () => {
  const config = observable.box(0);
  const real = observable.box(0);
  const noop = action(() => {});
  const view = vi.fn(() => {
    noop();
    real.get();
  });
  const original = Object.getOwnPropertyDescriptor(Error, 'prepareStackTrace');
  let stop: (() => void) | undefined;
  try {
    Object.defineProperty(Error, 'prepareStackTrace', {
      configurable: true,
      value: () => String(config.get()),
    });
    stop = autorun(view);
    config.set(1);
    expect(view).toHaveBeenCalledTimes(1);
    real.set(1);
    expect(view).toHaveBeenCalledTimes(2);
  } finally {
    stop?.();
    if (original) Object.defineProperty(Error, 'prepareStackTrace', original);
    else Reflect.deleteProperty(Error, 'prepareStackTrace');
  }
});

test('scheduled effects survive buffer eviction but never cross recorder sessions', () => {
  const input = observable.box(0);
  const noise = observable.box(0);
  let run!: () => void;
  const effect = vi.fn();
  const stop = reaction(() => input.get(), effect, { scheduler: (fn) => (run = fn) });
  input.set(1);
  const notice = events.at(-1)!;
  for (let i = 1; i <= 260; i++) noise.set(i);
  expect(events).not.toContain(notice);
  run();
  expect(effect).toHaveBeenCalledTimes(1);
  expect(events.at(-1)).toMatchObject({
    phase: 'effect',
    notificationSeq: notice.seq,
    partial: true,
    causes: notice.causes,
  });
  input.set(2);
  registry.resetRecording!();
  events.length = 0;
  noise.set(300);
  run();
  expect(effect).toHaveBeenCalledTimes(2);
  expect(events.at(-1)?.kind).toBe('write');
  stop();
});

test('a disposed scheduled autorun never reports a skipped callback, but a self-disposing view ran', () => {
  const input = observable.box(0);
  let run!: () => void;
  const view = vi.fn(() => input.get());
  const stop = autorun(view, { scheduler: (fn) => (run = fn) });
  run();
  input.set(1);
  stop();
  const count = events.length;
  run();
  expect(view).toHaveBeenCalledTimes(1);
  expect(events).toHaveLength(count);
  expect(events.at(-1)?.phase).toBe('notified');
  autorun((r) => r.dispose(), { scheduler: (fn) => (run = fn) });
  run();
  expect(events.at(-1)?.phase).toBe('effect');
});

test('callback writes do not exhaust the scheduled cause budget', () => {
  const a = observable.box(0),
    b = observable.box(0),
    c = observable.box(0);
  let run!: () => void;
  const stop = autorun(
    () => {
      a.get();
      if (b.get())
        runInAction(() => {
          for (let i = 1; i <= 32; i++) a.set(i);
        });
      c.get();
    },
    { scheduler: (fn) => (run = fn) },
  );
  run();
  b.set(1);
  c.set(1);
  const causes = events.filter((e) => e.kind === 'write').map((e) => ({ write: e.seq }));
  run();
  const effect = events.filter((e) => e.phase === 'effect').at(-1)!;
  expect(effect.causes).toEqual(causes);
  expect(effect.partial).toBeFalsy();
  stop();
});

test('previews distinguish non-finite numbers from null and finite values', () => {
  const box = observable.box(NaN);
  registry.captureChanges = true;
  registry.captureValues = true;
  try {
    action((...values: unknown[]) => box.set(Number(values[0])))(
      Infinity,
      -Infinity,
      NaN,
      null,
      0,
    );
    expect(events.at(-2)?.args).toBe('["[Infinity]","[-Infinity]","[NaN]",null,0]');
    expect(events.at(-1)?.change).toEqual({ before: '"[NaN]"', after: '"[Infinity]"' });
    box.set(-Infinity);
    expect(events.at(-1)?.change?.after).toBe('"[-Infinity]"');
  } finally {
    registry.captureValues = false;
  }
});
