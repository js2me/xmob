import type { DevRegistry } from '../../core/src/devtools-protocol.js';
import type { Row } from './protocol.js';

const fieldsKey = Symbol.for('@xmob/5/m');
const atomKey = Symbol.for('@xmob/5/a');
const oldFieldsKey = Symbol.for('@xmob/4/m');
const oldAtomKey = Symbol.for('@xmob/4/a');
const hidden = new Set([
  fieldsKey,
  atomKey,
  oldFieldsKey,
  oldAtomKey,
  Symbol.for('@xmob/5/di'),
  Symbol.for('@xmob/4/di'),
]);
const base = new Set<unknown>([
  Object.prototype,
  Function.prototype,
  Array.prototype,
  Map.prototype,
  Set.prototype,
  Date.prototype,
  RegExp.prototype,
  Promise.prototype,
]);
const unsafe = new Set(['__proto__', 'prototype', 'constructor']);

interface Reader {
  name: string;
  o?: Atom;
}

export interface Atom {
  version: number;
  // Protocol 5 indexes dependency links by reader. Protocol 4 used a set.
  h?: Map<Reader, unknown>;
  observers?: Set<Reader>;
  get(): unknown;
  set(value: unknown): void;
}

export interface Member {
  key: PropertyKey;
  collectionKey?: unknown;
  name: string;
  kind: Row['kind'];
  value?: unknown;
  atom?: Atom;
  owner?: string;
  get?: () => unknown;
  write?: (value: unknown) => void;
  invoke?: (args: unknown[]) => unknown;
}

export const isObject = (value: unknown): value is object =>
  typeof value === 'object' && value !== null;

export function errorText(error: unknown): string {
  try {
    return (error instanceof Error ? error.message : String(error)).slice(0, 500);
  } catch {
    return 'The page threw an unreadable value';
  }
}

function data(target: object, key: PropertyKey) {
  return Object.getOwnPropertyDescriptor(target, key)?.value;
}

export function atomKind(target: object) {
  return data(target, atomKey) ?? data(target, oldAtomKey);
}
export function metadata(target: object) {
  return data(target, fieldsKey) ?? data(target, oldFieldsKey);
}

function prototypeName(prototype: object | null): string {
  const ctor = prototype && data(prototype, 'constructor');
  const name = typeof ctor === 'function' && data(ctor, 'name');
  return (typeof name === 'string' && name) || 'Object';
}

export function objectName(value: object) {
  return prototypeName(Object.getPrototypeOf(value));
}

export function preview(value: unknown, size = 240): string {
  try {
    if (value === null) return 'null';
    if (typeof value === 'string') {
      return JSON.stringify(value.length > size ? value.slice(0, size) + '…' : value);
    }
    if (typeof value === 'function') return 'ƒ ' + (data(value, 'name') || 'anonymous') + '()';
    if (typeof value === 'bigint') return String(value) + 'n';
    if (!isObject(value)) return String(value);
    if (value instanceof Date) return Date.prototype.toISOString.call(value);
    if (value instanceof Map || value instanceof Set) {
      const proto = value instanceof Map ? Map.prototype : Set.prototype;
      const count = Object.getOwnPropertyDescriptor(proto, 'size')!.get!.call(value);
      return (value instanceof Map ? 'Map' : 'Set') + '(' + count + ')';
    }
    if (Array.isArray(value)) return 'Array(' + data(value, 'length') + ')';
    if (value instanceof RegExp) return 'RegExp';
    if (atomKind(value) === 2) return 'ObservableBox';
    if (atomKind(value) === 3) return 'Computed';
    return objectName(value);
  } catch {
    return '[unavailable]';
  }
}

export function tokenName(token: unknown) {
  if (typeof token === 'function') return data(token, 'name') || 'Anonymous';
  if (isObject(token)) return data(token, 'description') || objectName(token);
  return String(token);
}

function boxed(atom: Atom) {
  return {
    atom,
    kind: 'observable' as const,
    value: atom.get(),
    write: (value: unknown) => atom.set(value),
  };
}

function describe(
  target: object,
  key: PropertyKey,
  desc: PropertyDescriptor,
  atom?: Atom,
  registry?: DevRegistry,
): Member {
  const name = String(key);
  const info = { name, key };
  // Read xmob boxes directly; other accessors/computed values require explicit inspection.
  let value = desc.value;
  if (atom && atomKind(atom) === 2 && (desc.get || desc.set)) {
    const box = boxed(atom);
    if (typeof box.value !== 'function' || !registry?.methods.has(box.value))
      return { ...info, ...box };
    value = box.value;
  } else if (desc.get || desc.set) {
    return {
      ...info,
      kind: atom && atomKind(atom) === 3 ? 'computed' : 'getter',
      atom,
      get: desc.get && (() => desc.get!.call(target)),
    };
  }
  if (typeof value === 'function') {
    return {
      ...info,
      atom,
      value,
      kind: registry?.methods.get(value) ?? 'method',
      invoke: (args) => Reflect.apply(value, target, args),
    };
  }
  const writable = desc.writable && !unsafe.has(name) && Object.hasOwn(target, key);
  return {
    ...info,
    value,
    kind: 'value',
    write: writable
      ? (v) => {
          if (!Reflect.set(target, key, v)) throw new Error('This field is read-only');
        }
      : undefined,
  };
}

