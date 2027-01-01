// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import {
  action,
  autorun,
  createInjector,
  flow,
  inject,
  InjectionToken,
  makeAutoObservable,
  makeObservable,
  observable,
  runInAction,
} from '@xmob/core';
import { createModel } from '@xmob/core/model';
import type { DevRegistry } from '../packages/core/src/devtools-protocol.js';
import { findGraph, Inspector } from '../packages/chrome-extension/src/inspector.js';
import type {
  Read,
  Row,
  Section,
  Snapshot,
} from '../packages/chrome-extension/src/protocol.js';
import { copyValue } from '../packages/chrome-extension/src/values.js';

const { key, graph } = findGraph()!;
const registry: DevRegistry = Reflect.get(graph, 'devtools');
function read(inspector: Inspector, options: Partial<Read> = {}) {
  return inspector.read(key, graph, {
    kind: 'read',
    expanded: [],
    limits: {},
    watches: [],
    ...options,
  });
}
function group(snapshot: Snapshot, name: Section['name']): Row[] {
  return snapshot.sections.find((s) => s.name === name)!.rows;
}
function field(rows: Row[], name: string) {
  const row = rows.find((r) => r.name === name);
  if (!row) throw new Error('Missing field ' + name);
  return row;
}
afterEach(() => {
  registry.recordUntil = 0;
  registry.events.length = 0;
  vi.useRealTimers();
  expect(registry.models.size).toBe(0);
});

test('only committed scopes are listed, including existing children and lazy services', () => {
  const shared = new InjectionToken('shared');
  const create = vi.fn(() => ({ name: 'shared value' }));
  const parent = createInjector([{ provide: shared, useFactory: create }]);
  const session = new Inspector('page');
  class Owner {}
  class Child {
    constructor(readonly props: { title: string }) {}
    get neverRun() {
      throw new Error('hidden');
    }
  }
  const dropped = createModel(Owner, {}, { deferred: true });
  const host = createModel(Owner, {}, { deferred: true, injector: parent });
  const child = createModel(
    Child,
    { title: 'Live' },
    { deferred: true, injector: host.injector },
  );
  try {
    expect(read(session).components).toEqual([]);
    dropped.destroy();
    child.injector.activate();
    const page = read(session, { search: 'neverrun' });
    expect(page.components.map((c) => c.name)).toEqual(['Owner', 'Child']);
    const [root, item] = page.components;
    expect(item).toMatchObject({
      hint: 'Live',
      parent: root.id,
      renderer: 'Model',
      matches: true,
    });
    expect(root.matches).toBe(false);
    expect(field(page.services, 'shared').value).toContain('Not instantiated');
    const details = read(session, { selected: item.id });
    expect(field(group(details, 'Providers'), 'shared').owner).toBe('root');
    expect(field(group(details, 'Props'), 'title').editable).toBe(false);
    expect(create).not.toHaveBeenCalled();
    parent.get(shared);
    child.update({ title: 'New' });
    const refreshed = read(session, { selected: item.id });
    expect(field(refreshed.services, 'shared').expandable).toBe(true);
    expect(refreshed.components[1].hint).toBe('New');
    expect(create).toHaveBeenCalledOnce();
    parent.destroy();
    expect(read(session)).toMatchObject({ components: [], services: [], sections: [] });
  } finally {
    parent.destroy();
    dropped.destroy();
  }
});

