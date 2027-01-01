// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { createDevTools } from '../packages/core/src/devtools.js';
import { watchGraph } from '../packages/chrome-extension/src/graph-activity.js';
import {
  bridgeKey,
  observablePath,
  lease,
  type Read,
  type Request,
  type Snapshot,
} from '../packages/chrome-extension/src/protocol.js';

const bridge = Symbol.for(bridgeKey);
const graphKey = Symbol.for('@xmob/5');
const task: Read = { kind: 'read', expanded: [], watches: [], limits: {} };
const present = () => Object.hasOwn(globalThis, bridge);

async function install(graph: object) {
  vi.useFakeTimers();
  vi.resetModules();
  Reflect.set(globalThis, graphKey, graph);
  await import('../packages/chrome-extension/src/page.js');
  const send = Reflect.get(globalThis, bridge) as (request: Request) => Snapshot;
  return {
    read: (token: string, after?: number, paused = false) =>
      send({ token, task: { ...task, after, paused } }),
    keepAlive: (token: string, document: string) =>
      send({ token, document, task: { kind: 'keepalive' } }),
    close: (token: string) => send({ token, task: { kind: 'close' } }),
  };
}

afterEach(() => {
  window.dispatchEvent(new Event('pagehide'));
  Reflect.deleteProperty(globalThis, graphKey);
  vi.useRealTimers();
});

test('injection alone never patches a graph and abandoned installations expire', async () => {
  const graph = { n: 0, q: [] };
  const original = Object.getOwnPropertyDescriptors(graph);
  await install(graph);
  expect(present()).toBe(true);
  expect(Object.getOwnPropertyDescriptors(graph)).toEqual(original);
  vi.advanceTimersByTime(lease);
  expect(present()).toBe(false);
});

test('one graph recorder survives independent clients and releases after the final missed poll', async () => {
  const graph = { n: 0, q: [] as object[] };
  const original = Object.getOwnPropertyDescriptors(graph);
  const { read, close } = await install(graph);
  const first = read('a');
  expect(first).toMatchObject({
    graphSession: expect.any(String),
    connected: false,
    events: [],
  });
  const push = graph.q.push;
  graph.n++;
  graph.n--;
  vi.advanceTimersByTime(lease - 100);
  expect(read('b', 0)).toMatchObject({ graphSession: first.graphSession, events: [] });
  expect(graph.q.push).toBe(push);
  vi.advanceTimersByTime(100);
  close('a');
  expect(present()).toBe(true);
  expect(graph.q.push({ name: 'view' })).toBe(1);
  graph.q.splice(0);
  expect(read('b', 1).events).toMatchObject([{ kind: 'reaction', label: 'Queued view' }]);
  vi.advanceTimersByTime(lease);
  expect(present()).toBe(false);
  expect(Object.getOwnPropertyDescriptors(graph)).toEqual(original);
  expect(Object.hasOwn(graph.q, 'push')).toBe(false);
});

test('a paused client keeps its session without extending event recording', async () => {
  const graph = { n: 0, q: [] };
  const { read, keepAlive, close } = await install(graph);
  const first = read('a');
  graph.n++;
  graph.n--;
  vi.advanceTimersByTime(lease - 100);
  keepAlive('a', first.document);
  vi.advanceTimersByTime(200);
  graph.n++;
  graph.n--;
  expect(read('a', first.sequence)).toMatchObject({
    graphSession: first.graphSession,
    sequence: 1,
    events: [{ kind: 'action' }],
  });
  close('a');
  keepAlive('a', first.document);
  expect(present()).toBe(false);
});

test('only live panels record, even when a paused panel outlasts the last live one', async () => {
  const graph = { n: 0, q: [], r: undefined };
  const registry = createDevTools(graph);
  const { read, keepAlive, close } = await install({ ...graph, devtools: registry });
  const paused = read('paused');
  const live = read('live');
  keepAlive('paused', paused.document);
  // Changing wall time alone cannot run a timer in the middle of a task.
  vi.setSystemTime(Date.now() + 3 * lease);
  registry.trace('action', 'first');
  expect(read('live', live.sequence).events).toMatchObject([{ label: 'first' }]);
  close('live');
  expect(registry.recordUntil).toBe(0);
  registry.trace('action', 'skipped');
  expect(read('paused', paused.sequence, true).events).toMatchObject([{ label: 'first' }]);
  expect(registry.recordUntil).toBe(0);
  read('paused');
  registry.trace('action', 'resumed');
  expect(registry.events.at(-1)?.label).toBe('resumed');
  vi.advanceTimersByTime(lease);
  expect(present()).toBe(false);
  expect(registry.recordUntil).toBe(0);
  expect(registry.events).toEqual([]);
});

