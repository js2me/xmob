import { autorun, observable, reaction } from '@xmob/core';
import { createInjector } from '@xmob/core/di';
import { createMemoryHistory, createRouter, ROUTER, type Router } from '@xmob/routing';
import { expect, expectTypeOf, onTestFinished, test, vi } from 'vitest';
import { z } from 'zod';

function setup(url = '/', baseUrl?: string) {
  const history = createMemoryHistory({ initialEntries: [url] });
  const router = createRouter({ history, baseUrl });
  onTestFinished(() => {
    router.destroy();
    history.destroy();
  });
  return { history, router };
}

test('a single options object types every inherited path segment and query field', () => {
  const { router } = setup();
  const org = router.route('/orgs/:orgId', { query: { page: z.coerce.number().default(1) } });
  const file = org.extend('/files{/:fileId}', {
    query: {
      tab: z.enum(['info', 'changes']).optional(),
      tags: z.array(z.string()).default([]),
    },
    meta: { title: 'Files' },
    beforeOpen({ params, query }) {
      expectTypeOf(params.orgId).toEqualTypeOf<string>();
      expectTypeOf(query.page).toEqualTypeOf<number>();
    },
  });
  expectTypeOf(file.pathDeclaration).toEqualTypeOf<'/orgs/:orgId/files{/:fileId}'>();
  expectTypeOf(file.params).toEqualTypeOf<{ orgId: string; fileId?: string } | null>();
  expectTypeOf(file.meta.title).toEqualTypeOf<string>();
  expectTypeOf(file.query.page).toEqualTypeOf<number>();
  expectTypeOf(file.query.tab).toEqualTypeOf<'info' | 'changes' | undefined>();
  expectTypeOf(file.query.tags).toEqualTypeOf<string[]>();
  const rest = org.extend('/path/*rest');
  expectTypeOf(rest.params).toEqualTypeOf<{ orgId: string; rest: string[] } | null>();
  const profile = router.route('/profile{/:tab}');
  const modal = router.virtual<{ id: number }>();
  const group = router.group({ file }, { index: file });
  const strict = () => {
    void profile.open();
    void file.open({ params: { orgId: 5 }, query: { tags: ['x'], tab: 'info' } });
    void file.update({ params: { fileId: 1 }, query: { page: null } });
    void group.open({ params: { orgId: 1 } });
    // @ts-expect-error The parent requires orgId
    void file.open();
    // @ts-expect-error The inherited path parameter is required
    file.createUrl({ params: { fileId: 2 } });
    // @ts-expect-error An enum restricts writes
    void file.update({ query: { tab: 'new' } });
    // @ts-expect-error The parent query schema is inherited
    void file.open({ params: { orgId: 'a' }, query: { page: '1' } });
    // @ts-expect-error No unknown query fields on a route with a schema
    void file.update({ query: { order: 'asc' } });
    // @ts-expect-error Wildcards consume arrays
    rest.createUrl({ params: { orgId: 'a', rest: 'x' } });
    // @ts-expect-error The index route's arguments remain required
    void group.open();
    // @ts-expect-error Virtual route parameters can be required too
    void modal.open();
    // @ts-expect-error URL options are not navigation options
    profile.createUrl({ replace: true });
  };
  expectTypeOf(strict).toBeFunction();
});

