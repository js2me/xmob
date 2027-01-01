import type { DevEvent } from './protocol.js';

// Observe shared v4 and v5 graph slots only, never global prototypes or application methods.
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
  const actionStack: DevEvent[] = [];
  let last = write?.value;
  let version: number | undefined;
  let repeat: DevEvent | undefined;
  const events: DevEvent[] = [];
  const writeOwners = new WeakMap<object, number>();
  let sequence = 0;
  const atomKey = Symbol.for('@xmob/5/a');
  const oldAtomKey = Symbol.for('@xmob/4/a');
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
    // Read data descriptors without invoking application getters.
    value(field?: PropertyDescriptor) {
      if (field?.get === getDepth) return depth;
      if (field?.get === getLast) return last;
      return field?.value;
    },
    dispose() {
      activity.recording = false;
      repeat = undefined;
      actionStack.length = 0;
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
      // Tracing must not interrupt batch cleanup.
    }
  }

  function flush() {
    if (repeat) append(repeat);
    repeat = undefined;
  }

  function record(
    kind: DevEvent['kind'],
    label: string,
    tentative = false,
    parentSeq?: number,
    observableId?: number,
  ) {
    if (!activity.recording) return;
    flush();
    const event: DevEvent = {
      seq: sequence + 1,
      at: Date.now(),
      kind,
      label,
      depth,
      pending: queue.length,
      parentSeq,
    };
    if (observableId) event.observableId = observableId;
    if (kind === 'reaction') event.phase = 'queued';
    if (tentative) repeat = event;
    else {
      append(event);
      if (event.seq === sequence) return event;
    }
  }

  function getDepth() {
    return depth;
  }

  function setDepth(next: number) {
    try {
      if (typeof next === 'number' && next > depth) {
        const event = record('action', 'runInAction');
        if (event) actionStack.push(event);
        ownLastWrite(actionStack[actionStack.length - 1]);
      } else if (typeof next === 'number' && next < depth) {
        // Only a read of w confirms an observed repeat. A version alone can
        // also change after disposal, without a corresponding write to w.
        flush();
        while (actionStack.length && actionStack[actionStack.length - 1].depth >= next) {
          const event = actionStack.pop()!;
          event.endSeq = sequence;
        }
        ownLastWrite(actionStack[actionStack.length - 1]);
      }
    } catch {}
    depth = next;
  }

  function ownLastWrite(owner?: DevEvent) {
    if (!last || typeof last !== 'object') return;
    // Keep the owner until setLast clears the atom or a new action takes over.
    if (owner) writeOwners.set(last, owner.seq);
  }

  function observeWrite(tentative = false) {
    if (!last || !activity.recording) return;
    try {
      if (!(descriptor(last, atomKey)?.value ?? descriptor(last, oldAtomKey)?.value)) return;
      const next = descriptor(last, 'version')?.value;
      if (typeof next === 'number' && next !== version) {
        version = next;
        // Older v4 reads w without observers; inspect only the observers data property.
        if (tentative) {
          const observers = descriptor(last, 'observers')?.value;
          if (
            observers instanceof Set &&
            descriptor(Set.prototype, 'size')?.get?.call(observers) === 0
          )
            return;
        }
        const observableId = id(last);
        record(
          'write',
          'Observable #' + observableId,
          tentative,
          writeOwners.get(last),
          observableId,
        );
      }
    } catch {
      // Ignore reflection errors without interrupting writes.
    }
  }

  function getLast() {
    // A previous atom's version can change even after its last reader leaves.
    flush();
    observeWrite(true);
    return last;
  }

  function setLast(next: unknown) {
    const previous = last;
    // Reading w without replacement confirms a repeated write; clearing w ends the batch.
    if (next) repeat = undefined;
    else {
      flush();
      if (previous && typeof previous === 'object') writeOwners.delete(previous);
    }
    if (
      next &&
      typeof next === 'object' &&
      previous &&
      previous !== next &&
      typeof previous === 'object'
    )
      writeOwners.delete(previous);
    last = next;
    version = undefined;
    if (next && typeof next === 'object') {
      const owner = actionStack[actionStack.length - 1];
      if (owner && depth > owner.depth) writeOwners.set(next, owner.seq);
      else writeOwners.delete(next);
    }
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
        } catch {}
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
