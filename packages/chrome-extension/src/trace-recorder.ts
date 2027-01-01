import type { DevRegistry } from '../../core/src/devtools-protocol.js';

type TraceMethod = (...args: any[]) => unknown;
type TraceableRegistry = DevRegistry & { trace?: TraceMethod };

// Older development runtimes already expose action events but do not attach stack frames.
export function watchTrace(registry: DevRegistry) {
  if (registry.traceDetails) return;
  const target = registry as TraceableRegistry;
  const descriptor = Object.getOwnPropertyDescriptor(target, 'trace');
  if (
    !descriptor?.configurable ||
    !descriptor.writable ||
    typeof descriptor.value !== 'function'
  )
    return;
  const original = descriptor.value as TraceMethod;
  const traced: TraceMethod = function (this: unknown, ...args) {
    if (!registry.recordUntil || (args[0] !== 'action' && args[0] !== 'flow'))
      return Reflect.apply(original, this, args);
    const sequence = registry.sequence;
    const stack = new Error().stack;
    try {
      return Reflect.apply(original, this, args);
    } finally {
      const event = registry.events.at(-1);
      if (registry.sequence > sequence && event?.seq === registry.sequence && !event.stack)
        event.stack = stack?.slice(0, 4000);
    }
  };
  Object.defineProperty(target, 'trace', { ...descriptor, value: traced });
  return () => {
    if (Object.getOwnPropertyDescriptor(target, 'trace')?.value === traced)
      Object.defineProperty(target, 'trace', descriptor);
  };
}
