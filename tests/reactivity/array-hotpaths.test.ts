import { observable, runInAction } from '@xmob/core';
import { expect, test } from 'vitest';
import { record } from './record';

test('index and symbol reads remain observable with borrowed slice and wrapped methods', () => {
  const tag = Symbol('tag');
  const rows = observable.array<number>() as unknown as number[] & { [tag]: number };
  rows[2] = 3;
  rows[tag] = 10;
  const slice = rows.slice;
  const view = record(() => [
    Object.keys(slice.call(rows, 0, 2)),
    rows[0],
    rows[tag],
    [...rows],
  ]);
  runInAction(() => {
    rows[0] = 1;
    rows[tag] = 11;
  });
  rows[2] = 4;

  expect(view.values).toEqual([
    [[], undefined, 10, [undefined, undefined, 3]],
    [['0'], 1, 11, [1, undefined, 3]],
    [['0'], 1, 11, [1, undefined, 4]],
  ]);
  const map = rows.map<number>;
  expect(map.call([5], (n) => n * 2)).toEqual([10]);
  expect(rows.map((n) => n * 2)).toEqual([2, , 8]);
});
