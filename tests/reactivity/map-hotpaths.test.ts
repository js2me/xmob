import { observable, runInAction } from '@xmob/core';
import { expect, test } from 'vitest';
import { record } from './record';

test('an initially untracked map lookup still observes complete membership and value changes', () => {
  const map = observable.map<string, number>();
  expect(map.has('row')).toBe(false);
  expect(map.get('row')).toBeUndefined();

  const view = record(() => [map.has('row'), map.get('row'), map.size, [...map.values()]]);
  map.set('row', 1);
  map.set('row', 2);
  map.delete('row');
  runInAction(() => {
    map.set('row', 3);
    map.delete('row');
    map.set('row', 4);
  });

  expect(view.values).toEqual([
    [false, undefined, 0, []],
    [true, 1, 1, [1]],
    [true, 2, 1, [2]],
    [false, undefined, 0, []],
    [true, 4, 1, [4]],
  ]);
});