test('start is explicit and idempotent, deep links activate every match and parent in one batch', async () => {
  const { router, history } = setup('/users/new?tab=files&page=2');
  const log: string[] = [];
  const users = router.route('/users', {
    afterOpen() {
      log.push('parent');
    },
  });
  const user = users.extend('/:id', {
    query: { tab: z.enum(['profile', 'files']).optional(), page: z.coerce.number().default(1) },
    afterOpen() {
      log.push('child');
    },
  });
  const special = router.route('/users/new', {
    afterOpen() {
      log.push('special');
    },
  });
  const seen: unknown[] = [];
  const stop = autorun(() => {
    seen.push([
      router.location.pathname,
      users.isOpened,
      user.params?.id,
      user.query.page,
      special.isOpened,
    ]);
  });
  expect(log).toEqual([]);
  expect(router.matches).toEqual([]);
  const start = router.start();
  expect(router.start()).toBe(start);
  expect(await start).toBe(true);
  expect(log).toEqual(['parent', 'special', 'child']);
  expect(router.matches).toEqual([users, special, user]);
  expect(users.hasOpenedChildren).toBe(true);
  expect(users.path).toBe('/users');
  expect(user.query.tab).toBe('files');
  expect(await user.open({ params: { id: 42 }, query: { tab: 'files', page: 2 } })).toBe(true);
  expect(history.locationUrl).toBe('/users/42?tab=files&page=2');
  expect(user.params).toEqual({ id: '42' });
  await user.update({ query: { page: 3 } });
  expect(history.index).toBe(1);
  expect(history.locationUrl).toBe('/users/42?tab=files&page=3');
  expect(user.createUrl({ params: { id: 15 } })).toBe('/users/15');
  expect(seen).toEqual([
    ['/users/new', false, undefined, 2, false],
    ['/users/new', true, 'new', 2, true],
    ['/users/42', true, '42', 2, false],
    ['/users/42', true, '42', 3, false],
  ]);
  stop();
  await router.navigate({ url: '/users/42/not-declared' });
  expect(users.isPathMatched).toBe(true);
  expect(user.isPathMatched).toBe(true);
  expect(users.isOpened).toBe(false);
  expect(users.params).toBeNull();
  expect(router.isNotFound).toBe(true);
  expect(router.matches).toEqual([]);
  expect(await user.update({ query: { tab: 'files' } })).toBe(false);
  expect(await router.back()).toBe(true);
  expect(router.isNotFound).toBe(false);
  expect(await router.forward()).toBe(true);
  expect(router.isNotFound).toBe(true);
  expect(await router.go(-2)).toBe(true);
  expect(special.isOpened).toBe(true);
});

test('parameter transforms, optional paths, named rest segments and base URL round trip', async () => {
  const { router, history } = setup('/app', '/app/');
  const root = router.route('/');
  const project = root.extend('/projects/:id', {
    params: ({ id }) => /^\d+$/.test(id) && { projectId: Number(id) },
  });
  expectTypeOf(project.params).toEqualTypeOf<{ projectId: number } | null>();
  const files = project.extend('/files{/*path}');
  const publicRoute = router.route('/public{/:slug}', { baseUrl: '/pages' });
  await router.start();
  expect(root.isOpened).toBe(true);
  await files.open({ params: { id: 7, path: ['a/b', 'résumé', 's p a c e'] } });
  expect(history.locationUrl).toBe(
    '/app/projects/7/files/a%2Fb/r%C3%A9sum%C3%A9/s%20p%20a%20c%20e',
  );
  expect(project.params).toEqual({ projectId: 7 });
  expect(files.params).toEqual({ id: '7', path: ['a/b', 'résumé', 's p a c e'] });
  expect(files.matchPath(history.locationUrl)?.params).toEqual(files.params);
  expect(project.matchPath('/apple/projects/123')).toBeNull();
  expect(project.matchPath('/app/projects/123?x=1')?.params).toEqual({ projectId: 123 });
  expect(project.matchPath('/app/projects/abc')).toBeNull();
  expect(root.isOpened).toBe(true);
  await project.update({ params: { id: 8 } });
  expect(files.params?.id).toBe('8');
  expect(files.params?.path).toEqual(['a/b', 'résumé', 's p a c e']);
  await files.update({ params: { path: undefined } });
  expect(history.locationUrl).toBe('/app/projects/8/files');
  await router.navigate({ url: '/app/projects/not-valid/files' });
  expect(router.isNotFound).toBe(true);
  await router.navigate({ url: '/app/projects/%zz' });
  expect(router.isNotFound).toBe(true);
  expect(publicRoute.createUrl()).toBe('/pages/public');
  await publicRoute.open({ params: { slug: 'a?b#c' } });
  expect(publicRoute.params).toEqual({ slug: 'a?b#c' });
  expect(root.isOpened).toBe(false);
});

