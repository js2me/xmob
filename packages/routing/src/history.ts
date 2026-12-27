import { batch, computed, effect, signal, untracked } from '@xmob/core/signals';
import { runAll } from './lifetime.js';
import { createPath, parsePath, type Path, type To } from './url.js';

export type HistoryAction = 'PUSH' | 'REPLACE' | 'POP';

export interface Location extends Path {
  readonly key: string;
  readonly state: unknown;
}

export interface HistoryUpdate {
  readonly action: HistoryAction;
  readonly location: Location;
}

export interface Transition extends HistoryUpdate {
  retry(): Promise<boolean>;
}

export type Blocker = (transition: Transition) => void;
export type Listener = (update: HistoryUpdate) => void;
export type Disposer = () => void;

export interface Redirect {
  url: string;
  replace?: boolean;
  state?: unknown;
}

type Prepare = (
  update: HistoryUpdate,
  signal: AbortSignal,
) => Promise<false | Redirect | (() => void)>;

// Shared by independently bundled instances of this package. A history has one
// navigation owner so guards can run before any location or route is published.
export const control = Symbol.for('@xmob/routing/history/v1');

export interface History extends HistoryUpdate, Disposable {
  readonly locationUrl: string;
  readonly isBlocked: boolean;
  readonly blockersCount: number;
  readonly lastBlockedTx: Transition | null;
  createHref(to: To): string;
  push(to: To, state?: unknown): Promise<boolean>;
  replace(to: To, state?: unknown): Promise<boolean>;
  go(delta: number): Promise<boolean>;
  back(): Promise<boolean>;
  forward(): Promise<boolean>;
  listen(listener: Listener): Disposer;
  block(blocker: Blocker): Disposer;
  destroy(): void;
  readonly [control]: {
    attach(prepare: Prepare): Disposer;
    refresh(): Promise<boolean>;
    onDestroy(dispose: Disposer): Disposer;
  };
}

export interface HistoryDriver {
  location: Location;
  index: number;
  href?(path: string): string;
  connect(pop: (next: Location, index: number) => Promise<boolean>): void;
  go(delta: number, signal: AbortSignal): Promise<boolean>;
  write(update: HistoryUpdate, index: number): void;
  restore?(): Promise<void> | undefined;
  setBlocked?(active: boolean): void;
  destroy?(): void;
}

export function entry(
  path: Path,
  state: unknown = null,
  key = Math.random().toString(36).slice(2),
): Location {
  return { pathname: path.pathname, search: path.search, hash: path.hash, state, key };
}

