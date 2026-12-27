import { autorun, reaction } from '@xmob/core';
import {
  buildSearchString,
  createMemoryHistory,
  createQueryParams,
  createRouter,
  parseSearchString,
  type RawValue,
} from '@xmob/routing';
import { expect, expectTypeOf, test } from 'vitest';
import { z } from 'zod';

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
  const page = query.param('page', z.coerce.number().default(1));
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
  const custom = z
    .codec(z.string().regex(/^[a-f0-9]+$/i), z.int(), {
      decode: (text) => parseInt(text, 16),
      encode: (number) => number.toString(16),
    })
    .default(0);
  const json = z.codec(z.string(), z.object({ ok: z.boolean() }), {
    decode(text, ctx) {
      try {
        return JSON.parse(text);
      } catch {
        ctx.issues.push({ code: 'custom', input: text, message: 'Invalid JSON' });
        return z.NEVER;
      }
    },
    encode: (value) => JSON.stringify(value),
  });
  const route = router.route('/list', {
    query: {
      n: z.coerce.number().catch(10),
      bool: z.stringbool().catch(true),
      date: z.coerce.date().optional().catch(undefined),
      json: json.optional().catch(undefined),
      enum: z.enum(['first', 'last']).catch('first'),
      list: z.array(z.coerce.number()).catch([]),
      str: z.string().optional(),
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

test('query writes use navigation guards and reject invalid values without changing the URL', async () => {
  const router = createRouter();
  const route = router.route('/', {
    query: { page: z.coerce.number().default(1) },
    beforeOpen: ({ query }) => query.page < 4,
  });
  await router.start();
  const page = router.query.param('page', z.coerce.number().default(1));
  expect(await page.set(4)).toBe(false);
  expect(route.query.page).toBe(1);
  expect(await page.set(3)).toBe(true);
  const dates = router.query.param('day', z.coerce.date().optional().catch(undefined));
  await expect(dates.set(new Date('invalid'))).rejects.toThrow();
  expect(router.history.locationUrl).toBe('/?page=3');
  await expect(router.navigate({ url: '/?page=oops' })).rejects.toBeInstanceOf(z.ZodError);
  expect(route.query.page).toBe(3);
  expect(router.history.locationUrl).toBe('/?page=3');
  router.destroy();
});

test('standalone URL reads share decoded snapshots without keeping a subscription alive', async () => {
  const history = createMemoryHistory({ initialEntries: ['/list?tag=one&tag=two'] });
  const query = createQueryParams({ history });
  const tags = query.param('tag', z.array(z.string()).default([]));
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

test('raw fields preserve all occurrences without a schema', async () => {
  const history = createMemoryHistory({ initialEntries: ['/?tag=a&tag=b'] });
  const query = createQueryParams({ history });
  const tag = query.param('tag');
  expectTypeOf(tag.value).toEqualTypeOf<RawValue>();
  expect(tag.value).toEqual(['a', 'b']);
  expect(tag.createUrl('one')).toBe('/?tag=one');
  await tag.set(['c', 'd']);
  expect(tag.value).toEqual(['c', 'd']);
  await tag.set(null);
  expect(tag.value).toBeUndefined();
  history.destroy();
});

test('Zod objects retain refinements, infer guard types and validate before committing', async () => {
  const history = createMemoryHistory({ initialEntries: ['/range?min=2&min=9&tag=red'] });
  const router = createRouter({ history });
  const schema = z
    .strictObject({
      min: z.coerce.number().int().default(0),
      max: z.coerce.number().int().default(10),
      tag: z.array(z.enum(['red', 'blue'])).optional(),
      active: z.stringbool().default(false),
    })
    .refine(({ min, max }) => min <= max);
  const seen: number[] = [];
  const route = router.route('/range', {
    query: schema,
    checkOpened({ query }) {
      expectTypeOf(query.active).toEqualTypeOf<boolean>();
      return true;
    },
    beforeOpen({ query }) {
      expectTypeOf(query).toEqualTypeOf<Readonly<z.infer<typeof schema>>>();
      seen.push(query.min);
    },
  });
  expectTypeOf(route.query).toEqualTypeOf<Readonly<z.infer<typeof schema>>>();
  const min = router.query.param('min', schema.shape.min);
  expectTypeOf(min.value).toEqualTypeOf<number>();
  const invalid = () => {
    // @ts-expect-error Writes use the parsed number, even with coerce.
    void min.set('2');
    // @ts-expect-error Only enum values can be written.
    void route.open({ query: { tag: ['green'] } });
    // @ts-expect-error The Zod object's methods are not query parameters.
    route.createUrl({ query: { parse: 'value' } });
    // @ts-expect-error Updates must match the schema.
    void route.update({ query: { active: 'false' } });
  };
  expectTypeOf(invalid).toBeFunction();
  await router.start();
  expect(route.query).toEqual({ min: 2, max: 10, tag: ['red'], active: false });
  expect(min.value).toBe(2);
  expect(route.createUrl({ query: { tag: ['blue', 'red'], active: false } })).toBe(
    '/range?tag=blue&tag=red&active=false',
  );
  await route.update({ query: { min: 4, tag: ['blue', 'red'], active: true } });
  const previous = route.query;
  expect(previous).toEqual({ min: 4, max: 10, tag: ['blue', 'red'], active: true });
  await expect(route.update({ query: { max: 3 } })).rejects.toBeInstanceOf(z.ZodError);
  await expect(min.set(11)).rejects.toBeInstanceOf(z.ZodError);
  await expect(router.query.update({ extra: 'x' })).rejects.toBeInstanceOf(z.ZodError);
  expect(route.query).toBe(previous);
  expect(history.locationUrl).toBe('/range?min=4&tag=blue&tag=red&active=true');
  expect(seen).toEqual([2, 4]);
  router.destroy();
  history.destroy();
});

test('object schemas and field maps compose across nested routes', async () => {
  const router = createRouter();
  const parent = router.route('/search', {
    query: z
      .object({
        page: z.coerce.number().int().positive().default(1),
        order: z.string().default('asc'),
      })
      .refine(({ page }) => page <= 10),
  });
  const child = parent.extend('/items', {
    query: z.looseObject({ order: z.enum(['asc', 'desc']).optional() }),
    beforeOpen({ query }) {
      expectTypeOf(query.page).toEqualTypeOf<number>();
      expectTypeOf(query.order).toEqualTypeOf<'asc' | 'desc' | undefined>();
    },
  });
  const details = child.extend('/:id', {
    query: { id: z.array(z.coerce.number()).default([]) },
  });
  expectTypeOf(details.query.id).toEqualTypeOf<number[]>();
  expectTypeOf(details.query.page).toEqualTypeOf<number>();
  expectTypeOf(details.query.order).toEqualTypeOf<'asc' | 'desc' | undefined>();
  expectTypeOf(details.query.extra).toEqualTypeOf<unknown>();
  const example: typeof details.query = { page: 2, id: [7] };
  const invalid = () => {
    // @ts-expect-error A loose child must preserve the inherited field type.
    void details.update({ query: { page: '2' } });
  };
  expectTypeOf(invalid).toBeFunction();
  await router.start();
  await details.open({ params: { id: 1 }, query: example });
  expect(parent.query).toEqual({ page: 2, order: 'asc' });
  expect(child.query.page).toBe(2);
  expect(child.query.order).toBeUndefined();
  expect(details.query).toEqual({ page: 2, id: [7] });
  await expect(details.update({ query: { page: 11 } })).rejects.toBeInstanceOf(z.ZodError);
  await details.update({ query: { order: 'desc', id: [2, 5] } });
  expect(details.query).toEqual({ page: 2, order: 'desc', id: [2, 5] });
  router.destroy();
});

test('query parameters use the input side of array pipes and preserve Zod encode errors', async () => {
  const history = createMemoryHistory({ initialEntries: ['/?ids=1'] });
  const query = createQueryParams({ history });
  const ids = query.param(
    'ids',
    z
      .codec(z.array(z.string()), z.array(z.number()), {
        decode: (items) => items.map(Number),
        encode: (items) => items.map(String),
      })
      .optional(),
  );
  expect(ids.value).toEqual([1]);
  await ids.set([2, 3]);
  expect(history.locationUrl).toBe('/?ids=2&ids=3');
  expect(ids.value).toEqual([2, 3]);
  const first = query.param('ids', z.string().transform(Number));
  expect(first.value).toBe(2);
  await expect(first.set(4)).rejects.toMatchObject({ name: 'ZodEncodeError' });
  expect(history.locationUrl).toBe('/?ids=2&ids=3');
  history.destroy();
});

test('a rejected parent path cannot impose query requirements on another route', async () => {
  const router = createRouter();
  const org = router.route('/org/:id', {
    params: ({ id }) => /^\d+$/.test(id) && { id },
  });
  const details = org.extend('/details', { query: { key: z.string() } });
  const overview = router.route('/org/public/details');
  await router.start();
  expect(await overview.open()).toBe(true);
  expect(router.matches).toEqual([overview]);
  await expect(details.open({ params: { id: 1 } })).rejects.toBeInstanceOf(z.ZodError);
  expect(router.matches).toEqual([overview]);
  expect(router.history.locationUrl).toBe('/org/public/details');
  router.destroy();
});
