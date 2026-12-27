import { JSDOM } from 'jsdom';
import { autorun, configure, createInjector, observable, reaction, refBox } from '@xmob/core';
import {
  blockHistoryWhile,
  createBrowserHistory,
  createHashHistory,
  createMemoryHistory,
  createRouter,
  type Transition,
} from '@xmob/routing';
import { expect, onTestFinished, test, vi } from 'vitest';

test('memory history retains keys and state on POP and discards forward entries on push', async () => {
  const history = createMemoryHistory({
    initialEntries: ['/', { pathname: '/two', state: 2, key: 'second' }, '/three'],
    initialIndex: 1,
  });
  const changes: string[] = [];
  const stop = history.listen(({ action, location }) =>
    changes.push(action + ':' + location.pathname),
  );
  const snapshots: unknown[] = [];
  const dispose = autorun(() => {
    snapshots.push([
      history.index,
      history.locationUrl,
      history.action,
      history.location.state,
    ]);
  });
  expect(await history.forward()).toBe(true);
  expect(await history.forward()).toBe(false);
  expect(await history.back()).toBe(true);
  expect(history.location.key).toBe('second');
  expect(history.location.state).toBe(2);
  await history.push({ pathname: '/new', search: 's=q', hash: 'here' }, 6);
  expect(history.createHref({ search: '?id=7', hash: 'ref' })).toBe('/new?id=7#ref');
  expect(await history.forward()).toBe(false);
  const key = history.location.key;
  await history.replace('?x=y', 8);
  expect(history.location.key).not.toBe(key);
  expect(await history.go(-2)).toBe(true);
  expect(await history.go(0)).toBe(false);
  expect(snapshots).toEqual([
    [1, '/two', 'POP', 2],
    [2, '/three', 'POP', null],
    [1, '/two', 'POP', 2],
    [2, '/new?s=q#here', 'PUSH', 6],
    [2, '/new?x=y', 'REPLACE', 8],
    [0, '/', 'POP', null],
  ]);
  expect(changes).toEqual(['POP:/three', 'POP:/two', 'PUSH:/new', 'REPLACE:/new', 'POP:/']);
  stop();
  dispose();
  history.destroy();
  history.destroy();
  expect(await history.push('/closed')).toBe(false);
});

test('subscriptions receive one complete location, blockers are disposable and retry rechecks them', async () => {
  const history = createMemoryHistory();
  const dirty = refBox(true);
  const ctrl = new AbortController();
  const observed: number[] = [];
  const stop = reaction(
    () => history.blockersCount,
    (count) => {
      observed.push(count);
    },
  );
  const blocker = vi.fn();
  const release = blockHistoryWhile(() => dirty.get(), {
    history,
    blocker,
    signal: ctrl.signal,
  });
  const also = history.block(blocker);
  expect(history.isBlocked).toBe(true);
  expect(await history.push('/next', { a: 1 })).toBe(false);
  expect(blocker).toHaveBeenCalledTimes(2);
  const tx = history.lastBlockedTx!;
  expect(tx.location.pathname).toBe('/next');
  expect(history.locationUrl).toBe('/');
  also();
  also();
  expect(await tx.retry()).toBe(false);
  dirty.set(false);
  expect(history.lastBlockedTx).toBeNull();
  expect(await tx.retry()).toBe(true);
  expect(history.location.state).toEqual({ a: 1 });
  dirty.set(true);
  expect(await history.back()).toBe(false);
  const previous = history.lastBlockedTx!;
  ctrl.abort();
  expect(await previous.retry()).toBe(true);
  dirty.set(false);
  dirty.set(true);
  expect(history.isBlocked).toBe(false);
  expect(observed).toEqual([1, 2, 1, 0, 1, 0]);
  release();
  stop();
  const dispose = blockHistoryWhile(() => dirty.get(), history);
  expect(history.blockersCount).toBe(1);
  history.destroy();
  expect(history.blockersCount).toBe(0);
  dispose();
});

