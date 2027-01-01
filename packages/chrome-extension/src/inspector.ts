/// <reference lib="es2023.collection" />
import type { DevModel, DevRegistry } from '../../core/src/devtools-protocol.js';
import type { GraphActivity } from './graph-activity.js';
import { actionDepthGetter, findObservable } from './trace-recorder.js';
import { bridgeKey, observableRoot, type ObservableInfo } from './protocol.js';
import type {
  ComponentInfo,
  Operation,
  Read,
  Result,
  Row,
  Section,
  Snapshot,
} from './protocol.js';
import {
  atomKind,
  metadata,
  copyValue,
  errorText,
  hasMember,
  hint,
  isObject,
  members,
  preview,
  tokenName,
  type Atom,
  type Member,
} from './values.js';

export function findGraph() {
  for (const key of ['@xmob/5', '@xmob/4', '@xmob/3', '@xmob/2', '@xmob']) {
    const graph = Object.getOwnPropertyDescriptor(globalThis, Symbol.for(key))?.value;
    if (isObject(graph)) return { key, graph };
  }
}

export function getRegistry(graph: object): DevRegistry | undefined {
  const registry = Object.getOwnPropertyDescriptor(graph, 'devtools')?.value;
  if (
    registry?.version === 1 &&
    registry.models instanceof Map &&
    Array.isArray(registry.events)
  )
    return registry;
}

const labels: Record<string, string> = {
  q: 'pendingReactions',
  n: 'actions',
  p: 'capturing',
  r: 'active',
  s: 'context',
  t: 'batch',
  w: 'lastWrite',
  l: 'lastSet',
};

function* globals(key: string, graph: object, activity?: GraphActivity) {
  const compact = key === '@xmob/5' || key === '@xmob/4' || key === '@xmob/3';
  const keys = new Set([
    ...Object.keys(graph),
    ...(compact ? ['r', 'p', 's', 't'] : []),
    'enforceActions',
  ]);
  for (const field of keys) {
    if (field === 'devtools') continue;
    const name = compact && Object.hasOwn(labels, field) ? labels[field] : field;
    const descriptor = Object.getOwnPropertyDescriptor(graph, field);
    const value = activity
      ? activity.value(descriptor)
      : descriptor?.get && Object.hasOwn(descriptor.get, actionDepthGetter)
        ? descriptor.get.call(graph)
        : descriptor?.value;
    yield {
      key: field,
      name,
      value: field === 'enforceActions' ? (value ?? 'never') : value,
      kind: 'value' as const,
      owner: name === field ? undefined : field,
    };
  }
}

function* providers(entry: DevModel, registry: DevRegistry): Generator<Member> {
  let scope: { readonly parent?: object } | undefined = entry.owner;
  // Inspect registered providers without resolving them.
  for (let level = 0; scope && level < 64; level++, scope = scope.parent) {
    const bindings = registry.providers.get(scope);
    if (!bindings) continue;
    const id = registry.owners.get(scope);
    const owner = level === 0 ? 'local' : id ? '#' + id : scope.parent ? 'parent' : 'root';
    let i = 0;
    for (const [token, binding] of bindings) {
      if (binding.value === entry.model) continue;
      yield {
        key: level + '-' + i++,
        name: tokenName(token),
        owner,
        kind: 'provider',
        value: Object.hasOwn(binding, 'value') ? binding.value : 'Not instantiated',
      };
    }
  }
}

function* stores(registry: DevRegistry): Generator<Member> {
  for (const [key, store] of registry.stores) {
    const value = store.ref.deref();
    if (!value) continue;
    yield { key, name: store.name || preview(value), value, kind: 'value', owner: '#' + key };
  }
}

function* services(registry: DevRegistry): Generator<Member> {
  for (const [root, ref] of registry.roots) {
    const scope = ref.deref();
    if (!scope || scope.destroyed || registry.owners.has(scope)) continue;
    const bindings = registry.providers.get(scope);
    if (!bindings) continue;
    let index = 0;
    for (const [token, binding] of bindings) {
      yield {
        key: root + '-' + index++,
        name: tokenName(token),
        kind: 'provider',
        owner: 'Root #' + root,
        value: Object.hasOwn(binding, 'value') ? binding.value : 'Not instantiated',
      };
    }
  }
}