test('URL composition preserves state, query and fragment on updates without mutating history for links', async () => {
  const { router, history } = setup('/inbox/5?tag=a&tag=b#start');
  const inbox = router.route('/inbox/:id');
  await router.start();
  expect(
    inbox.createUrl({
      params: { id: 'a b' },
      query: { page: 2 },
      hash: 'list',
      mergeQuery: true,
    }),
  ).toBe('/inbox/a%20b?tag=a&tag=b&page=2#list');
  expect(history.index).toBe(0);
  const state = { from: 'notifications' };
  await router.navigate({
    url: '/inbox/9?limit=3#before',
    query: { tab: 'new' },
    mergeQuery: true,
    hash: '#after',
    state,
  });
  expect(history.locationUrl).toBe('/inbox/9?tag=a&tag=b&limit=3&tab=new#after');
  await inbox.update({ query: { tag: null, page: 12 } });
  expect(history.locationUrl).toBe('/inbox/9?limit=3&tab=new&page=12#after');
  expect(history.location.state).toEqual(state);
  expect(inbox.query.page).toBe('12');
  await inbox.update({ mergeQuery: false, hash: '', query: { page: 1 }, replace: false });
  expect(history.index).toBe(2);
  expect(history.locationUrl).toBe('/inbox/9?page=1');
  await inbox.open({ params: { id: 11 } });
  expect(history.locationUrl).toBe('/inbox/11');
  await expect(router.navigate({ url: 'https://example.org' })).rejects.toThrow();
  await expect(router.navigate({ url: '//example.org' })).rejects.toThrow();
  expect(history.locationUrl).toBe('/inbox/11');
});

test('dynamic registration rechecks the URL, group.open delegates to its index, disposal removes the branch', async () => {
  const { router, history } = setup('/projects/42');
  const home = router.route('/', { index: true });
  await router.start();
  expect(router.isNotFound).toBe(true);
  const parent = router.route('/projects');
  const child = parent.extend('/:id');
  const projects = router.group({ child, parent }, { index: child });
  const empty = router.group([]);
  const all = router.group([empty, router.group([home]), projects]);
  await router.ready;
  expect(parent.children).toEqual([child]);
  expect(child.parent).toBe(parent);
  expect(projects.isOpened).toBe(true);
  expect(all.isOpened).toBe(true);
  expect(empty.canNavigate).toBe(false);
  expect(await empty.open()).toBe(false);
  expect(await all.open()).toBe(true);
  expect(home.isOpened).toBe(true);
  expect(await projects.open({ params: { id: 13 } })).toBe(true);
  expect(child.params?.id).toBe('13');
  const active = child.signal;
  parent.destroy();
  await router.ready;
  expect(active?.aborted).toBe(true);
  expect(await child.open({ params: { id: 3 } })).toBe(false);
  expect(parent.children.length).toBe(0);
  expect(router.isNotFound).toBe(true);
  expect(history.locationUrl).toBe('/projects/13');
  expect(() => child.extend('/nested')).toThrow();
});

test('query schemas inherit Zod fields and can override a parent field', async () => {
  const { router, history } = setup();
  const mode = z
    .codec(z.enum(['yes', 'no']), z.enum(['on', 'off']), {
      decode: (raw) => (raw === 'yes' ? 'on' : 'off'),
      encode: (flag) => (flag === 'on' ? 'yes' : 'no'),
    })
    .default('off');
  const users = router.route('/users', { query: { mode, page: z.string().optional() } });
  const user = users.extend('/:id', {
    query: {
      page: z.coerce.number().default(1),
      active: z.stringbool().default(false),
      ids: z.array(z.coerce.number()).default([]),
    },
  });
  expectTypeOf(user.query.mode).toEqualTypeOf<'on' | 'off'>();
  expectTypeOf(user.query.page).toEqualTypeOf<number>();
  await router.start();
  await user.open({
    params: { id: 1 },
    query: { mode: 'on', page: 2, active: false, ids: [2, 3] },
  });
  expect(history.locationUrl).toBe('/users/1?mode=yes&page=2&active=false&ids=2&ids=3');
  expect(users.query).toEqual({ mode: 'on', page: '2' });
  expect(user.query).toEqual({ mode: 'on', page: 2, active: false, ids: [2, 3] });
  await user.update({ query: { mode: null } });
  expect(user.query.mode).toBe('off');
  expect(router.query.data).not.toHaveProperty('mode');
});