function browserSetup(hash: boolean) {
  const prefix = hash ? '/app?outer=1#' : '';
  const dom = new JSDOM('', { url: 'https://example.org' + prefix + '/start?q=a#intro' });
  const browser = dom.window as unknown as Window;
  const native = browser.history;
  native.replaceState({ other: 'data' }, '');
  const create = hash ? createHashHistory : createBrowserHistory;
  const errors: unknown[] = [];
  const history = create({ window: browser, onError: (error) => errors.push(error) });
  const router = createRouter({ history });
  const address = () => browser.location.href.slice(browser.location.origin.length);
  onTestFinished(() => {
    router.destroy();
    history.destroy();
    dom.window.close();
    expect(errors).toEqual([]);
  });
  return { history, native, browser, address, router, errors, prefix };
}

for (const hash of [false, true]) {
  const kind = hash ? 'hash' : 'browser';
  test(
    kind + ' history follows direct links and Back/Forward without duplicate hashchange events',
    async () => {
      const { router, history, native, browser, address, prefix } = browserSetup(hash);
      const initial = router.route('/start');
      const next = router.route('/next/:id');
      const changes: string[] = [];
      const actions: string[] = [];
      history.listen(({ action, location }) => {
        actions.push(action);
        changes.push([location.pathname, initial.isOpened, next.isOpened].join('/'));
      });
      expect(history.location.state).toEqual({ other: 'data' });
      expect(native.state.other).toBe('data');
      expect(history.locationUrl).toBe('/start?q=a#intro');
      expect(history.createHref('/next/1?a=2')).toBe((hash ? '#' : '') + '/next/1?a=2');
      await router.start();
      expect(initial.isOpened).toBe(true);
      const old = history.location.key;
      await next.open({
        params: { id: 2 },
        query: { tag: ['a', 'b'] },
        hash: 'first',
        state: { item: 2 },
      });
      expect(address()).toBe(prefix + '/next/2?tag=a&tag=b#first');
      await next.update({ hash: 'second' });
      const updated = history.location.key;
      expect(native.length).toBe(2);
      expect(await router.back()).toBe(true);
      expect(history.location.key).toBe(old);
      expect(address()).toBe(prefix + '/start?q=a#intro');
      expect(await router.forward()).toBe(true);
      expect(history.location.key).toBe(updated);
      expect(history.location.state).toEqual({ item: 2 });
      expect(address()).toBe(prefix + '/next/2?tag=a&tag=b#second');
      expect(actions).toEqual(['PUSH', 'REPLACE', 'POP', 'POP']);
      expect(changes).toEqual([
        '/next/2/false/true',
        '/next/2/false/true',
        '/start/true/false',
        '/next/2/false/true',
      ]);
      native.back();
      await vi.waitFor(() => expect(initial.isOpened).toBe(true));
      expect(actions).toHaveLength(5);
      const moved = new Promise<void>((resolve) => {
        browser.addEventListener('hashchange', () => resolve(), { once: true });
      });
      browser.location.hash = hash ? '/next/3?tag=direct' : 'changed';
      await moved;
      expect(history.locationUrl).toBe(hash ? '/next/3?tag=direct' : '/start?q=a#changed');
      expect(actions).toHaveLength(6);
      expect(await router.back()).toBe(true);
      expect(history.locationUrl).toBe('/start?q=a#intro');
    },
  );

  test(
    kind + ' history rolls back declined and blocked POP without losing the Forward stack',
    async () => {
      const { router, history, native, address, prefix } = browserSetup(hash);
      let allow = true;
      const home = router.route('/start');
      const editor = router.route('/edit', { beforeClose: async () => allow });
      await router.start();
      await editor.open({ state: 'unsaved' });
      const key = history.location.key;
      allow = false;
      const listener = vi.fn();
      history.listen(listener);
      expect(await router.back()).toBe(false);
      expect(address()).toBe(prefix + '/edit');
      expect(history.location.key).toBe(key);
      expect(native.length).toBe(2);
      expect(editor.isOpened).toBe(true);
      expect(home.isOpened).toBe(false);
      expect(listener).not.toHaveBeenCalled();
      allow = true;
      let blocked: Transition | undefined;
      const unblock = history.block((tx) => {
        blocked = tx;
      });
      expect(await router.back()).toBe(false);
      expect(address()).toBe(prefix + '/edit');
      expect(blocked?.action).toBe('POP');
      expect(blocked?.location.pathname).toBe('/start');
      expect(listener).not.toHaveBeenCalled();
      unblock();
      expect(await blocked?.retry()).toBe(true);
      expect(home.isOpened).toBe(true);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(await router.forward()).toBe(true);
      expect(history.location.state).toBe('unsaved');
      expect(history.location.key).toBe(key);
      expect(listener).toHaveBeenCalledTimes(2);
    },
  );

  test(
    kind + ' history removes native listeners and the unload prompt with its owner',
    async () => {
      const { history, router, browser } = browserSetup(hash);
      const fire = () =>
        browser.dispatchEvent(
          new (browser as Window & typeof globalThis).Event('beforeunload', {
            cancelable: true,
          }),
        );
      expect(fire()).toBe(true);
      const unblock = history.block(() => {});
      expect(fire()).toBe(false);
      unblock();
      expect(fire()).toBe(true);
      await router.start();
      router.destroy();
      expect(await history.push('/still-alive')).toBe(true);
      const listener = vi.fn();
      history.listen(listener);
      history.block(() => {});
      history.destroy();
      expect(fire()).toBe(true);
      browser.location.hash = '#/closed';
      await new Promise((resolve) => browser.setTimeout(resolve, 10));
      expect(listener).not.toHaveBeenCalled();
      expect(history.locationUrl).toBe('/still-alive');
    },
  );
}

