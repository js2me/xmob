import { describe, expect, test } from 'vitest';
import type { DevEvent } from '../packages/core/src/devtools-protocol.js';
import { buildTraces, traceEvents } from '../packages/chrome-extension/src/traces.js';

function event(seq: number, kind: DevEvent['kind'], depth: number, endSeq?: number): DevEvent {
  return {
    seq,
    at: seq,
    kind,
    label: kind,
    depth,
    pending: 0,
    endSeq,
  };
}

describe('buildTraces', () => {
  test('groups only events inside recorded action boundaries', () => {
    const { traces, ungrouped } = buildTraces([
      event(1, 'action', 0, 5),
      event(2, 'write', 1),
      event(3, 'action', 1, 4),
      event(4, 'write', 2),
      event(5, 'write', 1),
      event(6, 'action', 0, 7),
      event(7, 'write', 1),
      event(8, 'flow', 0),
      event(9, 'write', 1),
    ]);

    expect(traces.map((trace) => trace.root.seq)).toEqual([1, 6, 8]);
    expect(traceEvents(traces[0]).map((item) => item.seq)).toEqual([2, 3, 4, 5]);
    expect(traceEvents(traces[1]).map((item) => item.seq)).toEqual([7]);
    expect(traceEvents(traces[2])).toEqual([]);
    expect(ungrouped.map((item) => item.seq)).toEqual([9]);
  });

  test('does not attribute resumed flow or direct runInAction writes to the last action', () => {
    const { traces, ungrouped } = buildTraces([
      event(1, 'flow', 0),
      event(2, 'action', 0, 4),
      event(3, 'write', 1),
      event(5, 'write', 1),
      event(6, 'write', 1),
    ]);

    expect(traces.map((trace) => trace.root.seq)).toEqual([1, 2]);
    expect(traceEvents(traces[1]).map((item) => item.seq)).toEqual([3]);
    expect(ungrouped.map((item) => item.seq)).toEqual([5, 6]);
  });

  test('uses an explicit write owner when observation happens after the action ends', () => {
    const delayedWrite = { ...event(5, 'write', 0), parentSeq: 1 };
    const { traces, ungrouped } = buildTraces([
      event(1, 'action', 0, 2),
      event(2, 'action', 0, 4),
      event(3, 'write', 1),
      delayedWrite,
    ]);

    expect(traceEvents(traces[0]).map((item) => item.seq)).toEqual([5]);
    expect(traceEvents(traces[1]).map((item) => item.seq)).toEqual([3]);
    expect(ungrouped).toEqual([]);
  });

  test('leaves legacy actions without a recorded end boundary ungrouped', () => {
    const { traces, ungrouped } = buildTraces([event(1, 'action', 0), event(2, 'write', 1)]);

    expect(traces).toMatchObject([{ root: { seq: 1 }, items: [] }]);
    expect(ungrouped.map((item) => item.seq)).toEqual([2]);
  });

  test('does not attach transaction-only sibling writes to an earlier action', () => {
    const { traces, ungrouped } = buildTraces([
      event(1, 'action', 0, 1),
      event(2, 'action', 0, 2),
      event(3, 'write', 1),
    ]);

    expect(traces.map((trace) => trace.root.seq)).toEqual([1, 2]);
    expect(ungrouped.map((item) => item.seq)).toEqual([3]);
  });
});