test('close restores live values, leaves new owners alone and works if the page removes xmob', async () => {
  const graph = { n: 0, q: [] as object[], w: undefined as unknown };
  const { read, close } = await install(graph);
  read('a');
  graph.n = 2;
  const atom = { [Symbol.for('@xmob/5/a')]: 2, version: 4 };
  graph.w = atom;
  const replacement = () => 0;
  graph.q.push = replacement;
  Reflect.deleteProperty(globalThis, graphKey);
  close('a');
  expect(present()).toBe(false);
  expect(Object.getOwnPropertyDescriptor(graph, 'n')?.value).toBe(2);
  expect(Object.getOwnPropertyDescriptor(graph, 'w')?.value).toBe(atom);
  expect(graph.q.push).toBe(replacement);
});

test('pagehide restores the graph, even if all clients are still alive', async () => {
  const graph = { n: 0, q: [] };
  const { read } = await install(graph);
  read('a');
  read('b');
  window.dispatchEvent(new Event('pagehide'));
  expect(read('a')).toEqual({ absent: true });
  expect(present()).toBe(false);
  expect(Object.hasOwn(graph.q, 'push')).toBe(false);
  expect(Object.hasOwn(graph, 'w')).toBe(false);
  expect(Object.getOwnPropertyDescriptor(graph, 'n')?.value).toBe(0);
});

test('switching graphs detaches the previous recorder and skips unknown registries', async () => {
  const first = { n: 0, q: [] };
  const { read, close } = await install(first);
  expect(read('a').graphSession).toBeTruthy();
  const second = { n: 0, q: [], devtools: { version: 1 } };
  Reflect.set(globalThis, graphKey, second);
  expect(read('a')).toMatchObject({ connected: false, graphSession: undefined, events: [] });
  expect(Object.hasOwn(first.q, 'push')).toBe(false);
  expect(Object.hasOwn(second.q, 'push')).toBe(false);
  close('a');
  expect(present()).toBe(false);
});

test('incompatible graphs stay untouched and ordinary getters are never called', () => {
  const getter = vi.fn();
  const queue = Object.defineProperty([], 'push', { get: getter });
  for (const graph of [
    Object.freeze({ n: 0, q: [] }),
    { n: 0, q: Object.freeze([]) },
    { n: 0, q: queue },
    Object.defineProperty({ n: 0, q: [] }, 'w', { get: getter }),
    Object.defineProperty({ n: 0, q: [] }, 'n', { get: getter }),
  ]) {
    const original = Object.getOwnPropertyDescriptors(graph);
    expect(watchGraph(graph)).toBeUndefined();
    expect(Object.getOwnPropertyDescriptors(graph)).toEqual(original);
  }
  expect(getter).not.toHaveBeenCalled();
});

test('only trace metadata is retained, including for repeated writes and nested actions', async () => {
  const graph = { n: 0, q: [] as object[], w: undefined as unknown };
  const { read } = await install(graph);
  const { sequence } = read('a');
  const atom = { [Symbol.for('@xmob/5/a')]: 2, version: 1, secret: 42 };
  graph.n++;
  graph.n++;
  graph.w = atom;
  void graph.w;
  atom.version++;
  void graph.w;
  void graph.w;
  graph.n--;
  graph.n--;
  const { events } = read('a', sequence);
  expect(events).toMatchObject([
    { kind: 'action', depth: 0 },
    { kind: 'action', depth: 1 },
    { kind: 'write', label: 'Observable #1', depth: 2 },
    { kind: 'write', label: 'Observable #1', depth: 2 },
  ]);
  expect(JSON.stringify(events)).not.toContain('secret');
  for (let i = 0; i < 500; i++) {
    graph.n++;
    graph.n--;
  }
  const result = read('a', sequence);
  expect(result.events.length).toBeLessThanOrEqual(256);
  expect(result.sequence).toBe(504);
  expect(read('a', result.sequence).events).toEqual([]);
});

test('production graph action events include their synchronous depth boundary', async () => {
  const graph = { n: 0, q: [] as object[], w: undefined as unknown };
  const original = Object.getOwnPropertyDescriptors(graph);
  const { read } = await install(graph);
  const first = read('a');
  graph.n++;
  graph.q.push({ name: 'view' });
  graph.n--;

  const events = read('a', first.sequence).events;
  expect(events).toMatchObject([
    { kind: 'action', depth: 0, endSeq: 2 },
    { kind: 'reaction', depth: 1 },
  ]);
  window.dispatchEvent(new Event('pagehide'));
  expect(Object.getOwnPropertyDescriptors(graph)).toEqual(original);
});

