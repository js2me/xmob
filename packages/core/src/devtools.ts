import { GraphKey, type Graph } from './shared.js';
import type { DevModel, DevRegistry, EventKind } from './devtools-protocol.js';
import type { Injector } from './di.js';

interface Source {
  id: number;
  name: string;
  field?: string;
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
  mount(input: ModelInput): void;
  trace(
    kind: EventKind,
    label: string | Function,
    target?: unknown,
    method?: Function,
    readers?: number,
  ): void;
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
  // A callback may escape before mount or be replaced after mount. Index the
  // wrapped value without invoking getters or subscribing the current view.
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
      // An app can use root DI services without mounting any components.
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
    events: [],
    sequence: 0,
    mount,
    trace,
  };

  function trace(
    kind: EventKind,
    label: string | Function,
    target?: unknown,
    method?: Function,
    readers?: number,
  ) {
    if (!registry.recordUntil) return;
    const at = Date.now();
    if (at >= registry.recordUntil) {
      registry.recordUntil = 0;
      return;
    }
    // Arrow handlers often run without a receiver. A shared prototype method
    // only identifies the model when it has an actual receiver.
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
    events.push({
      seq: ++registry.sequence,
      at,
      kind,
      label: field || (typeof label === 'string' ? label : kind),
      modelId: source?.id,
      modelName: source?.name,
      depth: state[GraphKey.Actions],
      pending: state[GraphKey.Queue].length,
      readers,
    });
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
    // Link existing xmob boxes and wrapped functions, without invoking getters.
    function index(target: object, prefix: string) {
      const fields = Object.getOwnPropertyDescriptor(target, Symbol.for('@xmob/4/m'))?.value;
      if (fields instanceof Map) {
        for (const [key, atom] of fields) {
          // A collection key can have a user-defined coercion hook.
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
    // The owning injector is the only strong reference to this record.
    owner.onDestroy(() => {
      trace('unmount', name, model);
      collected.unregister(entry);
      models.delete(id);
      registry.owners.delete(owner);
    });
  }
  return registry;
}