export function* members(target: object, registry?: DevRegistry): Generator<Member> {
  if (target instanceof Map) {
    for (const [key, value] of Map.prototype.entries.call(target)) {
      const name = preview(key, 60);
      yield { key: name, collectionKey: key, name, kind: 'value', value };
    }
    return;
  }
  if (target instanceof Set) {
    let index = 0;
    for (const value of Set.prototype.values.call(target))
      yield { key: index, collectionKey: value, name: String(index++), kind: 'value', value };
    return;
  }
  const kind = atomKind(target);
  if (kind === 2 || kind === 3) {
    const atom = target as Atom;
    yield kind === 2
      ? { key: 'value', name: 'value', ...boxed(atom) }
      : { key: 'value', name: 'value', atom, kind: 'computed', get: atom.get };
    return;
  }
  if (Array.isArray(target)) {
    const length = data(target, 'length');
    for (let i = 0; i < length; i++) {
      const desc = Object.getOwnPropertyDescriptor(target, i);
      yield desc
        ? describe(target, i, desc)
        : { key: i, name: String(i), kind: 'value', value: '<empty>' };
    }
    return;
  }
  const fields = metadata(target);
  const seen = new Set<PropertyKey>();
  let proto: object | null = target;
  // Bound traversal of potentially synthetic prototype chains.
  for (let level = 0; proto && !base.has(proto) && level < 32; level++) {
    for (const key of Reflect.ownKeys(proto)) {
      if (
        key === 'constructor' ||
        seen.has(key) ||
        (typeof key === 'symbol' && hidden.has(key))
      )
        continue;
      seen.add(key);
      try {
        const desc = Object.getOwnPropertyDescriptor(proto, key);
        if (!desc) continue;
        const atom = fields instanceof Map ? Map.prototype.get.call(fields, key) : undefined;
        const item = describe(target, key, desc, atom, registry);
        if (level) item.owner = prototypeName(proto);
        yield item;
      } catch (error) {
        yield { key, name: String(key), kind: 'error', value: errorText(error) };
      }
    }
    proto = Object.getPrototypeOf(proto);
  }
}

// Search metadata without getters.
export function hasMember(target: object, query: string) {
  try {
    let proto: object | null = target;
    for (let depth = 0; proto && !base.has(proto) && depth < 32; depth++) {
      for (const key of Reflect.ownKeys(proto)) {
        if (
          key !== 'constructor' &&
          !(typeof key === 'symbol' && hidden.has(key)) &&
          String(key).toLowerCase().includes(query)
        )
          return true;
      }
      proto = Object.getPrototypeOf(proto);
    }
  } catch {
    /* Revoked proxies are still listed by their model name. */
  }
  return false;
}

export function hint(props: object) {
  const fields = metadata(props);
  for (const key of ['name', 'title', 'label', 'file', 'id', 'path']) {
    const atom = fields instanceof Map && Map.prototype.get.call(fields, key);
    if (!atom || atomKind(atom) !== 2) continue;
    const value = atom.get();
    if (typeof value === 'string' || typeof value === 'number')
      return String(value).slice(0, 80);
  }
  return '';
}

// Use a bounded snapshot to avoid serializer-triggered getters, toJSON and cycles.
export function copyValue(value: unknown): string {
  let remaining = 2000;
  const seen = new WeakSet<object>();
  function visit(item: unknown, depth: number): unknown {
    if (--remaining < 0) throw new Error('Snapshot too large. Copy a smaller branch.');
    if (!isObject(item)) {
      if (
        (typeof item === 'number' && Number.isFinite(item)) ||
        typeof item === 'string' ||
        typeof item === 'boolean' ||
        item === null
      )
        return item;
      return preview(item);
    }
    if (seen.has(item)) return '[Circular]';
    if (depth >= 10 || item instanceof Date) return preview(item);
    seen.add(item);
    const result: Record<string, unknown> | unknown[] =
      Array.isArray(item) || item instanceof Set || item instanceof Map
        ? []
        : Object.create(null);
    for (const entry of members(item)) {
      if (entry.get || entry.invoke) continue;
      const next = visit(entry.value, depth + 1);
      if (Array.isArray(result))
        result.push(item instanceof Map ? [visit(entry.collectionKey, depth + 1), next] : next);
      else result[entry.name] = next;
    }
    seen.delete(item);
    return result;
  }
  const text = typeof value === 'string' ? value : JSON.stringify(visit(value, 0), null, 2);
  if (text.length > 100000) throw new Error('Snapshot too large. Copy a smaller branch.');
  return text;
}
