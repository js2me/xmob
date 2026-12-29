import {
  action,
  comparer,
  computed,
  observable,
  onBecomeObserved,
  onBecomeUnobserved,
  reaction,
  runInAction,
  untracked,
} from '@xmob/core';
import { expect, onTestFinished, test, vi } from 'vitest';
import { record } from './record';

test('reloading the same preset preserves edits until a different preset is selected', () => {
  const defaults = observable({ small: 8, large: 24 });
  class Editor {
    @observable.ref accessor preset: { size: 'small' | 'large' } = { size: 'small' };
    @observable accessor width = 0;
    @observable accessor edited = false;

    @computed.struct get initial() {
      const { size } = this.preset;
      return { size, width: untracked(() => defaults[size]) };
    }

    @action.bound
    reset({ width }: { width: number }) {
      this.width = width;
      this.edited = false;
    }
  }
  const editor = new Editor();
  onTestFinished(reaction(() => editor.initial, editor.reset, { fireImmediately: true }));
  const view = record(() => [editor.width, editor.edited]);
  runInAction(() => {
    editor.width = 12;
    editor.edited = true;
  });
  editor.preset = { size: 'small' };
  defaults.small = 10;
  expect(editor.width).toBe(12);
  editor.preset = { size: 'large' };
  editor.preset = { size: 'small' };
  expect(view.values).toEqual([
    [8, false],
    [12, true],
    [24, false],
    [10, false],
  ]);
});

test('a delayed preview coalesces edits, ignores equivalent input and stops on close', () => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const dialog = new AbortController();
  const form = observable({ title: 'A', tags: ['red'] });
  const previews: string[] = [];
  onTestFinished(
    reaction(
      () => ({ title: form.title.trim(), tags: form.tags.slice() }),
      ({ title, tags }) => previews.push([title, ...tags].join(' ')),
      { fireImmediately: true, delay: 50, equals: comparer.structural, signal: dialog.signal },
    ),
  );
  expect(previews).toEqual(['A red']);
  form.title = 'B';
  vi.advanceTimersByTime(30);
  form.tags.push('blue');
  expect(previews).toEqual(['A red']);
  vi.advanceTimersByTime(20);
  expect(previews).toEqual(['A red', 'B red blue']);
  form.title = ' B ';
  vi.advanceTimersByTime(50);
  form.tags.pop();
  dialog.abort();
  vi.runAllTimers();
  expect(previews).toEqual(['A red', 'B red blue']);
});

test('validation follows the first and last reader of the available choices', () => {
  const selected = observable.box(1);
  const options = observable.map([[1, 'one']]);
  const choices = computed(() => [...options.values()]);
  const checks: boolean[] = [];
  let stop: (() => void) | undefined;
  onBecomeObserved(choices, () => {
    stop = reaction(
      () => options.has(selected.get()),
      (valid) => checks.push(valid),
      { fireImmediately: true },
    );
  });
  onBecomeUnobserved(choices, () => stop?.());

  const first = record(() => choices.get());
  const second = record(() => choices.get().length);
  first.stop();
  selected.set(2);
  options.set(2, 'two');
  second.stop();
  options.delete(2);
  expect(checks).toEqual([true, false, true]);
  expect(second.values).toEqual([1, 2]);
  const reopened = record(() => choices.get());
  expect(checks).toEqual([true, false, true, false]);
  options.set(2, 'second');
  expect(reopened.values).toEqual([['one'], ['one', 'second']]);
  expect(checks).toEqual([true, false, true, false, true]);
});

test('only the latest search can publish its results and clear the loading flag', async () => {
  const input = observable({ term: 'a', page: 1 });
  const state = observable({ loading: false, results: [] as string[] });
  const requests: Array<(results: string[]) => void> = [];
  const view = record(() => [state.loading, ...state.results]);
  let generation = 0;
  onTestFinished(
    reaction(
      () => [input.term.trim(), input.page] as const,
      async () => {
        const id = ++generation;
        state.loading = true;
        const results = await new Promise<string[]>((resolve) => requests.push(resolve));
        if (id !== generation) return;
        runInAction(() => {
          state.results = results;
          state.loading = false;
        });
      },
      { fireImmediately: true, equals: comparer.shallow },
    ),
  );
  input.term = ' a ';
  expect(requests).toHaveLength(1);
  runInAction(() => {
    input.term = 'b';
    input.page = 2;
  });
  input.page = 3;
  expect(requests).toHaveLength(3);
  requests[1](['stale']);
  await Promise.resolve();
  expect(state.loading).toBe(true);
  requests[2](['new']);
  await Promise.resolve();
  requests[0](['old']);
  await Promise.resolve();
  expect(view.values).toEqual([[false], [true], [false, 'new']]);
});