function componentInfo(entry: DevModel, registry: DevRegistry, term?: string): ComponentInfo {
  let current: { readonly parent?: object } | undefined = entry.owner.parent;
  let parent: number | undefined;
  for (let i = 0; current && i < 64; current = current.parent, i++) {
    parent = registry.owners.get(current);
    if (parent != null) break;
  }
  const { id, name, renderer, mounted } = entry;
  return {
    id,
    name,
    renderer,
    mounted,
    parent,
    hint: hint(entry.props),
    matches: term ? hasMember(entry.model, term) || hasMember(entry.props, term) : undefined,
  };
}

// Older registries sometimes report only "Observable". Resolve by exact
// metadata identity, without evaluating fields or guessing from event timing.
function locate(atom: Atom, entries: Map<number, DevModel>, registry: DevRegistry) {
  function field(target: object, prefix: string) {
    const fields = metadata(target);
    if (!(fields instanceof Map)) return;
    for (const [key, value] of Map.prototype.entries.call(fields)) {
      if (value === atom && (typeof key === 'string' || typeof key === 'symbol'))
        return prefix + String(key);
    }
  }
  for (const [modelId, entry] of entries) {
    const prefix = entry.name + ' #' + modelId + '.';
    const name = field(entry.model, prefix) ?? field(entry.props, prefix + 'props.');
    if (name) return { name, modelId };
  }
  for (const [id, store] of registry.stores) {
    const target = store.ref.deref();
    if (!target) continue;
    const name = field(target, (store.name || preview(target)) + ' #' + id + '.');
    if (name) return { name };
  }
}

interface Handle {
  member: Member;
  row: Row;
  model?: DevModel;
}

// Follow live graph edges, including each computed tracker's output atom.
function describeLinks(atoms: Map<Atom, Row>) {
  for (const [atom, row] of atoms) {
    row.readers = [];
    for (const reader of atom.h?.keys() ?? atom.observers ?? []) {
      const derived = reader.o && atoms.get(reader.o);
      if (derived) (derived.dependencies ??= []).push(row.path ?? row.name);
      row.readers.push(derived?.path || reader.name || (reader.o ? 'Computed' : 'Reaction'));
    }
  }
}

const failure = (error: unknown): Result => ({ error: true, message: errorText(error) });
const segment = (key: PropertyKey) => String(key).replaceAll('~', '~0').replaceAll('/', '~1');

// Keep only weak identities in the registry, which outlives each inspector.
const keys = Symbol.for(bridgeKey + '/keys');
function watchKeys(registry: DevRegistry | undefined, fallback: WeakMap<WeakKey, string>) {
  if (!registry) return fallback;
  const existing = Object.getOwnPropertyDescriptor(registry, keys)?.value;
  if (existing instanceof WeakMap) return existing as WeakMap<WeakKey, string>;
  const ids = new WeakMap<WeakKey, string>();
  return Reflect.defineProperty(registry, keys, { value: ids, configurable: true })
    ? ids
    : fallback;
}

interface Call {
  id: string;
  result?: Result;
}

// Keep only data receipts for pending commands across disconnects.
const calls = Symbol.for(bridgeKey + '/calls');
function leaveCall(registry: DevRegistry, call: Call) {
  const saved: Call[] = Object.getOwnPropertyDescriptor(registry, calls)?.value ?? [];
  // Limit abandoned receipts to two extension surfaces.
  Reflect.defineProperty(registry, calls, {
    value: [call, ...saved].slice(0, 2),
    configurable: true,
  });
}

function takeCall(registry: DevRegistry | undefined, id: string) {
  if (!registry) return;
  const saved: Call[] | undefined = Object.getOwnPropertyDescriptor(registry, calls)?.value;
  const index = saved?.findIndex((call) => call.id === id) ?? -1;
  if (!saved || index === -1) return;
  const [call] = saved.splice(index, 1);
  if (!saved.length) Reflect.deleteProperty(registry, calls);
  return call;
}

export class Inspector {
  private last?: { key: string; graph: object; request: Read };
  private nextIdentity = 0;
  private nextReader = 0;
  private readonly readerIds = new WeakMap<object, number>();
  private readonly session = Math.random().toString(36).slice(2);
  private evaluated = new Map<string, { source: string; value?: unknown; error?: string }>();
  private readonly localKeys = new WeakMap<WeakKey, string>();
  private call?: Call;
  private selected?: number;

  constructor(
    private readonly document: string,
    private readonly activity?: GraphActivity,
  ) {}