test('observables stay live, getters are explicit, and methods run inside the owning scope', () => {
  const currency = new InjectionToken<string>('currency');
  const derived = vi.fn();
  const unsafe = vi.fn(() => {
    throw new Error('not ready');
  });
  class Base {
    inherited() {
      return inject.get(currency);
    }
  }
  class Price extends Base {
    amount = 2;
    get total() {
      derived();
      return this.amount * 3;
    }
    get problem() {
      return unsafe();
    }
    get unit() {
      return inject.get(currency);
    }
    add(n: number) {
      this.amount += n;
      return this.amount;
    }
    constructor(readonly props: { label: string }) {
      super();
      makeAutoObservable(this, { props: false, problem: false, unit: false, inherited: false });
    }
  }
  const scope = createModel(
    Price,
    { label: 'Cost' },
    { providers: [{ provide: currency, useValue: 'EUR' }] },
  );
  const session = new Inspector('page');
  const seen: number[] = [];
  const stop = autorun(() => seen.push(scope.model.amount), { name: 'price view' });
  try {
    const snapshot = read(session);
    const rows = group(snapshot, 'State');
    expect(rows.some((r) => r.name === 'props')).toBe(false);
    const amount = field(rows, 'amount');
    const total = field(rows, 'total');
    const problem = field(rows, 'problem');
    expect(amount).toMatchObject({
      value: '2',
      kind: 'observable',
      editable: true,
      readers: ['price view'],
    });
    expect(total.kind).toBe('computed');
    const methods = group(snapshot, 'Methods');
    const add = field(methods, 'add');
    const inherited = field(methods, 'inherited');
    expect(add.kind).toBe('action');
    expect(inherited).toMatchObject({ kind: 'method', owner: 'Base' });
    expect(session.execute({ kind: 'copy', id: snapshot.selected + '/model' }).copy).toContain(
      '"amount": 2',
    );
    expect(derived).not.toHaveBeenCalled();
    expect(unsafe).not.toHaveBeenCalled();
    expect(session.execute({ kind: 'get', id: field(rows, 'unit').id }).error).toBeUndefined();
    expect(session.execute({ kind: 'get', id: total.id }).error).toBeUndefined();
    expect(session.execute({ kind: 'get', id: problem.id })).toEqual({
      error: true,
      message: 'not ready',
    });
    const evaluated = group(read(session), 'State');
    expect(field(evaluated, 'total').value).toBe('6');
    expect(field(evaluated, 'problem').kind).toBe('error');
    expect(field(evaluated, 'unit').value).toBe('"EUR"');
    expect(session.execute({ kind: 'call', id: inherited.id }).message).toContain('EUR');
    expect(session.execute({ kind: 'call', id: add.id, input: '3' }).message).toContain('5');
    expect(session.execute({ kind: 'set', id: amount.id, input: 'invalid' }).error).toBe(true);
    read(session);
    expect(session.execute({ kind: 'set', id: amount.id, input: '9' }).error).toBeUndefined();
    expect(seen).toEqual([2, 5, 9]);
    expect(derived).toHaveBeenCalledOnce();
    expect(unsafe).toHaveBeenCalledOnce();
    scope.destroy();
    expect(session.execute({ kind: 'call', id: add.id }).error).toBe(true);
    expect(read(session).components).toHaveLength(0);
  } finally {
    stop();
    scope.destroy();
  }
});