test('checkOpened is local and reactive, visibility changes release only that lifetime', async () => {
  const { router } = setup('/a');
  const visible = observable.box(false);
  const cleanup = vi.fn();
  const other = router.route('/a');
  const route = router.route('/:section', {
    checkOpened: ({ params }) => params.section === 'a' && visible.get(),
    afterOpen: () => cleanup,
  });
  const events: boolean[] = [];
  const stop = reaction(
    () => route.isOpened,
    (value) => {
      events.push(value);
    },
  );
  await router.start();
  expect(router.matches).toEqual([other]);
  visible.set(true);
  const lifetime = route.signal;
  expect(lifetime?.aborted).toBe(false);
  visible.set(false);
  expect(lifetime?.aborted).toBe(true);
  expect(cleanup).toHaveBeenCalledOnce();
  expect(other.isOpened).toBe(true);
  visible.set(true);
  expect(route.signal).not.toBe(lifetime);
  route.destroy();
  visible.set(false);
  visible.set(true);
  expect(events).toEqual([true, false, true, false]);
  expect(cleanup).toHaveBeenCalledTimes(2);
  stop();
});

test('two SSR requests and injected routers have independent histories and deterministic disposal', async () => {
  const left = createInjector();
  const right = createInjector();
  const first = left.get(ROUTER);
  const second = right.get(ROUTER);
  expectTypeOf(first).toEqualTypeOf<Router>();
  expect(first).not.toBe(second);
  expect(left.createChild().get(ROUTER)).toBe(first);
  const a = first.route('/a');
  const b = second.route('/a');
  await Promise.all([first.start(), second.start()]);
  await a.open();
  expect(a.isOpened).toBe(true);
  expect(b.isOpened).toBe(false);
  const life = a.signal;
  left.destroy();
  expect(life?.aborted).toBe(true);
  expect(await first.history.push('/other')).toBe(false);
  expect(await b.open()).toBe(true);
  right.destroy();

  const { router, history } = setup('/users');
  const users = router.route('/users');
  await router.start();
  router[Symbol.dispose]();
  router.destroy();
  expect(users.isOpened).toBe(false);
  expect(await history.push('/next')).toBe(true);
  expect(history.locationUrl).toBe('/next');
});

test('imperative navigation does not subscribe its caller to the router', async () => {
  const { router } = setup('/users/42?tab=files');
  const user = router.route('/users/:id');
  const via = observable.box(0);
  await router.start();
  let runs = 0;
  let task: Promise<boolean> | undefined;
  const stop = autorun(() => {
    const n = via.get();
    if (++runs > 4) return;
    if (n === 0) task = user.open({ params: { id: 1 }, mergeQuery: true });
    else if (n === 1) task = user.update({ params: { id: 2 } });
    else if (n === 2) task = router.query.update({ tab: 'main' });
    else task = router.navigate({ url: '/', mergeQuery: true });
  });
  expect(await task).toBe(true);
  for (let n = 1; n <= 3; n++) {
    via.set(n);
    expect(await task).toBe(true);
  }
  expect(runs).toBe(4);
  expect(router.history.locationUrl).toBe('/?tab=main');
  stop();
});

test('optional ancestors and trailing slashes preserve child paths on parent edits', async () => {
  const { router, history } = setup('/projects/edit/%6fne');
  const projects = router.route('/projects{/:category}');
  const edit = projects.extend('/edit/');
  const item = edit.extend('/:id');
  expectTypeOf(item.pathDeclaration).toEqualTypeOf<'/projects{/:category}/edit/:id'>();
  await router.start();
  expect(item.params).toEqual({ id: 'one' });
  expect(projects.params).toEqual({});
  expect(projects.path).toBe('/projects');
  expect(edit.path).toBe('/projects/edit');
  await projects.update({ params: { category: 'a/b' } });
  expect(history.locationUrl).toBe('/projects/a%2Fb/edit/%6fne');
  expect(projects.params).toEqual({ category: 'a/b' });
  await projects.update({ params: { category: undefined } });
  expect(history.locationUrl).toBe('/projects/edit/%6fne');
  await item.open({ params: { id: 'two' } });
  expect(history.locationUrl).toBe('/projects/edit/two');
});

