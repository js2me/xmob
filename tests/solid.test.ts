// @vitest-environment jsdom
import { observable, onBecomeUnobserved, runInAction } from '@xmob/core';
import { disableObservableTracking, enableObservableTracking, obs } from '@xmob/solid';
import { createComputed, createRoot, createSignal, untrack } from 'solid-js';
import { afterEach, expect, test, vi } from 'vitest';

afterEach(disableObservableTracking);

test('external tracking composes with Solid signals, supports untrack and disposes once', () => {
  enableObservableTracking();
  enableObservableTracking();
  const state = observable({ count: 0, noise: 1 });
  const released = vi.fn();
  onBecomeUnobserved(state, 'count', released);
  const [label, setLabel] = createSignal('x');
  const log: string[] = [];
  const stop = createRoot((dispose) => {
    createComputed(() => {
      log.push(label() + state.count + untrack(() => state.noise));
    });
    return dispose;
  });
  state.noise = 2;
  runInAction(() => {
    state.count++;
    state.count++;
  });
  setLabel('y');
  expect(log).toEqual(['x01', 'x22', 'y22']);
  stop();
  state.count++;
  expect(released).toHaveBeenCalledTimes(1);
  expect(log).toHaveLength(3);
});

test('obs works independently of global tracking and preserves function values', () => {
  const value = observable.box<() => number>(() => 1);
  const results: number[] = [];
  const stop = createRoot((dispose) => {
    const getter = obs(() => value.get());
    createComputed(() => {
      results.push(getter()());
    });
    return dispose;
  });
  value.set(() => 2);
  stop();
  value.set(() => 3);
  expect(results).toEqual([1, 2]);
});
