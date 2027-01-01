import { GraphKey, type Graph } from './shared.js';
import type { DevEvent, DevModel, DevRegistry, EventKind } from './devtools-protocol.js';
import type { Injector } from './di.js';

interface Source {
  id: number;
  name: string;
  field?: string;
}

interface TraceValues {
  args?: ArrayLike<unknown>;
  stack?: string;
}

interface ChangeValues {
  previous: unknown;
  next: unknown;
}

type ModelInput = Omit<DevModel, 'id' | 'mounted' | 'owner'> & { owner: Injector };

export interface DevTools extends DevRegistry {
  callback?(box: object, value: unknown): void;
  store(target: object, name?: string): void;
  scope(
    owner: Injector,
    bindings: ReadonlyMap<unknown, { value?: unknown }>,
    deferred?: boolean,
  ): void;
  recordChange(target: object, previous: unknown, next: unknown): void;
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

function snapshot(value: unknown) {
  const seen = new WeakSet<object>();
  function visit(item: unknown, depth: number): unknown {
    if (item === null || typeof item === 'boolean' || typeof item === 'number') return item;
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
    const output: Record<string, unknown> = {};
    const keys = Reflect.ownKeys(item).filter((key): key is string => typeof key === 'string');
    for (const key of keys.slice(0, 12)) {
      const descriptor = Object.getOwnPropertyDescriptor(item, key);
      output[key] =
        descriptor && 'value' in descriptor ? visit(descriptor.value, depth + 1) : '[Getter]';
    }
    if (keys.length > 12) output['…'] = `${keys.length - 12} more properties`;
    return output;
  }
  try {
    return (JSON.stringify(visit(value, 0)) ?? '"[unavailable]"').slice(0, 2000);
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
  const changes = new WeakMap<object, ChangeValues>();
  // Index callbacks across mount/replacement without invoking getters or tracking reads.
  const callbacks = new WeakMap<object, Function>();
  function link(value: unknown, source: Source) {
    if (typeof value !== 'function' || !registry.methods.has(value)) return;
    const previous = sources.get(value);
    sources.set(value, previous === undefined || previous === source ? source : null);
  }
  const registry: DevTools = {
    version: 1,
    models,
    stores,
    roots,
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
    captureValues: false,
    events: [],
    sequence: 0,
    mount,
    recordChange(target, previous, next) {
      if (registry.recordUntil && registry.captureValues)
        changes.set(target, { previous, next });
    },
    trace,
  };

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
    let field = source?.field ?? (receiver?.id === handler?.id ? handler?.field : undefined);
    if (!field && typeof label === 'function') {
      try {
        field = Object.getOwnPropertyDescriptor(label, 'name')?.value;
      } catch {
        /* A proxy can reject reflection. */
      }
    }
    const events = registry.events;
    if (events.length >= 256) events.splice(0, 64);
    const event: DevEvent = {
      seq: ++registry.sequence,
      at,
      kind,
      label: field || (typeof label === 'string' ? label : kind),
      modelId: source?.id,
      modelName: source?.name,
      depth: state[GraphKey.Actions],
      pending: state[GraphKey.Queue].length,
      readers,
    };
    if (registry.captureValues && values) {
      if (values.args) event.args = snapshot(Array.from(values.args));
    }
    if (values?.stack) event.stack = values.stack.slice(0, 4000);
    if (kind === 'write') {
      const change = changes.get(target as object);
      changes.delete(target as object);
      if (registry.captureValues && change) {
        event.previous = snapshot(change.previous);
        event.next = snapshot(change.next);
      }
    }
    events.push(event);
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
    // Index boxed values and callbacks without invoking getters.
    function index(target: object, prefix: string) {
      const fields = Object.getOwnPropertyDescriptor(target, Symbol.for('@xmob/4/m'))?.value;
      if (fields instanceof Map) {
        for (const [key, atom] of fields) {
          // Avoid coercing collection keys with user-defined hooks.
          if (typeof key !== 'string' && typeof key !== 'symbol') continue;
          const source = { id, name, field: prefix + String(key) };
          sources.set(atom, source);
          link(callbacks.get(atom), source);
          callbacks.delete(atom);
        }
      }
    }
    try {
      index(model, '');
      index(props, 'props.');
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
