import { computed, createAtom, InjectionToken, runInAction, untracked } from '@xmob/core';
import { signal } from '@xmob/core/internal';
import { webHistory } from './browser.js';
import { buildSearchString, parseSearchString } from './search.js';
import {
  control,
  createMemoryHistory,
  type Disposer,
  type History,
  type HistoryUpdate,
} from './history.js';
import { runAll, waitForGuard, type Change } from './lifetime.js';
import { createQueryParams } from './query.js';
import { PathRoute, type Hit, type PathHit, type RouteOwner } from './route.js';
import type {
  Navigable,
  RouteCollection,
  Router,
  RouterOptions,
  VirtualOptions,
} from './types.js';
import { parsePath, withHash } from './url.js';
import { Virtual } from './virtual.js';

function resolve(routes: readonly PathRoute[], { location }: HistoryUpdate) {
  const raw = parseSearchString(location.search);
  const matches = new Map<PathRoute, Hit>();
  // Resolve descendants first so a parent's optional or wildcard parameter
  // cannot consume the literal part of an active child's URL.
  for (const route of routes) {
    if (matches.has(route)) continue;
    const hit = route.resolve(location);
    if (!hit) continue;
    // A parent can be active only through a *declared*, fully matched child.
    const branch: [PathRoute, PathHit][] = [[route, hit]];
    let parent = route.parent;
    while (parent && !matches.has(parent)) {
      const prefix = parent.resolve(location, hit.raw);
      if (!prefix) break;
      branch.push([parent, prefix]);
      parent = parent.parent;
    }
    if (parent && !matches.has(parent)) continue;
    // Only a fully matched branch can reject navigation on query validation.
    // Parse each parent once and pass its result down to the children.
    let ancestor = parent ? matches.get(parent) : undefined;
    for (const [node, data] of branch.reverse()) {
      ancestor = node.withQuery(data, raw, ancestor);
      matches.set(node, ancestor);
    }
  }
  return { matches, raw };
}

const deepestFirst = (a: PathRoute, b: PathRoute) => b.depth - a.depth;

function phaseOrder({ phase, route }: Change) {
  return phase === 'closing' ? -route.depth - 1 : route.depth;
}

async function prepare(
  routes: readonly PathRoute[],
  overlays: readonly Virtual<any, any>[],
  update: HistoryUpdate,
  signal: AbortSignal,
  settled: () => void,
) {
  const { matches, raw } = resolve(routes, update);
  const { location } = update;
  const changes: Change[] = [];
  for (const route of routes) {
    const next = matches.get(route) ?? null;
    const previous = route.hit.get();
    if (previous === next) continue;
    const { params, query } = next ?? previous!;
    const guard = next ? route.options.beforeOpen : route.options.beforeClose;
    changes.push({
      route,
      phase: !next ? 'closing' : previous ? undefined : 'opening',
      check: guard && ((signal) => guard({ params, query, location, signal })),
      publish: () => route.hit.set(next),
      sync: () => route.sync(),
    });
  }
  for (const overlay of overlays) {
    const change = overlay.stage(location, raw);
    if (change) changes.push(change);
  }
  if (signal.aborted) return false as const;
  changes.sort((a, b) => phaseOrder(a) - phaseOrder(b) || a.route.order - b.route.order);
  const clear = () =>
    runInAction(() => {
      for (const { route } of changes) route.pending.set(undefined);
    });
  signal.addEventListener('abort', clear, { once: true });
  runInAction(() => {
    for (const { route, phase } of changes) route.pending.set(phase);
  });
  for (const { check } of changes) {
    if (signal.aborted) return false as const;
    if (!check) continue;
    const result = await waitForGuard(check(signal), signal);
    if (signal.aborted || result === false) return false as const;
    if (result && typeof result === 'object') {
      signal.removeEventListener('abort', clear);
      clear();
      return result;
    }
  }
  // History invokes this in the same batch that publishes the new location.
  return function commit() {
    signal.removeEventListener('abort', clear);
    clear();
    for (const change of changes) change.publish();
    settled();
    runAll(changes.map((change) => change.sync));
  };
}

function bindSignal(signal: AbortSignal | undefined, dispose: Disposer, cleanups: Disposer[]) {
  if (!signal) return;
  if (signal.aborted) dispose();
  else {
    signal.addEventListener('abort', dispose, { once: true });
    cleanups.push(() => signal.removeEventListener('abort', dispose));
  }
}

function group(routes: RouteCollection, options?: { index?: Navigable }) {
  const entries: Navigable[] = Object.values(routes);
  const index =
    options?.index ??
    entries.find((route) => route.isIndex) ??
    entries.find((route) => route.canNavigate);
  return {
    routes,
    indexRoute: index,
    canNavigate: !!index,
    get isOpened() {
      return entries.some((route) => route.isOpened || route.hasOpenedChildren);
    },
    async open(...args: any[]) {
      return index ? index.open(...args) : false;
    },
  };
}

