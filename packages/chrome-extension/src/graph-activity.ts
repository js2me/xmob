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
  let repeat: DevEvent | undefined;
  const events: DevEvent[] = [];
  let sequence = 0;
  const atomKey = Symbol.for('@xmob/4/a');
  const activity = {
    session: Math.random().toString(36).slice(2),
    recording: false,
    get events() {
      flush();
      return events;
    },
    get sequence() {
      flush();
      return sequence;
    },
    // Runtime reads data descriptors only. Never invoke a foreign getter.
    value(field?: PropertyDescriptor) {
      if (field?.get === getDepth) return depth;
      if (field?.get === getLast) return last;
      return field?.value;
    },
    dispose() {
      activity.recording = false;
      repeat = undefined;
      events.length = 0;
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

  function append(event: DevEvent) {
    try {
      if (events.length >= 256) events.splice(0, 64);
      events.push(event);
      sequence = event.seq;
    } catch {
      // Flushing a repeated write must never interrupt the app's batch cleanup.
    }
  }

  function flush() {
    if (repeat) append(repeat);
    repeat = undefined;
  }

  function record(kind: DevEvent['kind'], label: string, tentative = false) {
    if (!activity.recording) return;
    flush();
    const event = {
      seq: sequence + 1,
      at: Date.now(),
      kind,
      label,
      depth,
      pending: queue.length,
    };
    if (tentative) repeat = event;
    else append(event);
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

  function observeWrite(tentative = false) {
    if (!last || !activity.recording) return;
    try {
      if (!descriptor(last, atomKey)?.value) return;
      const next = descriptor(last, 'version')?.value;
      if (typeof next === 'number' && next !== version) {
        version = next;
        // Older v4 bundles read w even when the last observer has left.
        // They store observers in a data property. Do not invoke a getter.
        if (tentative) {
          const observers = descriptor(last, 'observers')?.value;
          if (
            observers instanceof Set &&
            descriptor(Set.prototype, 'size')?.get?.call(observers) === 0
          )
            return;
        }
        record('write', 'Observable #' + id(last), tentative);
      }
    } catch {
      // A proxy can refuse reflection. Never interrupt a write.
    }
  }

  function getLast() {
    // reportChanged reads w for a subscribed atom. A changed version on the
    // previous atom can also come from a write after its last reader left.
    flush();
    observeWrite(true);
    return last;
  }

  function setLast(next: unknown) {
    // A different atom immediately replaces w. Only a read without that
    // assignment confirms a repeated write. Clearing w ends the batch.
    if (next) repeat = undefined;
    else flush();
    last = next;
    version = undefined;
    observeWrite();
  }

  function push(this: unknown[], ...items: unknown[]) {
    const length = Array.prototype.push.apply(this, items);
    if (activity.recording && this === queue) {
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
