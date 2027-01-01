import type { DevEvent, DevRegistry } from '../../core/src/devtools-protocol.js';

export const actionDepthGetter = Symbol.for('@xmob/chrome-extension/action-depth');

type TraceMethod = (...args: any[]) => unknown;
type TraceableRegistry = DevRegistry & { trace?: TraceMethod };

// Add stack frames on older runtimes and execution bounds on every development runtime.
export function watchTrace(registry: DevRegistry, graph: object) {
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
  const legacyIds = new WeakMap<object, number>();
  let legacyId = 0;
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
        stack = new Error().stack;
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
          pendingAction = event;
          queueMicrotask(() => {
            if (pendingAction === event) discardPendingAction();
          });
        } else {
          discardPendingAction();
        }
        // Older registries pass the atom as a trace argument but lack stable IDs.
        const atom = args[2];
        if (event.kind === 'write' && !event.observableId && atom && typeof atom === 'object') {
          if (!legacyIds.has(atom)) legacyIds.set(atom, ++legacyId);
          event.observableId = legacyIds.get(atom);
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
