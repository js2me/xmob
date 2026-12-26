import { expect, test, vi } from 'vitest';
import { createAtom, autorun, computed, runInAction } from '@xmob/core';

test('computed filters equivalent values, detaches and reattaches on demand', () => {
  const start = vi.fn();
  const stop = vi.fn();
  const atom = createAtom('counter', start, stop);
  let n = 0;
  const parity = computed(() => {
    atom.reportObserved();
    return n % 2;
  });
  const seen: number[] = [];
  const dispose = autorun(() => seen.push(parity.get()));
  runInAction(() => {
    n++;
    atom.reportChanged();
    n++;
    atom.reportChanged();
  });
  expect(seen).toEqual([0]);
  n++;
  atom.reportChanged();
  expect(seen).toEqual([0, 1]);
  expect(start).toHaveBeenCalledTimes(1);
  dispose();
  expect(stop).toHaveBeenCalledTimes(1);
  autorun(() => parity.get())();
  expect(start).toHaveBeenCalledTimes(2);
  expect(stop).toHaveBeenCalledTimes(2);
});
