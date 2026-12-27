import { autorun, reaction } from '@xmob/core';
import {
  buildSearchString,
  codecs,
  createMemoryHistory,
  createQueryParams,
  createRouter,
  parseSearchString,
  type QueryCodec,
} from '@xmob/routing';
import { expect, expectTypeOf, test } from 'vitest';

test('URLSearchParams round trips repeated keys, arbitrary names, special characters, and empty values', () => {
  const text = buildSearchString({
    q: 'two words+&',
    tag: ['a,b', 'тест', ''],
    flag: false,
    a: 0,
    drop: null,
    skip: undefined,
    empty: [],
    ['__proto__']: 'safe',
    constructor: 'value',
  });
  expect(text).toBe(
    '?q=two+words%2B%26&tag=a%2Cb&tag=%D1%82%D0%B5%D1%81%D1%82&tag=&flag=false&a=0&__proto__=safe&constructor=value',
  );
  const data = parseSearchString(text);
  expect(data.tag).toEqual(['a,b', 'тест', '']);
  expect(data.q).toBe('two words+&');
  expect(data.__proto__).toBe('safe');
  expect(data.constructor).toBe('value');
  expect(Object.getPrototypeOf(data)).toBeNull();
  expect(buildSearchString(data)).toBe(text);
  expect(buildSearchString({ remove: undefined })).toBe('');
  expect(parseSearchString('a&a=1&b=%E2%9C%93')).toEqual({ a: ['', '1'], b: '✓' });
});

test('set replaces, update merges, delete removes, and link generation is pure', async () => {
  const history = createMemoryHistory({ initialEntries: ['/products?old=1#list'] });
  const query = createQueryParams({ history });
  const page = query.param('page', codecs.number(1));
  const seen: number[] = [];
  const stop = autorun(() => {
    seen.push(page.value);
  });
  expect(page.rawValue).toBeUndefined();
  expect(query.createUrl({ extra: 'b' }, '/shop?keep=a#fragment')).toBe(
    '/shop?keep=a&extra=b#fragment',
  );
  expect(page.createUrl(2)).toBe('/products?old=1&page=2#list');
  expect(history.index).toBe(0);
  await page.set(2);
  expect(page.rawValue).toBe('2');
  expect(history.index).toBe(0);
  expect(history.locationUrl).toBe('/products?old=1&page=2#list');
  await query.update({ page: 3, tag: ['books', 'audio'] }, { state: { edit: true } });
  expect(history.index).toBe(1);
  await query.update({ old: null, tag: undefined }, { replace: true });
  expect(history.index).toBe(1);
  expect(history.location.state).toEqual({ edit: true });
  expect(query.data).toEqual({ page: '3' });
  await query.delete(['page']);
  expect(history.locationUrl).toBe('/products#list');
  await query.set({ filter: 'hat', page: 5 });
  expect(history.locationUrl).toBe('/products?filter=hat&page=5#list');
  await query.set({ page: 0 });
  expect(history.locationUrl).toBe('/products?page=0#list');
  await page.set(undefined);
  expect(history.locationUrl).toBe('/products#list');
  await history.back();
  expect(seen).toEqual([1, 2, 3, 1, 5, 0, 1, 5]);
  stop();
  history.destroy();
});

test('typed fields share serialization and defaults with route schemas', async () => {
  const history = createMemoryHistory({
    initialEntries: [
      '/list?n=oops&bool=unknown&date=invalid&json=%7B&enum=wrong&list=1&list=no',
    ],
  });
  const router = createRouter({ history });
  const custom: QueryCodec<number> = {
    parse: (text) => (typeof text === 'string' ? parseInt(text, 16) : 0),
    serialize: (number) => number.toString(16),
  };
  const route = router.route('/list', {
    query: {
      n: codecs.number(10),
      bool: codecs.boolean(true),
      date: codecs.date(),
      json: codecs.json<{ ok: boolean }>(),
      enum: codecs.enum(['first', 'last'], 'first'),
      list: codecs.array(codecs.number()),
      str: codecs.string(),
      custom,
    },
  });
  expectTypeOf(route.query.bool).toEqualTypeOf<boolean>();
  expectTypeOf(route.query.date).toEqualTypeOf<Date | undefined>();
  expectTypeOf(route.query.str).toEqualTypeOf<string | undefined>();
  expectTypeOf(route.query.json).toEqualTypeOf<{ ok: boolean } | undefined>();
  expectTypeOf(route.query.enum).toEqualTypeOf<'first' | 'last'>();
  expectTypeOf(route.query.list).toEqualTypeOf<number[]>();
  await router.start();
  expect(route.query).toEqual({
    n: 10,
    bool: true,
    date: undefined,
    json: undefined,
    enum: 'first',
    list: [],
    str: undefined,
    custom: 0,
  });
  const date = new Date('2026-11-01T00:00:00Z');
  await route.open({
    query: {
      n: 0,
      bool: false,
      date,
      json: { ok: true },
      enum: 'last',
      list: [3, 5],
      str: '',
      custom: 255,
    },
  });
  expect(route.query).toEqual({
    n: 0,
    bool: false,
    date,
    json: { ok: true },
    enum: 'last',
    list: [3, 5],
    str: '',
    custom: 255,
  });
  expect(router.query.data.custom).toBe('ff');
  const field = router.query.param('custom', custom);
  const changes: number[] = [];
  const dispose = reaction(
    () => field.value,
    (value) => {
      changes.push(value);
    },
  );
  await field.set(16);
  expect(route.query.custom).toBe(16);
  expect(router.query.data.custom).toBe('10');
  await route.update({ query: { list: [], json: undefined, n: null, custom: 8 } });
  expect(route.query.list).toEqual([]);
  expect(router.query.data.list).toBeUndefined();
  expect(route.query.json).toBeUndefined();
  expect(route.query.n).toBe(10);
  expect(changes).toEqual([16, 8]);
  dispose();
  router.destroy();
  history.destroy();
});

test('query writes use navigation guards, malformed codecs reject without changing the URL', async () => {
  const router = createRouter();
  const route = router.route('/', {
    query: { page: codecs.number(1) },
    beforeOpen: ({ query }) => query.page < 4,
  });
  await router.start();
  const page = router.query.param('page', codecs.number(1));
  expect(await page.set(4)).toBe(false);
  expect(route.query.page).toBe(1);
  expect(await page.set(3)).toBe(true);
  const dates = router.query.param('day', codecs.date());
  await expect(dates.set(new Date('invalid'))).rejects.toThrow();
  expect(router.history.locationUrl).toBe('/?page=3');
  expect(codecs.boolean().parse('0')).toBe(false);
  expect(codecs.boolean().parse('true')).toBe(true);
  expect(codecs.number().parse(' ')).toBeUndefined();
  expect(codecs.number().parse('Infinity')).toBeUndefined();
  expect(codecs.enum(['low', 'high']).parse('nope')).toBeUndefined();
  router.destroy();
});

test('standalone URL reads share decoded snapshots without keeping a subscription alive', async () => {
  const history = createMemoryHistory({ initialEntries: ['/list?tag=one&tag=two'] });
  const query = createQueryParams({ history });
  const tags = query.param('tag', codecs.array(codecs.string()));
  const data = query.data;
  const value = tags.value;
  expect(query.data).toBe(data);
  expect(tags.value).toBe(value);
  await history.push('/other?tag=one&tag=two');
  expect(query.data).toBe(data);
  expect(tags.value).toBe(value);
  await tags.set(['three']);
  expect(tags.value).toEqual(['three']);
  history.destroy();
});