test('a repeated write after an empty action has no owner', () => {
  const graph = { n: 0, q: [] as object[], w: undefined as unknown };
  const activity = watchGraph(graph)!;
  activity.recording = true;
  const atom = { [Symbol.for('@xmob/4/a')]: 2, version: 0 };

  graph.n++;
  graph.w = atom;
  graph.n--;
  graph.n++;
  graph.n--;
  atom.version++;
  void graph.w;

  expect(activity.events).toMatchObject([
    { kind: 'action', seq: 1, endSeq: 2 },
    { kind: 'write', seq: 2, parentSeq: 1 },
    { kind: 'action', seq: 3, endSeq: 3 },
    { kind: 'write', seq: 4, depth: 0 },
  ]);
  expect(activity.events.at(-1)?.parentSeq).toBeUndefined();
  activity.dispose();
});

test('a new action takes ownership of a repeated write to the same atom', () => {
  const graph = { n: 0, q: [] as object[], w: undefined as unknown };
  const activity = watchGraph(graph)!;
  activity.recording = true;
  const atom = { [Symbol.for('@xmob/4/a')]: 2, version: 0 };

  graph.n++;
  graph.w = atom;
  graph.n--;
  graph.n++;
  atom.version++;
  void graph.w;
  graph.n--;

  const events = activity.events;
  const actions = events.filter((event) => event.kind === 'action');
  const repeatedWrite = events.find(
    (event) => event.kind === 'write' && event.seq > actions[1].seq,
  );
  expect(repeatedWrite?.parentSeq).toBe(actions[1].seq);
  activity.dispose();
});

test('development registry action events include their synchronous depth boundary', async () => {
  const graph = { n: 0, q: [] as object[], w: undefined as unknown };
  const registry = createDevTools(graph as Parameters<typeof createDevTools>[0]);
  Object.assign(graph, { devtools: registry });
  const { read } = await install(graph);
  const first = read('a');
  registry.trace('action', 'outer');
  graph.n++;
  registry.trace('write', 'field');
  graph.n--;

  expect(read('a', first.sequence).events).toMatchObject([
    { kind: 'action', depth: 0, endSeq: 2 },
    { kind: 'write', depth: 1 },
  ]);
  window.dispatchEvent(new Event('pagehide'));
  expect(Object.getOwnPropertyDescriptor(graph, 'n')?.value).toBe(0);
});

test('a failed trace cannot interrupt the last write or batch cleanup', () => {
  const graph = { n: 0, q: [], w: undefined as unknown };
  const recorder = watchGraph(graph)!;
  recorder.recording = true;
  const atom = { [Symbol.for('@xmob/5/a')]: 2, version: 1 };
  graph.w = atom;
  const events = recorder.events;
  // Simulate a page where appending to the trace fails.
  const push = vi.spyOn(events, 'push').mockImplementationOnce(() => {
    throw new Error('Cannot append to the log');
  });
  try {
    atom.version++;
    void graph.w;
    graph.w = undefined;
    expect(graph.w).toBeUndefined();
    graph.n++;
    expect(events.map((event) => event.seq)).toEqual([1, 2]);
  } finally {
    push.mockRestore();
    recorder.dispose();
  }
});

test('v4 bundles that read w before checking subscriber count skip unobserved writes', async () => {
  const graph = { n: 0, q: [], w: undefined as unknown };
  const { read } = await install(graph);
  const start = read('a');
  const atom = {
    [Symbol.for('@xmob/4/a')]: 2,
    version: 0,
    observers: new Set([{}]),
  };
  // Match Atom.reportChanged in @xmob/core 0.1.7 and 0.1.8.
  function change() {
    atom.version++;
    if (graph.w !== atom && atom.observers.size) graph.w = atom;
  }
  graph.n++;
  change();
  atom.observers.clear();
  change();
  graph.n--;
  graph.w = undefined;
  expect(read('a', start.sequence).events.map((event) => event.kind)).toEqual([
    'action',
    'write',
  ]);
});

test('only participating panels receive changes from their own opt-in period', async () => {
  const graph = { n: 0, q: [], r: undefined };
  const registry = createDevTools(graph);
  const { read, close } = await install({ ...graph, devtools: registry });
  const send = Reflect.get(globalThis, bridge) as (request: Request) => Snapshot;
  const inspect = (token: string, enabled: boolean) =>
    send({ token, task: { ...task, after: 0, captureChanges: enabled } });
  inspect('a', true);
  read('b');
  expect(registry.captureChanges).toBe(true);
  const write = () => {
    registry.trace('write', 'payload');
    registry.events.at(-1)!.change = { before: '1', after: '2' };
  };
  write();
  expect(inspect('b', false).events[0].change).toBeUndefined();
  expect(inspect('b', true).events[0].change).toBeUndefined();
  expect(inspect('a', true).events[0].change).toBeDefined();
  write();
  expect(inspect('b', true).events[1].change).toBeDefined();
  close('a');
  inspect('b', false);
  expect(registry.captureChanges).toBe(false);
});

