import { autorun } from '@xmob/core';
import { expect, onTestFinished } from 'vitest';

// Keep every execution, including duplicates that reaction() would filter out.
export function record<T>(read: () => T) {
  const values: T[] = [];
  // MobX can log a failed derivation and continue. Fail the test on any such read.
  const errors: unknown[] = [];
  const stop = autorun(() => values.push(read()), { onError: (error) => errors.push(error) });
  onTestFinished(() => {
    stop();
    expect(errors).toEqual([]);
  });
  return { values, stop };
}