export function createHistory(driver: HistoryDriver, deferred = false): History {
  const snapshot = signal<HistoryUpdate>({ location: driver.location, action: 'POP' });
  const url = computed(() => createPath(snapshot().location));
  const listeners = new Set<Listener>();
  const blockers = new Set<Blocker>();
  const cleanups = new Set<Disposer>();
  const count = signal(0);
  const blocked = signal<Transition | null>(null);
  let prepare: Prepare | undefined;
  let pending: AbortController | undefined;
  let connected = false;
  let destroyed = false;

  function connect() {
    if (connected || destroyed) return;
    connected = true;
    driver.connect((location, index) => dispatch({ action: 'POP', location }, index));
    if (driver.location !== snapshot().location)
      snapshot.set({ action: 'POP', location: driver.location });
  }
  if (!deferred) connect();

  function begin() {
    const previous = pending;
    const task = (pending = new AbortController());
    previous?.abort();
    return task;
  }

  function cancel() {
    const active = pending;
    pending = undefined;
    active?.abort();
  }

  async function dispatch(
    target: HistoryUpdate,
    index: number,
    refresh = false,
  ): Promise<boolean> {
    if (destroyed) return false;
    const task = begin();
    const { signal } = task;
    const pop = !refresh && target.action === 'POP';
    // Only the final redirect writes an entry, even after a native Back.
    const sourceIndex = pop ? index : driver.index;
    let committed = false;
    try {
      // A browser Back can be awaiting a guard when a push supersedes it.
      const restore = !pop && driver.restore?.();
      if (restore) await restore;
      const visited = new Set<string>();
      while (!signal.aborted) {
        const path = createPath(target.location);
        if (visited.has(path) || visited.size === 32) throw new Error('Routing redirect loop');
        visited.add(path);

        if (!refresh && blockers.size) {
          const { action, location } = target;
          const tx: Transition = {
            action,
            location,
            async retry() {
              // Allow the blocker's call stack to unwind and any POP to roll back.
              await Promise.resolve();
              if (destroyed) return false;
              const restoring = driver.restore?.();
              if (restoring) await restoring;
              if (action === 'POP') return go(index - driver.index);
              return write(action, location, location.state);
            },
          };
          blocked.set(tx);
          for (const listener of [...blockers]) {
            if (!signal.aborted && blockers.has(listener)) listener(tx);
          }
          return false;
        }

        const result = prepare ? await prepare(target, signal) : undefined;
        if (signal.aborted || result === false) return false;
        if (result && typeof result !== 'function') {
          const replace = result.replace ?? true;
          index = sourceIndex + (replace ? 0 : 1);
          target = {
            action: replace ? 'REPLACE' : 'PUSH',
            location: entry(parsePath(result.url, target.location), result.state),
          };
          refresh = false;
          continue;
        }
        batch(() => {
          if (!refresh) {
            driver.write(target, index);
            driver.location = target.location;
            driver.index = index;
            snapshot.set(target);
          }
          committed = true;
          pending = undefined;
          // Once the URL is committed, a failing hook must not leave other
          // subscribers unaware of the new entry.
          const callbacks = result ? [result] : [];
          if (!refresh) {
            for (const listener of listeners)
              callbacks.push(() => {
                if (listeners.has(listener)) listener(target);
              });
          }
          runAll(callbacks);
        });
        return true;
      }
      return false;
    } finally {
      if (!committed) {
        if (pending === task) cancel();
        if (pop && !pending) await driver.restore?.();
      }
    }
  }

  async function write(action: 'PUSH' | 'REPLACE', to: To, state?: unknown) {
    if (destroyed) return false;
    connect();
    const location = entry(parsePath(to, driver.location), state);
    return dispatch({ action, location }, driver.index + (action === 'PUSH' ? 1 : 0));
  }

  async function go(delta: number) {
    if (destroyed || !Number.isInteger(delta) || !delta) return false;
    connect();
    // A native traversal may have to wait for an earlier POP to roll back.
    // Own that wait until the native event hands off to dispatch().
    const task = begin();
    try {
      if (task.signal.aborted) return false;
      return await untracked(() => driver.go(delta, task.signal));
    } finally {
      if (pending === task) pending = undefined;
    }
  }

  function publishBlockers() {
    driver.setBlocked?.(!!blockers.size);
    batch(() => {
      count.set(blockers.size);
      if (!blockers.size) blocked.set(null);
    });
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    cancel();
    listeners.clear();
    blockers.clear();
    publishBlockers();
    driver.destroy?.();
    prepare = undefined;
    const tasks = [...cleanups];
    cleanups.clear();
    runAll(tasks);
  }

  return {
    get action() {
      return snapshot().action;
    },
    get location() {
      return snapshot().location;
    },
    get locationUrl() {
      return url();
    },
    get blockersCount() {
      return count();
    },
    get isBlocked() {
      return count() > 0;
    },
    get lastBlockedTx() {
      return blocked();
    },
    createHref(to) {
      const path = createPath(parsePath(to, snapshot().location));
      return driver.href?.(path) ?? path;
    },
    push: (to, state) => untracked(() => write('PUSH', to, state)),
    replace: (to, state) => untracked(() => write('REPLACE', to, state)),
    go,
    back: () => go(-1),
    forward: () => go(1),
    listen(listener) {
      connect();
      if (!destroyed) listeners.add(listener);
      return () => listeners.delete(listener);
    },
    block(blocker) {
      connect();
      const listener: Blocker = (transition) => blocker(transition);
      if (!destroyed) {
        blockers.add(listener);
        publishBlockers();
      }
      return () => {
        if (blockers.delete(listener)) publishBlockers();
      };
    },
    destroy,
    [Symbol.dispose]: destroy,
    [control]: {
      attach(handler) {
        if (destroyed) throw new Error('History destroyed');
        if (prepare) throw new Error('History already has a router');
        connect();
        prepare = handler;
        return () => {
          if (prepare === handler) {
            prepare = undefined;
            cancel();
          }
        };
      },
      refresh: () => untracked(() => dispatch(snapshot(), driver.index, true)),
      onDestroy(dispose) {
        if (destroyed) dispose();
        else cleanups.add(dispose);
        return () => cleanups.delete(dispose);
      },
    },
  };
}

export interface MemoryHistoryOptions {
  initialEntries?: readonly (string | (Partial<Path> & { state?: unknown; key?: string }))[];
  initialIndex?: number;
}

export interface MemoryHistory extends History {
  readonly index: number;
}

export function createMemoryHistory(options: MemoryHistoryOptions = {}): MemoryHistory {
  const entries = (options.initialEntries?.length ? options.initialEntries : ['/']).map((to) =>
    typeof to === 'string' ? entry(parsePath(to)) : entry(parsePath(to), to.state, to.key),
  );
  const initial = options.initialIndex ?? entries.length - 1;
  if (!Number.isInteger(initial)) throw new TypeError('Expected an integer initialIndex');
  const index = Math.max(0, Math.min(initial, entries.length - 1));
  let pop: Parameters<HistoryDriver['connect']>[0];
  const driver: HistoryDriver = {
    location: entries[index],
    index,
    connect(handle) {
      pop = handle;
    },
    go(delta) {
      const next = Math.max(0, Math.min(driver.index + delta, entries.length - 1));
      return next === driver.index ? Promise.resolve(false) : pop(entries[next], next);
    },
    write({ action, location }, next) {
      if (action === 'PUSH') entries.splice(next, entries.length, location);
      if (action === 'REPLACE') entries[next] = location;
    },
  };
  const history = createHistory(driver);
  return Object.defineProperty(history, 'index', {
    get() {
      // The entry and its index change in the same history commit.
      void history.location;
      return driver.index;
    },
  }) as MemoryHistory;
}

export interface BlockOptions {
  history: History;
  blocker?: Blocker;
  signal?: AbortSignal;
}

export function blockHistoryWhile(
  when: () => boolean,
  options: History | BlockOptions,
): Disposer {
  const { history, blocker, signal }: BlockOptions =
    'history' in options ? options : { history: options };
  if (signal?.aborted) return () => {};
  const watch = effect((clean) => {
    if (when()) clean(untracked(() => history.block(blocker ?? (() => {}))));
  });
  let remove: Disposer | undefined;
  function dispose() {
    remove?.();
    signal?.removeEventListener('abort', dispose);
    watch.destroy();
  }
  signal?.addEventListener('abort', dispose, { once: true });
  remove = history[control].onDestroy(dispose);
  return dispose;
}