test('global stores and nested watches are getter-safe, bounded and independent between panels', () => {
  class GlobalStore {
    count = 1;
    constructor() {
      makeObservable(this, { count: observable }, { name: 'Session' });
    }
  }
  const global = new GlobalStore();
  const secret = Symbol('id');
  const circular: { self?: object } = {};
  circular.self = circular;
  class Model {
    [secret] = 18n;
    group = new Map([['data', { items: new Set([1, 2]) }]]);
    data = { x: 1 };
    cycle = circular;
    list = Array.from({ length: 105 }, (_, index) => index);
    get crash() {
      throw new Error('accessed');
    }
  }
  const left = new Inspector('left');
  const right = new Inspector('right');
  const scope = createModel(Model, {});
  const other = createModel(class Other {}, {});
  try {
    const snapshot = read(left);
    const rows = group(snapshot, 'State');
    const [map, cycle, data, list] = ['group', 'cycle', 'data', 'list'].map(
      (n) => field(rows, n).id,
    );
    expect(field(rows, 'Symbol(id)').value).toBe('18n');
    const session = field(snapshot.stores, 'Session');
    const entry = field(group(read(left, { expanded: [map] }), 'State'), 'group').children![0]
      .id;
    const next = read(left, {
      expanded: [session.id, map, entry, entry + '/items', cycle, list],
    });
    const values = group(next, 'State');
    expect(
      field(values, 'group').children![0].children![0].children!.map((r) => r.value),
    ).toEqual(['1', '2']);
    expect(field(values, 'cycle').children![0].value).toContain('↩');
    expect(field(values, 'list').children!.at(-1)?.more).toBe(true);
    expect(
      field(group(read(left, { expanded: [list], limits: { [list]: 200 } }), 'State'), 'list')
        .children,
    ).toHaveLength(105);
    const count = field(next.stores, 'Session').children![0];
    expect(count.editable).toBe(false);
    runInAction(() => {
      global.count++;
    });
    scope.model.data.x = 4;
    const id = snapshot.components[1].id;
    const pinned = read(right, { selected: id, watches: [count.id, data + '/x'] });
    expect(pinned.pins.map((v) => v.value)).toEqual(['2', '4']);
    expect(pinned.pins[1].path).toBe('data.x');
    expect(right.execute({ kind: 'copy', id: list }).error).toBe(true);
    expect(left.execute({ kind: 'copy', id: list }).copy).toContain('104');
    expect(JSON.parse(copyValue(scope.model)).cycle.self).toBe('[Circular]');
    expect(() => copyValue(Array(2500))).toThrow(/too large/);
    left.dispose();
    expect(left.execute({ kind: 'copy', id: list }).error).toBe(true);
  } finally {
    scope.destroy();
    other.destroy();
  }
});

test('the bounded trace is opt-in, attributes detached arrow handlers and expires', () => {
  vi.useFakeTimers();
  class Toggle {
    enabled = false;
    toggle = () => {
      this.enabled = !this.enabled;
    };
    constructor() {
      makeAutoObservable(this);
    }
  }
  const session = new Inspector('test');
  action(() => 1)();
  expect(registry.events).toEqual([]);
  // The bridge owns recording. A standalone registry also accepts a finite deadline.
  registry.recordUntil = Date.now() + 1000;
  const start = read(session).sequence;
  const scope = createModel(Toggle, {});
  const stop = autorun(() => void scope.model.enabled, { name: 'toggle view' });
  try {
    const handler = scope.model.toggle;
    handler();
    const result = read(session, { after: start });
    expect(result.events.map((e) => e.kind)).toEqual([
      'mount',
      'reaction',
      'action',
      'write',
      'reaction',
    ]);
    expect(result.events[2]).toMatchObject({ label: 'toggle', modelId: result.selected });
    expect(result.events[3]).toMatchObject({ label: 'enabled', readers: 1 });
    expect(read(session, { after: result.sequence }).events).toEqual([]);
    const method = field(group(result, 'Methods'), 'toggle');
    expect(method).toMatchObject({ kind: 'action', callable: true });
    scope.model.toggle = () => {
      scope.model.enabled = false;
    };
    const detached = scope.model.toggle;
    detached();
    expect(read(session, { after: result.sequence }).events).toContainEqual(
      expect.objectContaining({ kind: 'action', label: 'toggle', modelId: result.selected }),
    );
    expect(scope.model.enabled).toBe(false);
    for (let i = 0; i < 400; i++) handler();
    expect(registry.events.length).toBeLessThanOrEqual(256);
    expect(registry.events.at(-1)?.label).toBe('toggle view');
    scope.destroy();
    expect(registry.events.at(-1)?.kind).toBe('unmount');
    vi.advanceTimersByTime(3000);
    const end = registry.sequence;
    handler();
    expect(registry.sequence).toBe(end);
  } finally {
    stop();
    scope.destroy();
  }
});

