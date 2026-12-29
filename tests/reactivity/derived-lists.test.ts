import { action, comparer, computed, observable, runInAction } from '@xmob/core';
import { expect, test } from 'vitest';
import { record } from './record';

test('a playlist observes track identity separately from the order of the displayed titles', () => {
  const first = { title: 'A', hidden: false };
  const second = { title: 'B', hidden: false };
  class Playlist {
    @observable.shallow accessor tracks = [first, second];
    @observable accessor backwards = false;

    @computed({ equals: comparer.shallow })
    get visible() {
      const tracks = this.tracks.filter((track) => !track.hidden);
      return this.backwards ? tracks.reverse() : tracks;
    }

    @computed.struct get titles() {
      return this.visible.map((track) => track.title);
    }
  }
  const list = new Playlist();
  const tracks = record(() => list.visible);
  const titles = record(() => list.titles);
  list.tracks.push({ title: 'C', hidden: true });
  expect(list.visible).toBe(tracks.values[0]);
  const replacement = { ...first };
  list.tracks[0] = replacement;
  expect(list.visible[0]).toBe(replacement);
  expect(list.titles).toBe(titles.values[0]);
  list.backwards = true;
  expect(tracks.values).toHaveLength(3);
  expect(tracks.values[0][0]).toBe(first);
  expect(tracks.values[1][0]).toBe(replacement);
  expect(titles.values).toEqual([
    ['A', 'B'],
    ['B', 'A'],
  ]);
});

test('an optimistic move and its rollback each publish a complete board', () => {
  const columns = observable.map({ left: ['a', 'b'], right: ['c'] });
  const pending = observable.set<string>();
  const board = record(() => ({
    left: columns.get('left')!.slice(),
    right: columns.get('right')!.slice(),
    pending: [...pending],
  }));

  const move = action((id: string) => {
    const left = columns.get('left')!;
    const right = columns.get('right')!;
    const index = left.indexOf(id);
    left.splice(index, 1);
    right.push(id);
    pending.add(id);
    return action(() => {
      right.splice(right.indexOf(id), 1);
      left.splice(index, 0, id);
      pending.delete(id);
    });
  });
  const undo = move('a');
  columns.get('right')!.push('d');
  undo();
  expect(board.values).toEqual([
    { left: ['a', 'b'], right: ['c'], pending: [] },
    { left: ['b'], right: ['c', 'a'], pending: ['a'] },
    { left: ['b'], right: ['c', 'a', 'd'], pending: ['a'] },
    { left: ['a', 'b'], right: ['c', 'd'], pending: [] },
  ]);
});

test('collapsing a group drops its row subscriptions until it is expanded again', () => {
  const groups = observable.map({ a: [1], b: [2] });
  const rows = observable.map([[1, { name: 'one' }]]);
  const expanded = observable.set(['a']);
  const view = record(() =>
    [...groups].flatMap(([group, ids]) =>
      expanded.has(group) ? ids.map((id) => rows.get(id)?.name ?? '...') : [],
    ),
  );
  expanded.add('b');
  rows.set(2, { name: 'two' });
  expanded.delete('a');
  rows.get(1)!.name = 'first';
  groups.get('a')!.push(3);
  expect(view.values).toHaveLength(4);
  runInAction(() => {
    rows.set(3, { name: 'third' });
    expanded.add('a');
  });
  expect(view.values).toEqual([
    ['one'],
    ['one', '...'],
    ['one', 'two'],
    ['two'],
    ['first', 'third', 'two'],
  ]);
});