export function createRouter(options: RouterOptions = {}): Router {
  const report = options.onError ?? ((error: unknown) => console.error(error));
  const history: History =
    options.history ??
    (typeof window === 'undefined'
      ? createMemoryHistory()
      : webHistory(false, { onError: report }, true));
  const query = createQueryParams({ history });
  const paths = new Set<PathRoute>();
  const registry = createAtom('routes');
  let sorted: PathRoute[] | undefined;
  function records() {
    registry.reportObserved();
    return (sorted ??= [...paths].sort(deepestFirst));
  }
  function invalidateRoutes() {
    sorted = undefined;
    registry.reportChanged();
  }
  const virtuals = signal<readonly Virtual<any, any>[]>([]);
  const matches = computed(() =>
    [...records(), ...virtuals.get()]
      .filter((route) => route.isOpened)
      .sort((a, b) => a.depth - b.depth || a.order - b.order),
  );
  const settled = signal(false);
  const cleanups: Disposer[] = [];
  let ready = Promise.resolve(false);
  let detach: Disposer | undefined;
  let destroyed = false;

  function refresh() {
    if (!detach || destroyed) return;
    ready = history[control].refresh();
    ready.catch(report);
  }

  function register(route: PathRoute) {
    if (destroyed) throw new Error('Router destroyed');
    runInAction(() => {
      paths.add(route);
      invalidateRoutes();
      route.parent?.descendants.set([...route.parent.children, route]);
      bindSignal(route.options.signal, route.destroy, route.cleanups);
      if (detach && !route.disposed) {
        route.watch();
        refresh();
      }
    });
  }

  function remove(root: PathRoute) {
    if (root.disposed) return;
    const removed = new Set([root]);
    for (const route of removed) {
      for (const child of route.children) removed.add(child);
    }
    runInAction(() => {
      root.parent?.descendants.set(root.parent.children.filter((route) => route !== root));
      try {
        release([...removed]);
      } finally {
        refresh();
      }
    });
  }

  function release(removed: PathRoute[]) {
    const tasks: Disposer[] = [];
    for (const route of removed.sort(deepestFirst)) {
      paths.delete(route);
      route.disposed = true;
      route.hit.set(null);
      route.descendants.set([]);
      tasks.push(...route.cleanups.splice(0), () => route.sync());
    }
    invalidateRoutes();
    runAll(tasks);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    detach?.();
    detach = undefined;
    runInAction(() => {
      settled.set(false);
      runAll([
        ...cleanups.splice(0),
        ...virtuals.get().map((route) => route.destroy),
        () => release([...paths]),
        ...(!options.history ? [history.destroy] : []),
      ]);
    });
  }

  let registration = 0;
  const owner: RouteOwner = {
    get router() {
      return router;
    },
    baseUrl: options.baseUrl ?? '',
    nextOrder: () => registration++,
    refresh,
    report,
    register,
    remove,
  };
  const router: Router = {
    history,
    query,
    get location() {
      return history.location;
    },
    get matches() {
      return matches.get();
    },
    get isNotFound() {
      return settled.get() && !records().some((route) => route.isOpened);
    },
    get ready() {
      return ready;
    },
    route: ((path: string, options?: ConstructorParameters<typeof PathRoute>[2]) => {
      const route = new PathRoute(owner, path, options);
      register(route);
      return route;
    }) as Router['route'],
    virtual<P extends object, M>(options: VirtualOptions<P, M> = {}) {
      if (destroyed) throw new Error('Router destroyed');
      const route: Virtual<P, M> = new Virtual<P, M>(owner, options, () => {
        virtuals.set(virtuals.get().filter((item) => item !== route));
      });
      runInAction(() => virtuals.set([...virtuals.get(), route]));
      bindSignal(options.signal, route.destroy, route.cleanups);
      if (detach && !options.signal?.aborted) {
        route.start();
        if (options.checkOpened) refresh();
      }
      return route;
    },
    group: group as Router['group'],
    start() {
      if (destroyed) return Promise.resolve(false);
      if (!detach) {
        detach = history[control].attach((update, signal) =>
          prepare(records(), virtuals.get(), update, signal, () => settled.set(true)),
        );
        for (const route of records()) route.watch();
        for (const route of virtuals.get()) route.start();
        ready = history[control].refresh();
      }
      return ready;
    },
    async navigate({ url, state, replace, query: values, mergeQuery, hash }) {
      if (destroyed) return false;
      if (!detach) throw new Error('Call router.start() before navigating');
      const path = parsePath(
        url,
        untracked(() => history.location),
      );
      const search =
        values || mergeQuery
          ? buildSearchString({
              ...(mergeQuery && untracked(() => query.data)),
              ...parseSearchString(path.search),
              ...values,
            })
          : path.search;
      return history[replace ? 'replace' : 'push'](
        {
          pathname: path.pathname,
          search,
          hash: hash === undefined ? path.hash : withHash(hash),
        },
        state,
      );
    },
    back: () => (detach ? history.back() : Promise.resolve(false)),
    forward: () => (detach ? history.forward() : Promise.resolve(false)),
    go: (delta) => (detach ? history.go(delta) : Promise.resolve(false)),
    destroy,
    [Symbol.dispose]: destroy,
  };
  if (options.history) cleanups.push(history[control].onDestroy(destroy));
  bindSignal(options.signal, destroy, cleanups);
  return router;
}

export const ROUTER = /* @__PURE__ */ new InjectionToken<Router>('@xmob/routing', {
  factory: () => createRouter(),
});
