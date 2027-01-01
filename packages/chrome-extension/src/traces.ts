import type { DevEvent } from './protocol.js';

export type Trace = { root: DevEvent; items: TraceItem[] };
export type TraceItem = DevEvent | Trace;

export function buildTraces(events: DevEvent[]) {
  const traces: Trace[] = [];
  const ungrouped: DevEvent[] = [];
  const stack: Trace[] = [];
  const bySequence = new Map<number, Trace>();
  for (const event of [...events].sort((a, b) => a.seq - b.seq)) {
    if (event.parentSeq !== undefined) {
      const parent = bySequence.get(event.parentSeq);
      if (parent) {
        if (event.kind === 'flow') {
          const trace: Trace = { root: event, items: [] };
          parent.items.push(trace);
          bySequence.set(event.seq, trace);
        } else parent.items.push(event);
        continue;
      }
    }
    while (
      stack.length &&
      (event.seq > (stack[stack.length - 1].root.endSeq ?? -1) ||
        event.depth <= stack[stack.length - 1].root.depth)
    )
      stack.pop();

    if (event.kind === 'flow') {
      const trace: Trace = { root: event, items: [] };
      const parent = stack[stack.length - 1];
      if (parent && event.depth > parent.root.depth) parent.items.push(trace);
      else traces.push(trace);
      continue;
    }
    if (event.kind === 'action' && event.endSeq === undefined) {
      traces.push({ root: event, items: [] });
      continue;
    }
    if (event.kind === 'action') {
      const trace: Trace = { root: event, items: [] };
      const parent = stack[stack.length - 1];
      if (parent && event.depth > parent.root.depth) parent.items.push(trace);
      else traces.push(trace);
      bySequence.set(event.seq, trace);
      stack.push(trace);
      continue;
    }
    const parent = stack[stack.length - 1];
    if (parent && event.depth > parent.root.depth) parent.items.push(event);
    else ungrouped.push(event);
  }
  return { traces, ungrouped };
}

export function traceEvents(trace: Trace): DevEvent[] {
  return trace.items.flatMap((item) =>
    isTrace(item) ? [item.root, ...traceEvents(item)] : [item],
  );
}

export function isTrace(item: TraceItem): item is Trace {
  return 'root' in item;
}