test('the inspector can call a flow assigned to a previously synchronous field', async () => {
  class Task {
    run: () => unknown = () => 1;
    constructor() {
      makeAutoObservable(this);
    }
  }
  const scope = createModel(Task, {});
  const panel = new Inspector('test');
  try {
    const method = () => field(group(read(panel), 'Methods'), 'run');
    expect(method().kind).toBe('action');
    scope.model.run = function* () {
      return 42;
    };
    const updated = method();
    expect(updated.kind).toBe('flow');
    expect(panel.execute({ kind: 'call', id: updated.id }).pending).toBe(true);
    await Promise.resolve();
    expect(read(panel).result?.message).toContain('42');
  } finally {
    scope.destroy();
  }
});

test('async methods report success, exceptions and rejections without returning raw page values', async () => {
  class Task {
    task = flow(function* task() {
      return 42;
    });
    async fail() {
      throw new Error('denied');
    }
    crash() {
      throw new Error('invalid');
    }
  }
  const scope = createModel(Task, {});
  const panel = new Inspector('test');
  try {
    const methods = group(read(panel), 'Methods');
    const run = (name: string) => panel.execute({ kind: 'call', id: field(methods, name).id });
    expect(field(methods, 'task').kind).toBe('flow');
    expect(run('task').pending).toBe(true);
    await Promise.resolve();
    expect(read(panel).result?.message).toContain('42');
    expect(run('crash').message).toBe('invalid');
    expect(run('fail').pending).toBe(true);
    await Promise.resolve();
    expect(read(panel).result).toMatchObject({ error: true, message: 'denied' });
  } finally {
    scope.destroy();
  }
});

test('pending calls survive a discarded reply and stay with the requesting panel', async () => {
  let invoked = 0;
  const scope = createModel(
    class {
      async run() {
        return ++invoked;
      }
    },
    {},
  );
  const first = new Inspector('page');
  const second = new Inspector('page');
  try {
    const method = field(group(read(first), 'Methods'), 'run');
    const { callId } = first.execute({ kind: 'call', id: method.id });
    expect(callId).toBeTruthy();
    await Promise.resolve();
    const result = read(first, { pendingCall: callId }).result;
    expect(result?.message).toBe('run() → 1');
    // The panel hides before receiving the reply. Its next poll retries delivery.
    first.dispose(registry);
    expect(read(second).result).toBeUndefined();
    const resumed = new Inspector('page');
    expect(read(resumed, { pendingCall: callId }).result).toEqual(result);
    expect(read(resumed).result).toBeUndefined();
    resumed.dispose(registry);
    expect(read(second, { pendingCall: callId }).result?.error).toBe(true);
    expect(invoked).toBe(1);
  } finally {
    scope.destroy();
  }
});

test('a late method result cannot overwrite a newer call on the same panel', async () => {
  const complete: ((value: number) => void)[] = [];
  const scope = createModel(
    class {
      run(immediate?: number) {
        if (immediate !== undefined) return immediate;
        return new Promise<number>((resolve) => complete.push(resolve));
      }
    },
    {},
  );
  const panel = new Inspector('page');
  try {
    const id = field(group(read(panel), 'Methods'), 'run').id;
    const first = panel.execute({ kind: 'call', id });
    const second = panel.execute({ kind: 'call', id });
    expect(second.callId).not.toBe(first.callId);
    complete[1](2);
    complete[0](1);
    await Promise.resolve();
    expect(read(panel, { pendingCall: second.callId }).result).toEqual({
      callId: second.callId,
      message: 'run() → 2',
    });
    expect(read(panel).result).toBeUndefined();
    panel.execute({ kind: 'call', id });
    expect(panel.execute({ kind: 'call', id, input: '4' }).message).toBe('run() → 4');
    complete[2](3);
    await Promise.resolve();
    expect(read(panel).result).toBeUndefined();
  } finally {
    scope.destroy();
  }
});

