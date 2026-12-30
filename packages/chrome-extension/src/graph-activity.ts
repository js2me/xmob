import type { DevEvent } from './protocol.js';

// Production v4 bundles share these three slots across copies of core. Observe
// just this graph, never Array.prototype, store objects or application methods.
export function watchGraph(graph: object) {
  const descriptor = Object.getOwnPropertyDescriptor;
  const actions = descriptor(graph, 'n');
  const write = descriptor(graph, 'w');
  const queue = descriptor(graph, 'q')?.value;
  if (
    !actions?.configurable ||
    !actions.writable ||
    !Number.isSafeInteger(actions.value) ||
    (write
      ? !write.configurable || !write.writable
      : 'w' in graph || !Object.isExtensible(graph)) ||
    !Array.isArray(queue) ||
    Object.getPrototypeOf(queue) !== Array.prototype ||
    !Object.isExtensible(queue) ||
    Object.hasOwn(queue, 'push')
  )
    return;

  const ids = new WeakMap<object, number>();
  let nextId = 0;
  let depth: number = actions.value;
  let last = write?.value;
  let version: number | undefined;
  const atomKey = Symbol.for('@xmob/4/a');
  const activity = {
    session: Math.random().toString(36).slice(2),
    events: [] as DevEvent[],
    sequence: 0,
    recordUntil: 0,
    // Runtime reads data descriptors only. Never invoke a foreign getter.
    value(field?: PropertyDescriptor) {
      if (field?.get === getDepth) return depth;
      if (field?.get === getLast) return last;
      return field?.value;
    },
    dispose() {
      activity.recordUntil = 0;
      activity.events.length = 0;
      if (descriptor(queue, 'push')?.value === push) Reflect.deleteProperty(queue, 'push');
      const n = descriptor(graph, 'n');
      const w = descriptor(graph, 'w');
      if (n?.get === getDepth && n.set === setDepth)
        Reflect.defineProperty(graph, 'n', { ...actions, value: depth });
      if (w?.get === getLast && w.set === setLast) {
        if (!write && last === undefined) Reflect.deleteProperty(graph, 'w');
        else
          Reflect.defineProperty(graph, 'w', {
            writable: true,
            enumerable: true,
            configurable: true,
            ...write,
            value: last,
          });
      }
    },
  };

  function id(value: object) {
    if (!ids.has(value)) ids.set(value, ++nextId);
    return ids.get(value);
  }

  function record(kind: DevEvent['kind'], label: string) {
    const at = Date.now();
    if (at >= activity.recordUntil) return;
    const events = activity.events;
    if (events.length >= 256) events.splice(0, 64);
    events.push({ seq: ++activity.sequence, at, kind, label, depth, pending: queue.length });
  }

  function getDepth() {
    return depth;
  }

  function setDepth(next: number) {
    try {
      if (typeof next === 'number' && next > depth) record('action', 'runInAction');
    } catch {
      // A failed trace must not break the action or its finally block.
    }
    depth = next;
  }

  // Atom.reportChanged increments version before checking the last notified
  // atom. A second write in the same batch reads w without assigning it again.
  function observeWrite() {
    if (!last || !activity.recordUntil) return;
    try {
      if (!descriptor(last, atomKey)?.value) return;
      const next = descriptor(last, 'version')?.value;
      if (typeof next === 'number' && next !== version) {
        version = next;
        record('write', 'Observable #' + id(last));
      }
    } catch {
      // A proxy can refuse reflection. Never interrupt a write.
    }
  }

  function getLast() {
    observeWrite();
    return last;
  }

  function setLast(next: unknown) {
    last = next;
    version = undefined;
    observeWrite();
  }

  function push(this: unknown[], ...items: unknown[]) {
    const length = Array.prototype.push.apply(this, items);
    if (activity.recordUntil && this === queue) {
      for (const item of items) {
        if (typeof item !== 'object' || !item) continue;
        try {
          const name = descriptor(item, 'name')?.value;
          record(
            'reaction',
            'Queued ' +
              (typeof name === 'string' && name ? name.slice(0, 120) : 'reaction #' + id(item)),
          );
        } catch {
          // Enqueuing must succeed even when a reaction cannot be described.
        }
      }
    }
    return length;
  }

  try {
    Object.defineProperty(graph, 'n', {
      configurable: true,
      enumerable: actions.enumerable,
      get: getDepth,
      set: setDepth,
    });
    Object.defineProperty(graph, 'w', {
      configurable: true,
      enumerable: write?.enumerable ?? true,
      get: getLast,
      set: setLast,
    });
    Object.defineProperty(queue, 'push', { configurable: true, writable: true, value: push });
    return activity;
  } catch {
    activity.dispose();
    return;
  }
}

export type GraphActivity = NonNullable<ReturnType<typeof watchGraph>>;