test('registry replacement changes recorder identity even at the same sequence', async () => {
  const graph = { n: 0, q: [] as object[], w: undefined as unknown };
  const create = () => createDevTools(graph as Parameters<typeof createDevTools>[0]);
  const target = Object.assign(graph, { devtools: create() });
  const { read } = await install(target);
  const session = read('a').recorderSession;
  expect(session).toEqual(expect.any(String));
  expect(read('b').recorderSession).toBe(session);
  target.devtools = create();
  const next = read('a');
  expect(next.recorderSession).toEqual(expect.any(String));
  expect(next.recorderSession).not.toBe(session);
  expect(next.graphSession).toBeUndefined();
  target.devtools.trace('action', 'auto', undefined, undefined, undefined, {
    transactionOnly: true,
  });
  graph.n++;
  target.devtools.trace('write', 'standalone');
  graph.n--;
  const events = read('a', 0).events;
  expect(events[0].endSeq).toBe(events[0].seq);
  expect(events[1].parentSeq).toBeUndefined();
});

test('v4 boxes are read on demand per panel, and a replaced recorder cannot resolve an old watch', async () => {
  const graph = { n: 0, q: [], r: undefined };
  const target = { ...graph, devtools: createDevTools(graph) };
  const { read } = await install(target);
  const send = Reflect.get(globalThis, bridge) as (request: Request) => Snapshot;
  const first = read('a');
  read('b');
  const get = vi.fn(() => 42);
  const box = {
    [Symbol.for('@xmob/4/a')]: 2,
    get,
    version: 3,
    observers: new Set([{ name: 'Header' }]),
  };
  const store = { [Symbol.for('@xmob/4/m')]: new Map([['count', box]]) };
  target.devtools.stores.set(2, { name: 'Counter', ref: new WeakRef(store) });
  target.devtools.trace('write', 'Observable', box);
  const write = read('a', 0).events[0];
  expect(get).not.toHaveBeenCalled();
  const path = observablePath(first.recorderSession!, write.observableId!);
  const inspect = () => send({ token: 'a', task: { ...task, observable: path } });
  expect(inspect().observable).toMatchObject({
    name: 'Counter #2.count',
    row: { value: '42' },
    readers: ['Header'],
  });
  expect(read('b', 0).observable).toBeUndefined();
  expect(get).toHaveBeenCalledTimes(1);
  expect(send({ token: 'a', task: { ...task, watches: [path] } }).pins).toMatchObject([
    { id: path, value: '42' },
  ]);
  target.devtools = createDevTools(graph);
  read('a');
  target.devtools.trace('write', 'Observable', box);
  expect(inspect().observable?.row).toBeUndefined();
  expect(get).toHaveBeenCalledTimes(2);
});

test('a collection signal lists readers without executing a get accessor', async () => {
  const graph = { n: 0, q: [], r: undefined };
  const registry = createDevTools(graph);
  const { read } = await install({ ...graph, devtools: registry });
  const first = read('a');
  const get = vi.fn();
  const atom = Object.defineProperty(
    { [Symbol.for('@xmob/5/a')]: 1, version: 1, h: new Map([[{ name: 'List' }, {}]]) },
    'get',
    { get },
  );
  registry.trace('write', 'Observable', atom);
  const path = observablePath(first.recorderSession!, read('a', 0).events[0].observableId!);
  const send = Reflect.get(globalThis, bridge) as (request: Request) => Snapshot;
  const info = send({ token: 'a', task: { ...task, observable: path } }).observable;
  expect(info?.readers).toEqual(['List']);
  expect(info?.row).toBeUndefined();
  expect(get).not.toHaveBeenCalled();
});

test('legacy stack capture isolates and restores the active reader and bounds automatic methods', async () => {
  const reader = {};
  const graph = { n: 0, q: [], r: undefined };
  const registry = createDevTools(graph);
  registry.traceDetails = false;
  const target = { ...graph, r: reader, devtools: registry };
  const { read } = await install(target);
  read('a');
  const original = Object.getOwnPropertyDescriptor(Error, 'prepareStackTrace');
  const seen: unknown[] = [];
  try {
    Object.defineProperty(Error, 'prepareStackTrace', {
      configurable: true,
      value: () => {
        seen.push(target.r);
        throw Error('stack unavailable');
      },
    });
    registry.trace('action', 'read');
  } finally {
    if (original) Object.defineProperty(Error, 'prepareStackTrace', original);
    else Reflect.deleteProperty(Error, 'prepareStackTrace');
  }
  expect(seen[0]).toBeUndefined();
  expect(seen.length).toBeGreaterThan(0);
  expect(target.r).toBe(reader);
  target.n++;
  registry.trace('write', 'value');
  target.n--;
  expect(registry.events[0].endSeq).toBe(registry.events[0].seq);
  expect(registry.events[1].parentSeq).toBeUndefined();
});