test('empty root optionals and literal Unicode routes build absolute, round-trippable links', async () => {
  const { router, history } = setup('/outside/area');
  const locale = router.route('/').extend('{/:lang}');
  const news = router.route('новости дня/:id', { baseUrl: 'сайт/' });
  const encoded = router.route('/release%20notes');
  expectTypeOf(locale.pathDeclaration).toEqualTypeOf<'{/:lang}'>();
  expectTypeOf(news.pathDeclaration).toEqualTypeOf<'/новости дня/:id'>();
  expect(locale.pathDeclaration).toBe('{/:lang}');
  expect(locale.createUrl()).toBe('/');
  expect(locale.createUrl({ params: { lang: 'ru' } })).toBe('/ru');
  await router.start();
  await locale.open();
  expect(history.locationUrl).toBe('/');
  expect(locale.params).toEqual({});
  await locale.update({ params: { lang: 'ru' } });
  expect(locale.params).toEqual({ lang: 'ru' });
  await locale.update({ params: { lang: undefined } });
  expect(history.locationUrl).toBe('/');
  await news.open({ params: { id: 'тест' } });
  expect(history.locationUrl).toBe(encodeURI('/сайт/новости дня/тест'));
  expect(news.params).toEqual({ id: 'тест' });
  expect(news.matchPath('/сайт/новости дня/42')?.params.id).toBe('42');
  await encoded.open();
  expect(history.locationUrl).toBe('/release%20notes');
  expect(encoded.isOpened).toBe(true);
});

test('an exact parent match cannot consume an active child as an optional or wildcard parameter', async () => {
  const { router, history } = setup('/projects/edit');
  const projects = router.route('/projects{/:category}');
  const edit = projects.extend('/edit');
  const docs = router.route('/docs{/*path}');
  const preview = docs.extend('/preview');
  await router.start();
  expect(router.matches).toEqual([projects, edit]);
  expect(projects.params).toEqual({});
  expect(projects.path).toBe('/projects');
  await projects.update({ params: { category: 'design' } });
  expect(history.locationUrl).toBe('/projects/design/edit');
  expect(edit.isOpened).toBe(true);
  await preview.open({ params: { path: ['a'] } });
  expect(router.matches).toEqual([docs, preview]);
  expect(docs.params).toEqual({ path: ['a'] });
  await docs.update({ params: { path: ['b', 'c'] } });
  expect(history.locationUrl).toBe('/docs/b/c/preview');
  expect(preview.isOpened).toBe(true);
  preview.destroy();
  await router.ready;
  expect(docs.params).toEqual({ path: ['b', 'c', 'preview'] });
});

test('compound segments, quoted keys and nested optional groups infer the same params they match', async () => {
  const { router, history } = setup();
  const file = router.route('/files/:"user-id"/:name{.:extension}');
  const calendar = router.route('/calendar{/:year{/:month}}');
  expectTypeOf(file.params).toEqualTypeOf<{
    'user-id': string;
    name: string;
    extension?: string;
  } | null>();
  expectTypeOf(calendar.params).toEqualTypeOf<{ year?: string; month?: string } | null>();
  await router.start();
  await file.open({ params: { 'user-id': 42, name: 'notes', extension: 'md' } });
  expect(history.locationUrl).toBe('/files/42/notes.md');
  expect(file.params).toEqual({ 'user-id': '42', name: 'notes', extension: 'md' });
  await file.update({ params: { extension: undefined } });
  expect(history.locationUrl).toBe('/files/42/notes');
  expect(file.params).toEqual({ 'user-id': '42', name: 'notes' });
  await calendar.open();
  expect(calendar.params).toEqual({});
  await calendar.open({ params: { year: 2026, month: 12 } });
  expect(history.locationUrl).toBe('/calendar/2026/12');
  expect(calendar.params).toEqual({ year: '2026', month: '12' });
});