  dispose(resumeOn?: DevRegistry) {
    if (this.call && resumeOn) leaveCall(resumeOn, this.call);
    this.call = undefined;
    this.last = undefined;
    this.evaluated.clear();
  }

  // Check receiver and method identity after reconnect.
  private identity(key: WeakKey, registry?: DevRegistry) {
    const ids = watchKeys(registry, this.localKeys);
    let id = ids.get(key);
    if (!id) {
      id = '~o' + this.session + '-' + ++this.nextIdentity;
      ids.set(key, id);
    }
    return id;
  }

  // Watch keys rather than positions, without retaining object keys.
  private segment(member: Member, registry?: DevRegistry) {
    const collection = Object.hasOwn(member, 'collectionKey');
    const key = collection ? member.collectionKey : member.key;
    if (typeof key === 'symbol' || isObject(key) || typeof key === 'function') {
      // Use registry names for global symbols, which cannot be weak keys.
      const name = typeof key === 'symbol' ? Symbol.keyFor(key) : undefined;
      if (name !== undefined) return '~g' + segment(name);
      return this.identity(key, registry);
    }
    return collection ? '~k' + typeof key + '-' + segment(String(key)) : segment(member.key);
  }

  read(key: string, graph: object, request: Read): Snapshot {
    const snapshot = this.inspect(key, graph, request);
    const id = request.pendingCall;
    if (id && !this.call) this.call = takeCall(getRegistry(graph), id);
    if (id && this.call?.id !== id) {
      snapshot.result = {
        callId: id,
        error: true,
        message: 'The method result is no longer available.',
      };
    } else if (this.call?.result) {
      // Retain command results until acknowledged by a later poll; never repeat the command.
      if (id === this.call.id || this.last?.request.pendingCall !== this.call.id)
        snapshot.result = { ...this.call.result, callId: this.call.id };
      if (!id) this.call = undefined;
    }
    this.last = { key, graph, request: { ...request, selected: snapshot.selected } };
    return snapshot;
  }

