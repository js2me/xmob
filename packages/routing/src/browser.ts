import {
  createHistory,
  entry,
  type History,
  type HistoryDriver,
  type Location,
} from './history.js';
import { createPath, parsePath } from './url.js';

export interface BrowserHistoryOptions {
  window?: Window;
  /** Errors on browser-initiated traversals have no caller awaiting them. */
  onError?: (error: unknown) => void;
}

const marker = '__xmob_history_v1';
type Stored = { index: number; key: string; state: unknown };

function prompt(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}

export function webHistory(
  hash: boolean,
  options: BrowserHistoryOptions = {},
  deferred = false,
): History {
  const browser = options.window ?? window;
  const { history, location } = browser;
  const report = options.onError ?? ((error: unknown) => console.error(error));
  const href = (path: string) => (hash ? '#' + path : path);

  function read() {
    const saved: Stored | undefined = history.state?.[marker];
    const path = hash ? parsePath(location.hash.slice(1) || '/') : location;
    return {
      location: entry(path, saved ? saved.state : history.state, saved?.key),
      index: saved?.index,
    };
  }

  function write(next: Location, index: number, replace: boolean, url?: string) {
    const state = {
      ...(replace ? history.state : null),
      [marker]: { index, key: next.key, state: next.state },
    };
    history[replace ? 'replaceState' : 'pushState'](state, '', url);
    seen = location.href;
    position = index;
  }

  let seen = location.href;
  const initial = read();
  let position = initial.index ?? history.length - 1;
  let pop: Parameters<HistoryDriver['connect']>[0];
  type Move = {
    delta: number;
    resolve: (ok: boolean) => void;
    reject: (error: unknown) => void;
    arrived: Promise<void>;
    finish(): void;
    signal?: AbortSignal;
    cancelled?: boolean;
  };
  let request: Move | undefined;
  let restoring: Promise<void> | undefined;
  let closed = false;

  // history.go has no return value. Match our calls to the resulting native event.
  // Out-of-range traversals can be silently ignored by the browser.
  function travel(delta: number, signal?: AbortSignal): Promise<boolean> {
    return new Promise((resolve, reject) => {
      let arrive!: () => void;
      const arrived = new Promise<void>((done) => {
        arrive = done;
      });
      const timer = setTimeout(() => {
        pending.finish();
        resolve(false);
      }, 1000);
      const pending: Move = (request = {
        delta,
        resolve,
        reject,
        arrived,
        signal,
        finish() {
          clearTimeout(timer);
          if (request === pending) request = undefined;
          arrive();
        },
      });
      try {
        history.go(delta);
      } catch (error) {
        pending.finish();
        reject(error);
      }
    });
  }

  function restore(): Promise<void> | undefined {
    if (closed || restoring) return restoring;
    // A programmatic write can arrive between history.go() and popstate.
    // Let the native move settle before restoring the committed entry.
    if (request) {
      request.cancelled = true;
      request.resolve(false);
      return request.arrived.then(restore);
    }
    if (position === driver.index) return;
    restoring = travel(driver.index - position)
      .then(() => {
        if (!closed && position !== driver.index) {
          write(driver.location, driver.index, true, href(createPath(driver.location)));
        }
      })
      .finally(() => {
        restoring = undefined;
      });
    return restoring;
  }

  function onMove() {
    // One hash traversal can emit both popstate and hashchange.
    if (location.href === seen && history.state?.[marker]?.index === position) return;
    seen = location.href;
    const next = read();
    // Entries that predate this history have no marker. A requested traversal
    // tells us its direction, while a direct hash edit adds a new entry.
    position = next.index ?? position + (request?.delta ?? 1);
    if (next.index === undefined) write(next.location, position, true);

    const pending = request;
    // Stop the native-event timeout before waiting for any asynchronous guard.
    pending?.finish();
    if (restoring || pending?.cancelled) {
      pending?.resolve(!pending.cancelled);
      return;
    }
    if (pending?.signal?.aborted) {
      // A router can detach between history.go() and the native event.
      Promise.resolve(restore()).then(() => pending.resolve(false), pending.reject);
      return;
    }
    const result = pop(next.location, position);
    if (pending) result.then(pending.resolve, pending.reject);
    else result.catch(report);
  }

  const driver: HistoryDriver = {
    location: initial.location,
    index: position,
    href,
    connect(handle) {
      pop = handle;
      const current = read();
      driver.location = current.location;
      driver.index = position = current.index ?? history.length - 1;
      if (current.index === undefined) write(current.location, position, true);
      seen = location.href;
      browser.addEventListener('popstate', onMove);
      browser.addEventListener('hashchange', onMove);
    },
    setBlocked(active) {
      if (active) browser.addEventListener('beforeunload', prompt);
      else browser.removeEventListener('beforeunload', prompt);
    },
    async go(delta, signal) {
      const previous = restore();
      if (previous) await previous;
      if (closed || signal.aborted || Math.abs(delta) >= history.length) return false;
      return travel(delta, signal);
    },
    write({ action, location: next }, index) {
      if (action !== 'POP') write(next, index, action === 'REPLACE', href(createPath(next)));
    },
    restore,
    destroy() {
      closed = true;
      browser.removeEventListener('popstate', onMove);
      browser.removeEventListener('hashchange', onMove);
      request?.resolve(false);
      request?.finish();
    },
  };
  return createHistory(driver, deferred);
}

export function createBrowserHistory(options?: BrowserHistoryOptions): History {
  return webHistory(false, options);
}

export function createHashHistory(options?: BrowserHistoryOptions): History {
  return webHistory(true, options);
}
