import { createCauses } from './devtools-causes.js';
import { GraphKey, LinkKey, type Graph } from './shared.js';
import type { DevEvent, DevModel, DevRegistry, EventKind } from './devtools-protocol.js';
import type { Atom, Reaction } from './graph.js';
import type { Injector } from './di.js';

// Links are reused by the graph. Copy their committed versions before track updates them.
function inputsOf(tracker: Reaction) {
  const inputs = new Map<Atom, number>();
  for (const link of tracker.sources) inputs.set(link[LinkKey.Source], link[LinkKey.Version]);
  return inputs;
}

interface Source {
  id?: number;
  storeId?: number;
  name: string;
  field?: string;
}

interface TraceValues {
  args?: ArrayLike<unknown>;
  transactionOnly?: boolean;
}

type ModelInput = Omit<DevModel, 'id' | 'mounted' | 'owner'> & { owner: Injector };

export interface DevTools extends DevRegistry {
  derive?(tracker: Reaction, output: Atom): void;
  publish?(output: Atom): void;
  discard?(output: Atom): void;
  trackScheduled?<T>(tracker: Reaction, read: () => T): T | undefined;
  effect?(tracker: Reaction): void;
  box?(target: object, peek: () => unknown): void;
  changing?(target: object, before: unknown): void;
  callback?(box: object, value: unknown): void;
  store(target: object, name?: string): void;
  scope(
    owner: Injector,
    bindings: ReadonlyMap<unknown, { value?: unknown }>,
    deferred?: boolean,
  ): void;
  mount(input: ModelInput): void;
  trace(
    kind: EventKind,
    label: string | Function,
    target?: unknown,
    method?: Function,
    readers?: number,
    values?: TraceValues,
  ): void;
}

function fieldsOf(item: object) {
  const fields = Object.getOwnPropertyDescriptor(item, Symbol.for('@xmob/5/m'))?.value;
  return fields instanceof Map ? fields : undefined;
}

function snapshot(value: unknown, boxes: WeakMap<object, () => unknown>) {
  const seen = new WeakSet<object>();
  function visit(item: unknown, depth: number): unknown {
    if (item === null || typeof item === 'boolean') return item;
    if (typeof item === 'number') return Number.isFinite(item) ? item : '[' + item + ']';
    if (typeof item === 'string') return item.length > 180 ? item.slice(0, 180) + '…' : item;
    if (typeof item === 'undefined') return '[undefined]';
    if (typeof item === 'bigint') return String(item) + 'n';
    if (typeof item === 'symbol') return String(item);
    if (typeof item === 'function') {
      const name = Object.getOwnPropertyDescriptor(item, 'name')?.value;
      return '[Function' + (typeof name === 'string' && name ? ' ' + name : '') + ']';
    }
    if (typeof item !== 'object') return String(item);
    if (seen.has(item)) return '[Circular]';
    if (depth >= 3) return '[Object]';
    seen.add(item);
    if (Array.isArray(item)) {
      const length = Object.getOwnPropertyDescriptor(item, 'length')?.value ?? 0;
      const output: unknown[] = [];
      for (let i = 0; i < Math.min(length, 12); i++) {
        const descriptor = Object.getOwnPropertyDescriptor(item, String(i));
        output.push(
          descriptor && 'value' in descriptor ? visit(descriptor.value, depth + 1) : '[empty]',
        );
      }
      if (length > 12) output.push(`[${length - 12} more items]`);
      return output;
    }
    const prototype = Object.getPrototypeOf(item);
    if (prototype !== Object.prototype && prototype !== null) {
      const constructor =
        prototype && Object.getOwnPropertyDescriptor(prototype, 'constructor')?.value;
      const name =
        typeof constructor === 'function'
          ? Object.getOwnPropertyDescriptor(constructor, 'name')?.value
          : undefined;
      return '[' + (typeof name === 'string' && name ? name : 'Object') + ']';
    }
    const output: Record<string, unknown> = Object.create(null);
    const fields = fieldsOf(item);
    const keys = Reflect.ownKeys(item).filter((key): key is string => typeof key === 'string');
    for (const key of keys.slice(0, 12)) {
      const descriptor = Object.getOwnPropertyDescriptor(item, key);
      const peek = fields && boxes.get(Map.prototype.get.call(fields, key));
      output[key] =
        descriptor && 'value' in descriptor
          ? visit(descriptor.value, depth + 1)
          : peek
            ? visit(peek(), depth + 1)
            : '[Getter]';
    }
    if (keys.length > 12) output['…'] = `${keys.length - 12} more properties`;
    return output;
  }
  try {
    const text = JSON.stringify(visit(value, 0)) ?? '"[unavailable]"';
    return text.length > 2000 ? text.slice(0, 1999) + '…' : text;
  } catch {
    return '"[unavailable]"';
  }
}