test('a native traversal timeout stops at popstate and cannot complete a slow guard', async () => {
  const { router, history, address } = browserSetup(false);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const start = router.route('/start');
  const edit = router.route('/edit', { beforeClose: () => pending });
  await router.start();
  await edit.open();
  let complete = false;
  const navigation = router.back().then((result) => {
    complete = true;
    return result;
  });
  await vi.waitFor(() => expect(edit.isClosing).toBe(true));
  await new Promise((resolve) => setTimeout(resolve, 1050));
  expect(complete).toBe(false);
  expect(history.locationUrl).toBe('/edit');
  release();
  expect(await navigation).toBe(true);
  expect(address()).toBe('/start?q=a#intro');
  expect(start.isOpened).toBe(true);
});

for (const hash of [false, true]) {
  test(
    (hash ? 'hash' : 'browser') + ' restores a pending POP on detach, supersession or disposal',
    async () => {
      const { router, history, address, prefix } = browserSetup(hash);
      const pending = new Promise<boolean>(() => {});
      let guarded = false;
      const start = router.route('/start', { beforeOpen: () => (guarded ? pending : true) });
      const edit = router.route('/edit');
      const next = router.route('/next');
      await router.start();
      await edit.open();
      const interrupted = router.back();
      expect(await next.open()).toBe(true);
      expect(await interrupted).toBe(false);
      expect(address()).toBe(prefix + '/next');
      expect(await router.back()).toBe(true);
      expect(edit.isOpened).toBe(true);
      guarded = true;
      const blocked = router.back();
      await vi.waitFor(() => expect(start.isOpening).toBe(true));
      expect(await next.open()).toBe(true);
      expect(await blocked).toBe(false);
      expect(address()).toBe(prefix + '/next');
      await router.back();
      const detached = router.back();
      await vi.waitFor(() => expect(start.isOpening).toBe(true));
      router.destroy();
      expect(await detached).toBe(false);
      expect(address()).toBe(prefix + '/edit');
      expect(history.locationUrl).toBe('/edit');
      expect(await history.forward()).toBe(true);
    },
  );
}

test('disposing the shared history releases activated routes, every callback runs on a committed change', async () => {
  const history = createMemoryHistory();
  const router = createRouter({ history });
  const cleanup = vi.fn();
  const page = router.route('/page', { afterOpen: () => cleanup });
  router.route('/page', {
    afterOpen() {
      throw Error('hook');
    },
  });
  await router.start();
  const seen = vi.fn();
  history.listen(() => {
    throw Error('listener');
  });
  history.listen(seen);
  await expect(page.open()).rejects.toThrow(AggregateError);
  expect(seen).toHaveBeenCalledOnce();
  expect(history.locationUrl).toBe('/page');
  expect(page.isOpened).toBe(true);
  history.destroy();
  expect(page.isOpened).toBe(false);
  expect(cleanup).toHaveBeenCalledOnce();
  expect(await router.start()).toBe(false);
});