test.each(['@xmob/4', '@xmob/5'])(
  'graph-only pages show read-only runtime labels for %s',
  (protocol) => {
    const panel = new Inspector('test');
    const snapshot = panel.read(
      protocol,
      { n: 1, q: [{}] },
      { kind: 'read', limits: {}, expanded: [], watches: [] },
    );
    expect(snapshot.connected).toBe(false);
    expect(field(snapshot.runtime, 'pendingReactions').value).toBe('Array(1)');
    expect(field(snapshot.runtime, 'actions').value).toBe('1');
    expect(panel.execute({ kind: 'set', id: '0/runtime/n', input: '2' }).error).toBe(true);
  },
);

test('replacing the edited object invalidates an open editor even when its text is identical', () => {
  const scope = createModel(
    class User {
      account = { id: 1 };
    },
    {},
  );
  const panel = new Inspector('page');
  try {
    const account = field(group(read(panel), 'State'), 'account');
    const expanded = read(panel, { expanded: [account.id] });
    const { id, revision } = field(group(expanded, 'State'), 'account').children![0];
    scope.model.account = { id: 1 };
    expect(panel.execute({ kind: 'set', id, revision, input: '2' }).error).toBe(true);
    expect(scope.model.account.id).toBe(1);
  } finally {
    scope.destroy();
  }
});

test('a method draft survives reconnects only for the same receiver and function', () => {
  const run = vi.fn();
  const scope = createModel(
    class {
      task = { run };
    },
    {},
  );
  try {
    const first = new Inspector('page');
    const task = field(group(read(first), 'State'), 'task');
    const method = (panel: Inspector) => {
      const rows = group(read(panel, { expanded: [task.id] }), 'State');
      return field(field(rows, 'task').children!, 'run');
    };
    const { id, revision } = method(first);
    first.dispose();
    const next = new Inspector('page');
    expect(method(next).revision).toBe(revision);
    const call = () => next.execute({ kind: 'call', id, revision });
    const original = scope.model.task;
    scope.model.task = { run };
    expect(call().error).toBe(true);
    scope.model.task = original;
    original.run = vi.fn();
    expect(call().error).toBe(true);
    expect(run).not.toHaveBeenCalled();
    expect(original.run).not.toHaveBeenCalled();
  } finally {
    scope.destroy();
  }
});

test('map and set watches keep their key when earlier entries disappear', () => {
  const scope = createModel(
    class {
      prices = new Map([
        ['alpha', 5],
        ['beta', 7],
      ]);
      paths = new Set(['x', 'y']);
    },
    {},
  );
  const panel = new Inspector('page');
  try {
    const expanded = group(read(panel), 'State').map((row) => row.id);
    const rows = group(read(panel, { expanded }), 'State');
    const watched = rows.map((row) => row.children![1].id);
    scope.model.prices.delete('alpha');
    scope.model.paths.delete('x');
    scope.model.prices.set('beta', 10);
    expect(read(panel, { watches: watched }).pins.map((row) => row.value)).toEqual([
      '10',
      '"y"',
    ]);
    expect(JSON.parse(copyValue(scope.model.prices))).toEqual([['beta', 10]]);
  } finally {
    scope.destroy();
  }
});

test('reconnecting keeps object and symbol keys distinct even with identical names', () => {
  const local = Symbol('a/b');
  const global = Symbol.for('a/b');
  const key = {};
  const scope = createModel(
    class {
      items = new Map<unknown, number>([
        [local, 1],
        [global, 2],
        [key, 3],
      ]);
    },
    {},
  );
  try {
    const first = new Inspector('page');
    const id = field(group(read(first), 'State'), 'items').id;
    const items = field(group(read(first, { expanded: [id] }), 'State'), 'items');
    const watches = items.children!.map((row) => row.id);
    first.dispose();
    scope.model.items.delete(local);
    scope.model.items.set(Symbol('a/b'), 4);
    scope.model.items.set({}, 5);
    const next = read(new Inspector('page'), { watches });
    expect(next.pins.map(({ id, value }) => [id, value])).toEqual([
      [watches[1], '2'],
      [watches[2], '3'],
    ]);
  } finally {
    scope.destroy();
  }
});