  // Resolve commands on demand so polling does not retain models or bound functions.
  private inspect(
    key: string,
    graph: object,
    request: Read,
    target?: { id: string; handle?: Handle },
  ): Snapshot {
    const registry = getRegistry(graph);
    const connected = !!registry;
    const log = registry ?? this.activity;
    const entries = new Map<number, DevModel>();
    const components: ComponentInfo[] = [];
    if (connected) {
      for (const [id, ref] of registry.models) {
        const entry = ref.deref();
        if (entry && !entry.owner.destroyed) {
          components.push(componentInfo(entry, registry, request.search));
          entries.set(id, entry);
        }
      }
    }
    const selected = entries.get(request.selected ?? 0) ?? entries.values().next().value;
    if (selected?.id !== this.selected) {
      this.evaluated.clear();
      this.selected = selected?.id;
    }
    const visibleGetters = new Set<string>();
    const atoms = new Map<Atom, Row>();
    const open = new Set(request.expanded);
    const watch = new Set(request.watches);
    const pins: Row[] = [];
    const sections: Section[] = [];
    let remaining = 1800;
    const inspect = (
      parent: string,
      items: Iterable<Member>,
      path: Set<object>,
      model?: DevModel,
      mutable = false,
      prefix = '',
      receiver?: object,
      visible = !model || model.id === this.selected,
    ): Row[] => {
      const source = receiver ? this.identity(receiver, registry) : this.session;
      const rows: Row[] = [];
      const limit = request.limits[parent] ?? 100;
      try {
        for (const member of items) {
          if (remaining-- <= 0) {
            rows.push({
              id: parent + '/~limit',
              name: 'Snapshot limit',
              kind: 'error',
              value: 'Collapse other branches to see more',
            });
            break;
          }
          if (rows.length >= limit) {
            rows.push({ id: parent, name: 'Show more', kind: 'value', value: '', more: true });
            break;
          }
          if (model && parent === model.id + '/model' && member.value === model.props) continue;
          const { name, atom, owner } = member;
          const id = parent + '/' + this.segment(member, registry);
          const cached = member.get && visible ? this.evaluated.get(id) : undefined;
          const evaluated = cached?.source === source ? cached : undefined;
          if (evaluated) visibleGetters.add(id);
          const value = evaluated ? evaluated.value : member.value;
          const object = isObject(value);
          const circular = object && path.has(value);
          const type = value === null ? 'null' : typeof value;
          const display =
            member.get && !evaluated
              ? 'Read value'
              : (evaluated?.error ??
                (circular ? '↩ ' : '') + preview(value, open.has(id) ? 20000 : 240));
          const fullName = prefix + name;
          const row: Row = {
            id,
            name,
            path: fullName,
            value: display,
            owner,
            type,
            kind: evaluated?.error ? 'error' : member.kind,
            expandable:
              (object &&
                !circular &&
                display !== '[unavailable]' &&
                !(value instanceof Date)) ||
              (typeof value === 'string' && value.length > 240),
            editable:
              mutable &&
              !!member.write &&
              (value == null ||
                typeof value === 'boolean' ||
                (typeof value === 'string' && value.length <= 240) ||
                Number.isFinite(value)),
            callable: mutable && !!member.invoke,
            readable: !!member.get,
            evaluated: !!evaluated,
            version: atom?.version,
          };
          if (atom && visible) atoms.set(atom, row);
          if (row.editable || row.callable || row.readable) {
            row.revision =
              source +
              '/' +
              (row.callable
                ? this.identity(value as Function, registry)
                : row.editable
                  ? display
                  : '');
          }
          if (visible && target?.id === id)
            target.handle = { member: { ...member, value }, model, row };
          rows.push(row);
          if (watch.has(id)) pins.push({ ...row });
          const pinnedChild = request.watches.some((pin) => pin.startsWith(id + '/'));
          if (object && !circular && (open.has(id) || pinnedChild)) {
            if (path.size >= 14) {
              row.children = [
                {
                  id: id + '/~limit',
                  name: 'Depth limit',
                  kind: 'value',
                  value: 'Use the console for deeper inspection',
                },
              ];
            } else {
              path.add(value);
              const children = inspect(
                id,
                members(value, registry),
                path,
                model,
                mutable && value !== model?.props && !member.get,
                fullName + '.',
                value,
                visible && open.has(id),
              );
              if (open.has(id)) row.children = children;
              path.delete(value);
            }
          }
        }
      } catch (error) {
        rows.push({
          id: parent + '/~error',
          name: 'Unavailable',
          value: errorText(error),
          kind: 'error',
        });
      }
      return rows;
    };

    const runtime = inspect(
      '0/runtime',
      globals(key, graph, this.activity),
      new Set([graph]),
      undefined,
      false,
      '',
      graph,
    );
    const shared = connected ? inspect('0/stores', stores(registry), new Set()) : [];
    const roots = connected ? inspect('0/services', services(registry), new Set()) : [];
    if (connected) {
      const ids = new Set([
        this.selected,
        ...request.watches.map((pin) => Number(pin.split('/')[0])),
      ]);
      for (const id of ids) {
        const entry = entries.get(id ?? 0);
        if (!entry) continue;
        const root = inspect(
          id + '/model',
          members(entry.model, registry),
          new Set([entry.model]),
          entry,
          true,
          '',
          entry.model,
        );
        if (target?.id === id + '/model' && id === this.selected) {
          target.handle = {
            member: { kind: 'value', key: entry.id, name: entry.name, value: entry.model },
            model: entry,
            row: { id: target.id, kind: 'value', name: entry.name, value: entry.name },
          };
        }
        const props = inspect(
          id + '/props',
          members(entry.props, registry),
          new Set([entry.props]),
          entry,
          false,
          'props.',
          entry.props,
        );
        const services = inspect(
          id + '/di',
          providers(entry, registry),
          new Set(),
          entry,
          true,
        );
        if (id !== this.selected) continue;
        const method = (row: Row) => row.callable;
        const state = root.filter((row) => !method(row));
        sections.push(
          { name: 'State', rows: state },
          { name: 'Props', rows: props },
          { name: 'Methods', rows: root.filter(method) },
          { name: 'Providers', rows: services },
        );
      }
    }
    describeLinks(atoms);
    const recorderSession = registry && this.identity(registry, registry);
    const observable: ObservableInfo | undefined = request.observable
      ? { id: request.observable }
      : undefined;
    if (registry && recorderSession && (observable || watch.size)) {
      const prefix = '0/observable/' + recorderSession;
      const paths = new Set([request.observable, ...request.watches.map(observableRoot)]);
      for (const id of paths) {
        if (!id?.startsWith(prefix + '/')) continue;
        const number = Number(id.slice(prefix.length + 1));
        const atom = findObservable(registry, number);
        if (!atom) continue;
        try {
          const active = observable?.id === id ? observable : undefined;
          if (active) {
            active.version = atom.version;
            active.readers = [];
            for (const reader of atom.h?.keys() ?? atom.observers ?? []) {
              const derived = reader.o && atoms.get(reader.o);
              if (!this.readerIds.has(reader)) this.readerIds.set(reader, ++this.nextReader);
              active.readers.push(
                derived?.path ||
                  reader.name ||
                  (reader.o ? 'Computed' : 'Reaction') +
                    ' · reader ' +
                    this.readerIds.get(reader),
              );
            }
            Object.assign(active, locate(atom, entries, registry));
          }
          // Only boxes have a directly readable value. Collection signals
          // are metadata, and evaluating a computed would run app code.
          if (atomKind(atom) !== 2) continue;
          const get = Object.getOwnPropertyDescriptor(atom, 'get')?.value;
          if (typeof get !== 'function') continue;
          const [row] = inspect(
            prefix,
            [
              {
                key: number,
                name: 'Observable #' + number,
                kind: 'observable',
                value: get.call(atom),
              },
            ],
            new Set(),
            undefined,
            false,
            '',
            atom,
            !!active,
          );
          if (active && row?.id === id) active.row = row;
        } catch {
          // A revoked proxy or disposed field can disappear between polls.
        }
      }
    }
    for (const id of this.evaluated.keys())
      if (!visibleGetters.has(id)) this.evaluated.delete(id);
    return {
      document: this.document,
      connected,
      graphSession: this.activity?.session,
      recorderSession,
      observable,
      traceLinks: registry?.traceLinks === true,
      captureValuesAvailable: registry?.traceDetails === true,
      captureValuesActive: registry?.captureValues === true,
      graph: key,
      components,
      selected: this.selected,
      sections,
      runtime,
      stores: shared,
      services: roots,
      pins,
      events: log ? log.events.filter((e) => e.seq > (request.after ?? log.sequence)) : [],
      sequence: log?.sequence ?? 0,
    };
  }