for (const hash of [false, true]) {
  test(
    (hash ? 'hash' : 'browser') + ' only starts the latest traversal queued during rollback',
    async () => {
      const { history, router, address, prefix } = browserSetup(hash);
      router.route('/:id');
      await router.start();
      await history.push('/a');
      await history.push('/b');
      await history.push('/c');
      expect(await router.back()).toBe(true);
      const changes: string[] = [];
      history.listen(({ location }) => changes.push(location.pathname));
      const moves = await Promise.all([router.back(), router.back(), router.forward()]);
      expect(moves).toEqual([false, false, true]);
      expect(changes).toEqual(['/c']);
      expect(history.locationUrl).toBe('/c');
      expect(address()).toBe(prefix + '/c');

      const pending = router.back();
      router.destroy();
      expect(await pending).toBe(false);
      expect(changes).toEqual(['/c']);
      expect(address()).toBe(prefix + '/c');
      expect(await history.back()).toBe(true);
      expect(history.locationUrl).toBe('/b');
    },
  );
}

test('a redirect chain on Back only writes the final destination at the traversed index', async () => {
  const history = createMemoryHistory({ initialEntries: ['/first', '/locked', '/last'] });
  const router = createRouter({ history });
  router.route('/locked', { beforeOpen: () => ({ url: '/check', replace: false }) });
  router.route('/check', { beforeOpen: () => ({ url: '/denied', replace: true }) });
  const denied = router.route('/denied');
  try {
    await router.start();
    expect(await router.back()).toBe(true);
    expect(denied.isOpened).toBe(true);
    expect(history.index).toBe(1);
    expect(history.action).toBe('REPLACE');
    expect(await router.forward()).toBe(true);
    expect(history.locationUrl).toBe('/last');
  } finally {
    history.destroy();
  }
});

test('refusing Back to an entry created before the router preserves the whole browser stack', async () => {
  const dom = new JSDOM('', { url: 'https://example.org/one' });
  const browser = dom.window as unknown as Window;
  browser.history.pushState({ id: 2 }, '', '/two');
  browser.history.pushState({ id: 3 }, '', '/three');
  const history = createBrowserHistory({ window: browser });
  const router = createRouter({ history });
  let dirty = true;
  router.route('/three', { beforeClose: () => !dirty });
  try {
    await router.start();
    expect(await router.back()).toBe(false);
    expect(browser.location.pathname).toBe('/three');
    expect(history.location.state).toEqual({ id: 3 });
    dirty = false;
    expect(await router.back()).toBe(true);
    expect(browser.location.pathname).toBe('/two');
    expect(history.location.state).toEqual({ id: 2 });
    expect(await router.back()).toBe(true);
    expect(browser.location.pathname).toBe('/one');
    expect(await router.go(2)).toBe(true);
    expect(browser.location.pathname).toBe('/three');
  } finally {
    history.destroy();
    dom.window.close();
  }
});

test('the owning scope releases the blocker, history listener and tracked reads together', async () => {
  const owner = createInjector();
  const dirty = observable.box(true);
  const history = createMemoryHistory();
  const when = vi.fn(dirty.get);
  const stop = owner.run(() => blockHistoryWhile(when, history));
  expect(history.blockersCount).toBe(1);
  owner.destroy();
  expect(history.blockersCount).toBe(0);
  dirty.set(false);
  dirty.set(true);
  expect(when).toHaveBeenCalledOnce();
  expect(await history.push('/new')).toBe(true);
  history.destroy();
  stop();
});

test('routing publishes location, params and guard transitions inside actions', async () => {
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
  configure({ enforceActions: 'always' });
  try {
    const state = { from: ['/a'] };
    const history = createMemoryHistory();
    const router = createRouter({ history });
    const page = router.route('/files');
    const child = page.extend('one');
    const overlay = router.virtual<{ tags: string[] }>();
    await router.start();
    await router.navigate({ url: '/files/one', state });
    expect(child.isOpened).toBe(true);
    expect(history.location.state).toBe(state);
    const params = { tags: ['one'] };
    await overlay.open({ params });
    expect(overlay.params).toBe(params);
    await overlay.close();
    child.destroy();
    await router.ready;
    router.destroy();
    history.destroy();
    expect(warning).not.toHaveBeenCalled();
  } finally {
    configure({ enforceActions: 'never' });
    warning.mockRestore();
  }
});
