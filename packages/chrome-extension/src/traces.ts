import type { DevEvent } from './protocol.js';

export type Trace = { root: DevEvent; items: TraceItem[] };
export type TraceItem = DevEvent | Trace;

export function buildTraces(events: DevEvent[]) {
  const traces: Trace[] = [];
  const ungrouped: DevEvent[] = [];
  const stack: Trace[] = [];
  const bySequence = new Map<number, Trace>();
  for (const event of [...events].sort((a, b) => a.seq - b.seq)) {
    // A notification may run in a different batch. The separate causal
    // index attaches it to every originating write, never to a nearby action.
    if (event.kind === 'reaction' && event.causes) {
      ungrouped.push(event);
      continue;
    }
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
      if (event.kind !== 'flow') {
        ungrouped.push(event);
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

export type OperationTrace = {
  root: DevEvent;
  events: DevEvent[];
  writes: DevEvent[];
  reactions: DevEvent[];
};

// A reaction can be outside the action's execution boundary and have several
// causes. Keep the original event sequence intact and index the links separately.
export function indexTraces(events: DevEvent[]) {
  const { traces } = buildTraces(events);
  const owners = new Map<number, OperationTrace[]>();
  const bySeq = new Map(events.map((event) => [event.seq, event]));
  const operations = traces.reverse().map((trace) => {
    const items = [trace.root, ...traceEvents(trace)];
    const op: OperationTrace = {
      root: trace.root,
      events: items,
      writes: items.filter((e) => e.kind === 'write'),
      reactions: [],
    };
    for (const item of items) owners.set(item.seq, [op]);
    return op;
  });
  for (const event of events) {
    if (event.kind !== 'reaction') continue;
    const linked = new Set(owners.get(event.seq));
    for (const cause of event.causes ?? []) {
      if (bySeq.get(cause.write)?.kind !== 'write') continue;
      for (const op of owners.get(cause.write) ?? []) linked.add(op);
    }
    if (event.notificationSeq) {
      for (const op of owners.get(event.notificationSeq) ?? []) linked.add(op);
    }
    if (!linked.size) continue;
    for (const op of linked) if (!op.events.includes(event)) op.events.push(event);
    owners.set(event.seq, [...linked]);
  }
  for (const op of operations) {
    const reactions = new Map<number, DevEvent>();
    for (const e of op.events) {
      if (e.kind === 'reaction') reactions.set(e.notificationSeq ?? e.seq, e);
    }
    op.reactions = [...reactions.values()];
  }
  return { operations, owners, bySeq, unlinked: events.filter((e) => !owners.has(e.seq)) };
}
export type TraceIndex = ReturnType<typeof indexTraces>;

export function modelKey(e: DevEvent) {
  if (e.modelId) return 'model:' + e.modelId;
  if (e.storeId) return 'store:' + e.storeId;
  return e.modelName ?? '';
}
export function ownerLabel(e: DevEvent) {
  const id = e.modelId ?? e.storeId;
  return e.modelName ? e.modelName + (id ? ' #' + id : '') : '';
}
export function eventLabel(e: DevEvent) {
  const id = e.reactionId ?? (e.label === 'Observable' ? e.observableId : undefined);
  return e.label + (id ? ' #' + id : '');
}
export function qualified(e: DevEvent) {
  return (e.modelName ? e.modelName + '.' : '') + eventLabel(e);
}

export function matchesEvent(e: DevEvent, query: string) {
  return (
    !query ||
    [
      qualified(e),
      ownerLabel(e),
      e.kind,
      e.phase,
      e.args,
      e.stack,
      e.change?.before,
      e.change?.after,
      e.causes?.flatMap((c) => c.via ?? []).join(' '),
      '#' + e.seq,
    ]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  );
}

export function summary(op: OperationTrace) {
  const w = op.writes.length;
  const r = op.reactions.length;
  return w + ' write' + (w === 1 ? '' : 's') + ' · ' + r + ' reaction' + (r === 1 ? '' : 's');
}