  execute(task: Operation): Result {
    if (!this.last) return failure('Refresh before trying again');
    const target: { id: string; handle?: Handle } = { id: task.id };
    const { key, graph, request } = this.last;
    this.inspect(key, graph, request, target);
    const { handle } = target;
    if (!handle || handle.model?.owner.destroyed)
      return failure('This field is no longer available');
    const { member, row, model } = handle;
    if (task.revision !== undefined && task.revision !== row.revision)
      return failure('This field changed. Reopen the editor.');
    const source = row.revision?.split('/')[0] ?? this.session;
    try {
      if (task.kind === 'get' && member.get) {
        try {
          this.evaluated.set(row.id, {
            source,
            value: model ? model.run(member.get) : member.get(),
          });
          return { message: 'Read ' + row.name };
        } catch (error) {
          const result = failure(error);
          this.evaluated.set(row.id, { source, error: result.message });
          return result;
        }
      }
      if (member.get && !row.evaluated) return failure('Read this value first');
      if (task.kind === 'copy')
        return { message: 'Copied ' + row.name, copy: copyValue(member.value) };
      if (task.kind === 'console') {
        let index = 1;
        while (Object.hasOwn(globalThis, '$xmob' + index)) index++;
        const name = '$xmob' + index;
        Object.defineProperty(globalThis, name, {
          value: member.value,
          configurable: true,
          writable: true,
        });
        return { message: 'Saved as ' + name + ' in the page console' };
      }
      if (task.kind === 'set' && model && row.editable && member.write) {
        const value = JSON.parse(task.input || 'null');
        model.run(() => member.write!(value));
        return { message: 'Updated ' + member.name };
      }
      if (task.kind === 'call' && model && row.callable && member.invoke) {
        const args = JSON.parse('[' + (task.input ?? '') + ']');
        this.call = undefined;
        const value = model.run(() => member.invoke!(args));
        const label = member.name + '() → ';
        if (value instanceof Promise) {
          const call: Call = { id: this.session + '-' + ++this.nextIdentity };
          this.call = call;
          value.then(
            (result) => {
              call.result = { message: label + preview(result) };
            },
            (error) => {
              call.result = failure(error);
            },
          );
          return { pending: true, callId: call.id, message: member.name + '() pending' };
        }
        return { message: label + preview(value) };
      }
      return failure('This operation is not available for this field');
    } catch (error) {
      return failure(error);
    }
  }
}
