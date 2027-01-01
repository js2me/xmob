import type { Atom } from './values.js';
import type { DevEvent, DevRegistry } from '../../core/src/devtools-protocol.js';

export const actionDepthGetter = Symbol.for('@xmob/chrome-extension/action-depth');

type TraceMethod = (...args: any[]) => unknown;
type TraceableRegistry = DevRegistry & { trace?: TraceMethod };

// Persist identities across panel suspension. The page owns the lifetime of
// each atom. No values or strong references to application objects are saved.
const observableKey = Symbol.for('@xmob/chrome-extension/observables');
type Observables = {
  legacy: WeakMap<object, number>;
  next: number;
  refs: Map<number, WeakRef<Atom>>;
};
function observables(registry: DevRegistry): Observables {
  const existing = Object.getOwnPropertyDescriptor(registry, observableKey)?.value;
  if (existing) return existing;
  const index = { legacy: new WeakMap(), next: 0, refs: new Map() };
  Reflect.defineProperty(registry, observableKey, { value: index, configurable: true });
  return index;
}

export function findObservable(registry: DevRegistry, id: number) {
  const { refs } = observables(registry);
  const ref = refs.get(id);
  if (!ref) return;
  refs.delete(id);
  const atom = ref.deref();
  if (atom) refs.set(id, ref);
  return atom;
}

// Add stack frames on older runtimes and execution bounds on every development runtime.
export function watchTrace(registry: DevRegistry, graph: object, key: string) {
  const compact = key === '@xmob/4' || key === '@xmob/5';
  function legacyStack() {
    if (!compact) return;
    const slot = Object.getOwnPropertyDescriptor(graph, 'r');
    if (slot ? !slot.writable : 'r' in graph) return;
    const reader = slot?.value;
    if (reader && !Reflect.set(graph, 'r', undefined)) return;
    try {
      return new Error().stack;
    } finally {
      if (reader) Reflect.set(graph, 'r', reader);
    }
  }
  const target = registry as TraceableRegistry;
  const descriptor = Object.getOwnPropertyDescriptor(target, 'trace');
  if (
    !descriptor?.configurable ||
    !descriptor.writable ||
    typeof descriptor.value !== 'function'
  )
    return;
  const original = descriptor.value as TraceMethod;
  const actionStack: DevEvent[] = [];
  const index = observables(registry);
  let pendingAction: DevEvent | undefined;
  const actions = Object.getOwnPropertyDescriptor(graph, 'n');
  let depth = actions?.value;
  function discardPendingAction() {
    if (!pendingAction) return;
    pendingAction.endSeq = pendingAction.seq;
    pendingAction = undefined;
  }
  function getDepth() {
    return depth;
  }
  Object.defineProperty(getDepth, actionDepthGetter, { value: true });
  function setDepth(next: number) {
    if (typeof next === 'number' && typeof depth === 'number' && next > depth) {
      if (pendingAction && pendingAction.depth === depth) {
        actionStack.push(pendingAction);
        pendingAction = undefined;
      } else discardPendingAction();
    } else if (typeof next === 'number' && typeof depth === 'number' && next < depth) {
      discardPendingAction();
      while (actionStack.length && actionStack[actionStack.length - 1].depth >= next) {
        const event = actionStack.pop()!;
        event.endSeq = registry.sequence;
      }
    }
    depth = next;
  }
  const traced: TraceMethod = function (this: unknown, ...args) {
    if (
      !registry.recordUntil ||
      (args[0] !== 'action' && args[0] !== 'flow' && args[0] !== 'write')
    )
      return Reflect.apply(original, this, args);
    const sequence = registry.sequence;
    const needsStack = !registry.traceDetails && (args[0] === 'action' || args[0] === 'flow');
    let stack: unknown;
    if (needsStack) {
      try {
        stack = legacyStack();
      } catch {
        // Ignore errors from application stack formatters.
      }
    }
    try {
      return Reflect.apply(original, this, args);
    } finally {
      const event = registry.events.at(-1);
      if (registry.sequence > sequence && event?.seq === registry.sequence) {
        if (event.kind === 'action' && event.endSeq === undefined) {
          discardPendingAction();
          // An older core can't distinguish automatic transaction-only methods
          // from explicit actions in a reader. Don't guess at a later depth change.
          if (
            compact &&
            args[5]?.transactionOnly === undefined &&
            Object.getOwnPropertyDescriptor(graph, 'r')?.value
          )
            event.endSeq = event.seq;
          else {
            pendingAction = event;
            queueMicrotask(() => {
              if (pendingAction === event) discardPendingAction();
            });
          }
        } else {
          discardPendingAction();
        }
        // Older registries pass the atom as a trace argument but lack stable IDs.
        const atom = args[2];
        if (event.kind === 'write' && atom && typeof atom === 'object') {
          if (!event.observableId) {
            if (!index.legacy.has(atom)) index.legacy.set(atom, ++index.next);
            event.observableId = index.legacy.get(atom)!;
          }
          const id = event.observableId;
          const ref = index.refs.get(id);
          index.refs.delete(id);
          if (index.refs.size >= 4096) index.refs.delete(index.refs.keys().next().value!);
          index.refs.set(id, ref ?? new WeakRef(atom));
        }
        if (event.kind === 'write' || event.kind === 'flow') {
          const parent = actionStack[actionStack.length - 1];
          if (parent && event.depth > parent.depth) event.parentSeq = parent.seq;
        }
        if (!event.stack && typeof stack === 'string') event.stack = stack.slice(0, 4000);
      }
    }
  };
  Object.defineProperty(target, 'trace', { ...descriptor, value: traced });
  const watchDepth =
    actions?.configurable && actions.writable && typeof actions.value === 'number';
  if (watchDepth)
    Object.defineProperty(graph, 'n', {
      configurable: true,
      enumerable: actions.enumerable,
      get: getDepth,
      set: setDepth,
    });
  return () => {
    if (Object.getOwnPropertyDescriptor(target, 'trace')?.value === traced)
      Object.defineProperty(target, 'trace', descriptor);
    if (watchDepth && Object.getOwnPropertyDescriptor(graph, 'n')?.get === getDepth)
      Object.defineProperty(graph, 'n', { ...actions, value: depth });
  };
}
