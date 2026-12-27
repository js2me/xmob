import { autorun } from '@xmob/core';
import { createInjector } from '@xmob/core/di';
import { createModule } from '@xmob/core/modules';
import { signal } from '@xmob/core/signals';
import { createMemoryHistory, createRouter, type GuardResult } from '@xmob/routing';
import { expect, onTestFinished, test, vi } from 'vitest';

function gate<T>() {
  let resolve!: (result: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function setup(url = '/') {
  const history = createMemoryHistory({ initialEntries: [url] });
  const router = createRouter({ history });
  onTestFinished(() => {
    router.destroy();
    history.destroy();
  });
  return { router, history };
}

test('all guards run first, in depth then registration order, and one refusal keeps the old branch', async () => {
  const { router, history } = setup('/a/1');
  const events: string[] = [];
  const allow = gate<boolean>();
  const a = router.route('/a', {
    beforeClose() {
      events.push('leave a');
    },
    afterClose() {
      events.push('closed a');
    },
  });
  const one = a.extend('/:id', {
    beforeClose() {
      events.push('leave child');
    },
    afterClose() {
      events.push('closed child');
    },
  });
  const b = router.route('/b', {
    beforeOpen() {
      events.push('check b');
    },
    afterOpen() {
      events.push('opened b');
    },
  });
  const child = b.extend('/:id', {
    beforeOpen() {
      events.push('check child');
    },
    afterOpen() {
      events.push('opened child');
    },
  });
  let reject = true;
  const also = router.route('/b/2', {
    beforeOpen() {
      events.push('check sibling');
      if (reject) return allow.promise;
    },
    afterOpen() {
      events.push('opened sibling');
    },
  });
  await router.start();
  const old = one.signal;
  const seen: string[] = [];
  const stop = autorun(() => {
    seen.push(
      [
        router.location.pathname,
        a.isOpened,
        one.isOpened,
        b.isOpened,
        child.isOpened,
        also.isOpened,
      ].join(' '),
    );
  });
  const first = child.open({ params: { id: 2 } });
  expect(one.isClosing).toBe(true);
  expect(b.isOpening).toBe(true);
  expect(a.isOpened).toBe(true);
  expect(child.params).toBeNull();
  allow.resolve(false);
  expect(await first).toBe(false);
  expect(old?.aborted).toBe(false);
  expect(one.isClosing).toBe(false);
  expect(b.isOpening).toBe(false);
  expect(history.index).toBe(0);
  expect(events).toEqual(['leave child', 'leave a', 'check b', 'check sibling']);
  expect(seen).toEqual(['/a/1 true true false false false']);
  events.length = 0;
  reject = false;
  expect(await child.open({ params: { id: 2 } })).toBe(true);
  expect(events).toEqual([
    'leave child',
    'leave a',
    'check b',
    'check sibling',
    'check child',
    'closed child',
    'closed a',
    'opened b',
    'opened sibling',
    'opened child',
  ]);
  expect(seen).toEqual(['/a/1 true true false false false', '/b/2 false false true true true']);
  expect(old?.aborted).toBe(true);
  stop();
});

test('guard redirects do not publish the protected page, retain pending flags or loop', async () => {
  const { router, history } = setup('/private');
  const shown = vi.fn();
  const auth = router.route('/login');
  const redirect = router.route('/private', {
    beforeOpen: async () => ({ url: '/login', replace: true, state: 'guard' }),
    afterOpen: shown,
  });
  const loop = router.route('/loop', { beforeOpen: () => ({ url: '/again' }) });
  const again = router.route('/again', { beforeOpen: () => ({ url: '/loop' }) });
  const seen: string[] = [];
  history.listen(({ location }) => seen.push(location.pathname));
  expect(await router.start()).toBe(true);
  expect(auth.isOpened).toBe(true);
  expect(redirect.isOpened).toBe(false);
  expect(redirect.isOpening).toBe(false);
  expect(shown).not.toHaveBeenCalled();
  expect(seen).toEqual(['/login']);
  expect(history.index).toBe(0);
  expect(history.location.state).toBe('guard');
  await expect(loop.open()).rejects.toThrow(/redirect loop/);
  expect(loop.isOpening || again.isOpening || auth.isClosing).toBe(false);
  expect(history.locationUrl).toBe('/login');
  expect(await router.navigate({ url: '/' })).toBe(true);
  expect(await history.push('/private')).toBe(true);
  expect(history.locationUrl).toBe('/login');
  expect(history.index).toBe(1);
});

test('new navigation settles obsolete calls without waiting for a late guard or committing its redirect', async () => {
  const { router, history } = setup();
  const requests = [gate<GuardResult>(), gate<GuardResult>()];
  const signals: AbortSignal[] = [];
  const slow = router.route('/slow/:id', {
    beforeOpen: ({ signal }) => {
      const request = requests[signals.length];
      signals.push(signal);
      return request.promise;
    },
  });
  const fast = router.route('/fast');
  await router.start();
  const first = slow.open({ params: { id: 1 } });
  const second = slow.open({ params: { id: 2 } });
  expect(await first).toBe(false);
  expect(signals[0].aborted).toBe(true);
  expect(slow.isOpening).toBe(true);
  expect(await fast.open()).toBe(true);
  expect(await second).toBe(false);
  expect(signals[1].aborted).toBe(true);
  requests[0].resolve({ url: '/late' });
  requests[1].reject(new Error('late rejection'));
  await Promise.resolve();
  expect(history.index).toBe(1);
  expect(history.locationUrl).toBe('/fast');
  expect(slow.isOpening).toBe(false);
});

test('a thrown guard rejects navigation, a declined POP restores memory position and can be retried', async () => {
  const { router, history } = setup('/first');
  let dirty = true;
  const first = router.route('/first');
  const edit = router.route('/edit', { beforeClose: () => !dirty });
  const broken = router.route('/broken', {
    beforeOpen: () => {
      throw Error('bad guard');
    },
  });
  await router.start();
  await edit.open();
  expect(await router.back()).toBe(false);
  expect(edit.isOpened).toBe(true);
  expect(edit.isClosing).toBe(false);
  expect(history.index).toBe(1);
  dirty = false;
  await expect(broken.open()).rejects.toThrow('bad guard');
  expect(history.index).toBe(1);
  expect(broken.isOpening).toBe(false);
  expect(await router.back()).toBe(true);
  expect(first.isOpened).toBe(true);
});

test('updates retain one activation signal, disconnect a module on close and clean up once', async () => {
  const { router } = setup();
  const root = createInjector();
  const host = createModule(root);
  const unmount = vi.fn();
  const mount = vi.fn(() => unmount);
  const events: string[] = [];
  const project = router.route('/projects/:id', {
    afterOpen({ params, signal }) {
      events.push('open ' + params.id);
      const connection = host.connect('project', () => ({ mount }));
      signal.addEventListener('abort', connection.disconnect, { once: true });
      return () => {
        events.push('cleanup');
      };
    },
    afterUpdate({ params, signal }) {
      expect(signal).toBe(project.signal);
      events.push('update ' + params.id);
    },
    afterClose({ signal }) {
      expect(signal.aborted).toBe(true);
      events.push('close');
    },
  });
  await router.start();
  await project.open({ params: { id: 1 } });
  const lifetime = project.signal;
  await project.update({ params: { id: 2 } });
  await router.query.update({ tab: 'main' });
  expect(lifetime).toBe(project.signal);
  expect(mount).toHaveBeenCalledOnce();
  expect(unmount).not.toHaveBeenCalled();
  await router.navigate({ url: '/away' });
  expect(unmount).toHaveBeenCalledOnce();
  expect(events).toEqual(['open 1', 'update 2', 'update 2', 'cleanup', 'close']);
  await project.open({ params: { id: 3 } });
  expect(project.signal).not.toBe(lifetime);
  router.destroy();
  root.destroy();
  expect(unmount).toHaveBeenCalledTimes(2);
});

test('disposing an in-flight route or its router aborts the guard and releases siblings even on cleanup errors', async () => {
  const { router, history } = setup('/home');
  const ctrl = new AbortController();
  const cleaned = vi.fn();
  router.route('/home', {
    afterOpen: () => () => {
      throw Error('cleanup');
    },
  });
  router.route('/home', { afterOpen: () => cleaned });
  const pending = gate<boolean>();
  let guard: AbortSignal | undefined;
  const route = router.route('/pending', {
    signal: ctrl.signal,
    beforeOpen: ({ signal }) => {
      guard = signal;
      return pending.promise;
    },
  });
  await router.start();
  const result = route.open();
  ctrl.abort();
  expect(await result).toBe(false);
  expect(guard?.aborted).toBe(true);
  await router.ready;
  expect(history.locationUrl).toBe('/home');
  expect(() => router.destroy()).toThrow('cleanup');
  expect(cleaned).toHaveBeenCalledOnce();
  expect(await history.push('/freed')).toBe(true);
  pending.resolve(true);
  expect(history.locationUrl).toBe('/freed');
});

test('virtual routes can be manual or controlled by a query field and Back', async () => {
  const { router, history } = setup('/');
  let dirty = true;
  const opened = vi.fn();
  const closed = vi.fn();
  const dialog = router.virtual<{ id: number }>({
    beforeClose: () => !dirty,
    afterOpen: opened,
    afterClose: closed,
  });
  const filter = router.virtual({
    checkOpened: (route) => route.query.dialog === 'filter',
    open: () => router.query.update({ dialog: 'filter' }),
    close: () => router.query.delete(['dialog']),
  });
  await router.start();
  expect(await dialog.open({ params: { id: 8 } })).toBe(true);
  expect(router.isNotFound).toBe(true);
  expect(dialog.params).toEqual({ id: 8 });
  expect(await dialog.close()).toBe(false);
  expect(dialog.isOpened).toBe(true);
  dirty = false;
  expect(await dialog.close()).toBe(true);
  expect(dialog.isOpened).toBe(false);
  expect(dialog.params).toBeNull();
  expect(opened).toHaveBeenCalledOnce();
  expect(closed).toHaveBeenCalledOnce();
  expect(history.index).toBe(0);
  expect(await filter.open()).toBe(true);
  expect(filter.isOpened).toBe(true);
  expect(history.locationUrl).toBe('/?dialog=filter');
  expect(await router.back()).toBe(true);
  expect(filter.isOpened).toBe(false);
  expect(await router.forward()).toBe(true);
  expect(filter.isOpened).toBe(true);
  expect(await filter.close()).toBe(true);
  expect(history.locationUrl).toBe('/');
});

test('reactive virtual routes unsubscribe and late manual work is cancelled', async () => {
  const { router } = setup();
  const visible = signal(true);
  const close = vi.fn();
  const modal = router.virtual({ checkOpened: () => visible(), afterClose: close });
  const wait = gate<boolean>();
  const manual = router.virtual({ beforeOpen: () => wait.promise });
  await router.start();
  expect(modal.isOpened).toBe(true);
  visible.set(false);
  expect(close).toHaveBeenCalledOnce();
  modal.destroy();
  visible.set(true);
  expect(modal.isOpened).toBe(false);
  const open = manual.open();
  expect(manual.isOpening).toBe(true);
  manual.destroy();
  expect(await open).toBe(false);
  wait.resolve(true);
  expect(manual.isOpening).toBe(false);
});

test('a reactive query switches keys by route and releases the last subscriber on exit', async () => {
  const { query, createQueryClient } = await import('@xmob/queries');
  const client = createQueryClient();
  const { router } = setup('/projects/1');
  const route = router.route('/projects/:id');
  const calls: { id: string; signal: AbortSignal }[] = [];
  const details = query(() => {
    const id = route.params?.id;
    if (!route.isOpened || !id) return null;
    return {
      client,
      key: ['project', id],
      fn: ({ signal }) => {
        calls.push({ id, signal });
        return new Promise<string>(() => {});
      },
    };
  });
  try {
    await router.start();
    expect(calls.map((call) => call.id)).toEqual(['1']);
    await route.update({ query: { tab: 'info' } });
    expect(calls).toHaveLength(1);
    await route.update({ params: { id: 2 } });
    expect(calls.map((call) => call.id)).toEqual(['1', '2']);
    expect(calls[0].signal.aborted).toBe(true);
    expect(calls[1].signal.aborted).toBe(false);
    await router.navigate({ url: '/' });
    expect(calls[1].signal.aborted).toBe(true);
  } finally {
    details.destroy();
    client.destroy();
  }
});

test('start awaits initial virtual guards and reversing a reactive predicate aborts stale work', async () => {
  const { router } = setup('/?preview=yes');
  const load = gate<boolean>();
  const later = gate<boolean>();
  const visible = signal(true);
  const checks: AbortSignal[] = [];
  const preview = router.virtual({
    checkOpened: ({ query }) => visible() && query.preview === 'yes',
    beforeOpen: ({ signal }) => {
      checks.push(signal);
      return checks.length === 1 ? load.promise : later.promise;
    },
  });
  let ready = false;
  const startup = router.start().then(() => {
    ready = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  expect(ready).toBe(false);
  expect(preview.isOpening).toBe(true);
  load.resolve(true);
  await startup;
  expect(preview.isOpened).toBe(true);
  visible.set(false);
  expect(preview.isOpened).toBe(false);
  visible.set(true);
  expect(preview.isOpening).toBe(true);
  visible.set(false);
  expect(checks[1].aborted).toBe(true);
  expect(preview.isOpening).toBe(false);
  later.resolve(true);
  await Promise.resolve();
  expect(preview.isOpened).toBe(false);
});

test('a query-controlled overlay can veto Back without publishing any intermediate state', async () => {
  const { router, history } = setup('/shop');
  const check = gate<boolean>();
  const events: string[] = [];
  const page = router.route('/shop');
  const overlay = router.virtual({
    checkOpened: ({ query }) => query.dialog === 'cart',
    beforeOpen({ query }) {
      expect(query.dialog).toBe('cart');
      events.push('check');
    },
    beforeClose({ location, query }) {
      expect(location.search).toBe('');
      expect(query.dialog).toBe('cart');
      return check.promise;
    },
    afterOpen() {
      events.push('open');
    },
    afterUpdate() {
      events.push('update');
    },
    afterClose() {
      events.push('close');
    },
  });
  await router.start();
  const state: unknown[] = [];
  const stop = autorun(() => {
    state.push([history.locationUrl, page.isOpened, overlay.isOpened]);
  });
  expect(await router.query.update({ dialog: 'cart' })).toBe(true);
  expect(events).toEqual(['check', 'open']);
  const active = overlay.signal;
  const go = router.back();
  expect(overlay.isClosing).toBe(true);
  expect(history.locationUrl).toBe('/shop?dialog=cart');
  check.resolve(false);
  expect(await go).toBe(false);
  expect(history.index).toBe(1);
  expect(overlay.isClosing).toBe(false);
  expect(overlay.signal).toBe(active);
  expect(active?.aborted).toBe(false);
  expect(state).toEqual([
    ['/shop', true, false],
    ['/shop?dialog=cart', true, true],
  ]);
  await router.query.update({ sort: 'name' });
  expect(events).toEqual(['check', 'open', 'update']);
  stop();
});

test('query overlay guards share the navigation signal, redirect and dispose pending work', async () => {
  const { router, history } = setup('/');
  const signals: AbortSignal[] = [];
  const blocked = gate<boolean>();
  const overlay = router.virtual({
    checkOpened: ({ query }) => !!query.dialog,
    beforeOpen({ query, signal }) {
      signals.push(signal);
      if (query.dialog === 'restricted') return { url: '/login' };
      return blocked.promise;
    },
  });
  const login = router.route('/login');
  await router.start();
  const pending = router.query.update({ dialog: 'slow' });
  expect(overlay.isOpening).toBe(true);
  expect(await router.query.update({ dialog: 'restricted' })).toBe(true);
  expect(await pending).toBe(false);
  expect(signals[0].aborted).toBe(true);
  expect(login.isOpened).toBe(true);
  expect(overlay.isOpening || overlay.isOpened).toBe(false);
  expect(history.locationUrl).toBe('/login');
  const second = router.query.update({ dialog: 'slow' });
  overlay.destroy();
  expect(await second).toBe(false);
  expect(signals[2].aborted).toBe(true);
  await router.ready;
  blocked.resolve(true);
  expect(history.locationUrl).toBe('/login');
  expect(overlay.isOpened).toBe(false);
});

test('direct links and late registrations await overlay guards before activating matching routes', async () => {
  const { router } = setup('/shop?cart=1');
  const opening = gate<boolean>();
  const page = router.route('/shop');
  const cart = router.virtual({
    checkOpened: ({ query }) => query.cart === '1',
    beforeOpen: () => opening.promise,
  });
  const ready = router.start();
  await Promise.resolve();
  await Promise.resolve();
  expect(page.isOpened).toBe(false);
  expect(cart.isOpening).toBe(true);
  opening.resolve(true);
  expect(await ready).toBe(true);
  expect(router.matches).toEqual([page, cart]);
  const other = gate<boolean>();
  const late = router.virtual({ checkOpened: () => true, beforeOpen: () => other.promise });
  expect(late.isOpening).toBe(true);
  other.resolve(true);
  expect(await router.ready).toBe(true);
  expect(router.matches).toEqual([page, cart, late]);
});

test('one refused overlay guard prevents the initial page from partially opening', async () => {
  const { router } = setup('/shop?cart=1');
  const page = router.route('/shop');
  const cart = router.virtual({
    checkOpened: ({ query }) => query.cart === '1',
    beforeOpen: () => false,
  });
  expect(await router.start()).toBe(false);
  expect(router.matches).toEqual([]);
  expect(page.isOpened || cart.isOpened || page.isOpening || cart.isOpening).toBe(false);
  expect(await page.open()).toBe(true);
  expect(page.isOpened).toBe(true);
});