export function createDevTools(state: Graph): DevTools {
  let nextId = 0;
  const models: DevRegistry['models'] = new Map();
  let nextStore = 0;
  const known = new WeakSet<object>();
  const stores: DevRegistry['stores'] = new Map();
  const roots: DevRegistry['roots'] = new Map();
  const released = new FinalizationRegistry<number>((id) => {
    stores.delete(id);
    roots.delete(id);
  });
  const collected = new FinalizationRegistry<number>((id) => models.delete(id));
  const sources = new WeakMap<object, Source | null>();
  // Index callbacks across mount/replacement without invoking getters or tracking reads.
  const callbacks = new WeakMap<object, Function>();
  function link(value: unknown, source: Source) {
    if (typeof value !== 'function' || !registry.methods.has(value)) return;
    const previous = sources.get(value);
    sources.set(value, previous === undefined || previous === source ? source : null);
  }
  const boxes = new WeakMap<object, () => unknown>();
  function withoutReader<T>(read: () => T): T {
    const reader = state[GraphKey.Active];
    state[GraphKey.Active] = undefined;
    try {
      return read();
    } finally {
      state[GraphKey.Active] = reader;
    }
  }
  const preview = (value: unknown) => withoutReader(() => snapshot(value, boxes));
  const changes = new WeakMap<object, string>();
  const pending = new WeakMap<Atom, () => void>();
  const links = createCauses();
  const active = () => !!registry.recordUntil && Date.now() < registry.recordUntil;
  const registry: DevTools = {
    version: 1,
    models,
    stores,
    roots,
    traceLinks: true,
    captureChanges: false,
    box(target, peek) {
      boxes.set(target, peek);
    },
    changing(target, before) {
      if (registry.captureChanges && active()) changes.set(target, preview(before));
    },
    derive(tracker, output) {
      if (!active()) return;
      const source = sources.get(output);
      const label = source?.field
        ? source.name + '.' + source.field
        : tracker.name || 'Computed';
      pending.set(
        output,
        links.derive(inputsOf(tracker), output, label + ' #' + links.identity(output)),
      );
    },
    publish(output) {
      if (active()) pending.get(output)?.();
      pending.delete(output);
    },
    discard(output) {
      pending.delete(output);
    },
    trackScheduled(tracker, read) {
      const notice = links.notifications.get(tracker);
      if (!active() || !notice) return tracker.track(read);
      const inputs = inputsOf(tracker);
      const boundary = registry.sequence;
      const next = tracker.track(read);
      // Lazy computed values may publish during track. Writes made by the
      // callback itself cannot be causes of the current invocation.
      const change = links.collect(inputs, undefined, boundary, notice.causes);
      // The original notification may already be visible to other panels.
      links.notifications.set(tracker, {
        ...notice,
        notificationSeq: notice.seq,
        partial: change.partial || notice.partial,
        causes: change.causes,
      });
      return next;
    },
    effect(tracker) {
      if (!active()) return;
      const notice = links.notifications.get(tracker);
      if (!notice) return;
      links.notifications.delete(tracker);
      const evicted = notice.seq < (registry.events[0]?.seq ?? Infinity);
      if (notice.notificationSeq || evicted) {
        append({
          ...notice,
          phase: 'effect',
          notificationSeq: notice.notificationSeq ?? notice.seq,
          partial: evicted || notice.partial,
          seq: ++registry.sequence,
          at: Date.now(),
        });
      } else notice.phase = 'effect';
    },
    callback(box, value) {
      const source = sources.get(box);
      if (source) link(value, source);
      else if (typeof value === 'function') callbacks.set(box, value);
      else callbacks.delete(box);
    },
    store(target, name) {
      if (known.has(target)) return;
      known.add(target);
      const id = ++nextStore;
      stores.set(id, { name, ref: new WeakRef(target) });
      released.register(target, id);
      try {
        const ctor = Object.getOwnPropertyDescriptor(
          Object.getPrototypeOf(target) ?? {},
          'constructor',
        )?.value;
        const className =
          typeof ctor === 'function' && Object.getOwnPropertyDescriptor(ctor, 'name')?.value;
        const source = {
          storeId: id,
          name:
            name ||
            (typeof className === 'string' && className !== 'Object' && className) ||
            'Store',
        };
        sources.set(target, source);
        index(target, source);
      } catch {
        // Proxies can reject reflection.
      }
    },
    scope(owner, bindings, deferred) {
      registry.providers.set(owner, bindings);
      // Expose root DI even when no components mount.
      if (owner.parent || deferred) return;
      const id = ++nextStore;
      roots.set(id, new WeakRef(owner));
      released.register(owner, id, owner);
      owner.onDestroy(() => {
        released.unregister(owner);
        roots.delete(id);
      });
    },
    owners: new WeakMap(),
    providers: new WeakMap(),
    methods: new WeakMap(),
    recordUntil: 0,
    resetRecording() {
      links.reset();
    },
    captureValues: false,
    traceDetails: true,
    events: [],
    sequence: 0,
    mount,
    trace,
  };

  function append(event: DevEvent) {
    const events = registry.events;
    if (events.length >= 256) events.splice(0, 64);
    events.push(event);
  }

  function trace(
    kind: EventKind,
    label: string | Function,
    target?: unknown,
    method?: Function,
    readers?: number,
    values?: TraceValues,
  ) {
    if (!registry.recordUntil) return;
    const at = Date.now();
    if (at >= registry.recordUntil) {
      registry.recordUntil = 0;
      return;
    }
    // Attribute a shared method only when the receiver identifies its model.
    const receiver = sources.get(target as object);
    const handler = method && sources.get(method);
    const source = receiver ?? handler;
    let field =
      source?.field ??
      (receiver?.id === handler?.id && receiver?.storeId === handler?.storeId
        ? handler?.field
        : undefined);
    if (!field && typeof label === 'function') {
      try {
        field = Object.getOwnPropertyDescriptor(label, 'name')?.value;
      } catch {
        /* A proxy can reject reflection. */
      }
    }
    const event: DevEvent = {
      seq: ++registry.sequence,
      at,
      kind,
      label: field || (typeof label === 'string' ? label : kind),
      modelId: source?.id,
      storeId: source?.storeId,
      modelName: source?.name,
      depth: state[GraphKey.Actions],
      pending: state[GraphKey.Queue].length,
      readers,
    };
    if (kind === 'write' && target && typeof target === 'object') {
      links.write(target as Atom, event);
      const change = changes.get(target);
      const peek = boxes.get(target);
      if (change && registry.captureChanges && peek)
        event.change = { before: change, after: preview(peek()) };
      changes.delete(target);
    }
    if (kind === 'reaction' && target && typeof target === 'object') {
      const tracker = target as Reaction;
      event.reactionId = links.identity(tracker);
      event.phase = 'notified';
      Object.assign(event, links.collect(inputsOf(tracker)));
      links.notifications.set(tracker, event);
    }
    if (registry.captureValues && values) {
      if (values.args) event.args = preview(Array.from(values.args));
    }
    if (values?.transactionOnly) event.endSeq = event.seq;
    if (kind === 'action' || kind === 'flow') {
      try {
        const stack = withoutReader(() => new Error().stack);
        if (typeof stack === 'string') event.stack = stack.slice(0, 4000);
      } catch {
        // A custom stack formatter must never prevent the call.
      }
    }
    append(event);
  }

  function index(target: object, owner: Source, prefix = '') {
    const fields = fieldsOf(target);
    if (!fields) return;
    for (const [key, atom] of fields) {
      if (typeof key !== 'string' && typeof key !== 'symbol') continue;
      const source = { ...owner, field: prefix + String(key) };
      sources.set(atom, source);
      link(callbacks.get(atom), source);
      callbacks.delete(atom);
    }
  }

  function mount(input: ModelInput) {
    const { owner } = input;
    const id = ++nextId;
    const entry = { ...input, id, mounted: Date.now() };
    registry.owners.set(owner, id);
    models.set(id, new WeakRef(entry));
    collected.register(entry, id, entry);
    const { name, model, props } = entry;
    sources.set(model, { id, name });
    try {
      index(model, { id, name });
      index(props, { id, name }, 'props.');
      for (const key of Reflect.ownKeys(model)) {
        const value = Object.getOwnPropertyDescriptor(model, key)?.value;
        link(value, { id, name, field: String(key) });
      }
    } catch {
      /* Inspection must not prevent a proxied model from mounting. */
    }
    trace('mount', name, model);
    // Retain the record only for the injector's lifetime.
    owner.onDestroy(() => {
      trace('unmount', name, model);
      collected.unregister(entry);
      models.delete(id);
      registry.owners.delete(owner);
    });
  }
  return registry;
}
