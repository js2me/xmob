// @vitest-environment jsdom
import { observable, onBecomeUnobserved, reaction, runInAction } from '@xmob/core';
import { disableObservableTracking, enableObservableTracking, obs } from '@xmob/solid';
import {
  createComputed,
  createEffect,
  createMemo,
  createRoot,
  createSignal,
  onCleanup,
  untrack,
} from 'solid-js';
import { afterEach, expect, test, vi } from 'vitest';

afterEach(disableObservableTracking);

test('a conditional owner disposes its child before the child reads a cleared prop', () => {
  enableObservableTracking();
  const state = observable({ project: { id: 77 } as { id: number } | null, visible: true });
  const log: (number | string)[] = [];
  const stop = createRoot((dispose) => {
    createMemo(() => {
      if (!state.visible) return;
      createEffect(() => {
        log.push(state.project!.id);
      });
      onCleanup(() => log.push('dispose'));
    });
    return dispose;
  });
  try {
    runInAction(() => {
      state.project = null;
      state.visible = false;
    });
    expect(log).toEqual([77, 'dispose']);
    runInAction(() => {
      state.visible = true;
      state.project = { id: 89 };
    });
    expect(log).toEqual([77, 'dispose', 89]);
  } finally {
    stop();
  }
});

test('the owner can be invalidated by a subsequent round of xmob reactions', () => {
  enableObservableTracking();
  const state = observable({ project: { id: 77 } as { id: number } | null, visible: true });
  const seen: number[] = [];
  const stop = createRoot((dispose) => {
    createMemo(() => {
      if (state.visible)
        createEffect(() => {
          seen.push(state.project!.id);
        });
    });
    return dispose;
  });
  const hide = reaction(
    () => state.project,
    (project) => {
      state.visible = !!project;
    },
  );
  try {
    state.project = null;
    state.project = { id: 89 };
    expect(seen).toEqual([77, 89]);
  } finally {
    hide();
    stop();
  }
});

test('Solid consumers see both updated memos once before the action returns', () => {
  enableObservableTracking();
  const state = observable({ left: 1, right: 2 });
  const pairs: number[][] = [];
  const stop = createRoot((dispose) => {
    const left = createMemo(() => state.left);
    const right = createMemo(() => state.right);
    createEffect(() => {
      pairs.push([left(), right()]);
    });
    return dispose;
  });
  try {
    runInAction(() => {
      state.left++;
      runInAction(() => state.right++);
    });
    expect(pairs).toEqual([
      [1, 2],
      [2, 3],
    ]);
    state.right++;
    expect(pairs.at(-1)).toEqual([2, 4]);
  } finally {
    stop();
  }
});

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

test('a new read from a Solid signal cancels a pending external update', () => {
  enableObservableTracking();
  const state = observable.box(0);
  const [value, setValue] = createSignal(0);
  const seen: number[] = [];
  const stop = createRoot((dispose) => {
    createComputed(() => seen.push(state.get() + value()));
    return dispose;
  });
  const dispose = reaction(
    () => state.get(),
    (next) => setValue(next),
  );
  try {
    state.set(1);
    state.set(2);
    expect(seen).toEqual([0, 2, 4]);
  } finally {
    dispose();
    stop();
  }
});

test('writes from a Solid effect start a fresh synchronous batch', () => {
  enableObservableTracking();
  const state = observable({ input: 0, result: 0 });
  const seen: number[] = [];
  const stop = createRoot((dispose) => {
    createEffect(() => {
      const value = state.input;
      runInAction(() => {
        state.result = value * 2;
      });
    });
    createEffect(() => {
      seen.push(state.result);
    });
    return dispose;
  });
  try {
    state.input = 2;
    expect(seen).toEqual([0, 4]);
    state.input = 3;
    expect(seen).toEqual([0, 4, 6]);
  } finally {
    stop();
  }
});

test('a disposed Solid owner does not run at the end of the transaction', () => {
  enableObservableTracking();
  const state = observable.box(0);
  const seen: number[] = [];
  const stop = createRoot((dispose) => {
    createComputed(() => seen.push(state.get()));
    return dispose;
  });
  const dispose = reaction(() => state.get(), stop);
  try {
    state.set(1);
    expect(seen).toEqual([0]);
  } finally {
    dispose();
    stop();
  }
});
