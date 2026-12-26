import { test, expect } from 'vitest';
import {
  autorun,
  flow,
  flowBound,
  flowResult,
  isFlow,
  isFlowCancellationError,
  observable,
} from '@xmob/core';

test('a flow batches each generator step and resumes on rejection', async () => {
  const log: number[] = [];
  const n = observable.box(0);
  const stop = autorun(() => log.push(n.get()));
  const load = flow(function* (next: number) {
    n.set(1);
    n.set(2);
    try {
      yield Promise.reject(new Error('transient'));
    } catch {
      n.set(next);
    }
    return n.get();
  });
  expect(isFlow(load)).toBe(true);
  await expect(load(3)).resolves.toBe(3);
  expect(log).toEqual([0, 2, 3]);
  stop();
});

test('cancel runs finally and ignores subsequent promise resolutions', async () => {
  class Model {
    @observable accessor value = 0;
    @flowBound *start() {
      try {
        yield Promise.resolve();
        this.value = 2;
      } finally {
        this.value++;
      }
    }
  }
  const m = new Model();
  const { start } = m;
  const pending = flowResult(start());
  pending.cancel();
  expect(await pending.catch(isFlowCancellationError)).toBe(true);
  expect(m.value).toBe(1);
});

test('cancelling a completed flow does not cancel a past yield', async () => {
  let cancelled = false;
  const pending = Object.assign(Promise.resolve(), {
    cancel() {
      cancelled = true;
    },
  });
  const fn = flow(function* () {
    yield pending;
  });
  const done = fn();
  await done;
  done.cancel();
  expect(cancelled).toBe(false);
});
