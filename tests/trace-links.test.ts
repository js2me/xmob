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

const registry: DevRegistry = Reflect.get(globalThis, Symbol.for('@xmob/4')).devtools;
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
