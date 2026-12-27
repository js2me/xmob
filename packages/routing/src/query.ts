import { computed, untracked } from '@xmob/core';
import {
  buildSearchString,
  parseSearchString,
  type QueryInput,
  type RawQuery,
  type RawValue,
} from './search.js';
import { fieldInput, encodeField, type QueryField } from './schema.js';
import type { History } from './history.js';
import { createPath, parsePath } from './url.js';

export interface QueryOptions {
  replace?: boolean;
  state?: unknown;
}

export interface QueryParam<T> {
  readonly name: string;
  readonly value: T;
  readonly rawValue: RawValue;
  set(value: T | null | undefined, options?: QueryOptions): Promise<boolean>;
  createUrl(value: T | null | undefined): string;
}

export interface QueryParams {
  readonly data: RawQuery;
  set(data: QueryInput, options?: QueryOptions): Promise<boolean>;
  update(patch: QueryInput, options?: QueryOptions): Promise<boolean>;
  delete(keys: readonly string[], options?: QueryOptions): Promise<boolean>;
  createUrl(patch: QueryInput, path?: string): string;
  param(name: string): QueryParam<RawValue>;
  param<T>(name: string, schema: QueryField<T>): QueryParam<T>;
}

// Plain reads of a computed value do not retain subscriptions. Reuse the last
// decoded URL value until its source changes, even outside a tracked view.
export function decodeField<T, R>(source: () => T, parse: (input: T) => R) {
  let cached: { input: T; result: R } | undefined;
  return computed(() => {
    const input = source();
    if (!cached || cached.input !== input) cached = { input, result: parse(input) };
    return cached.result;
  });
}

export function createQueryParams({ history }: { history: History }): QueryParams {
  const data = decodeField(() => history.location.search, parseSearchString);

  async function set(values: QueryInput, options: QueryOptions = {}) {
    const current = untracked(() => history.location);
    const state = 'state' in options ? options.state : current.state;
    return history[options.replace ? 'replace' : 'push'](
      { ...current, search: buildSearchString(values) },
      state,
    );
  }
  function update(patch: QueryInput, options?: QueryOptions) {
    return set({ ...untracked(data.get), ...patch }, options);
  }
  function createUrl(patch: QueryInput, path?: string) {
    const current = path === undefined ? history.location : parsePath(path, history.location);
    const values = { ...parseSearchString(current.search), ...patch };
    return createPath({ ...current, search: buildSearchString(values) });
  }

  return {
    get data() {
      return data.get();
    },
    set,
    update,
    delete(keys, options) {
      return update(Object.fromEntries(keys.map((key) => [key, null])), options);
    },
    createUrl,
    param<T>(name: string, schema?: QueryField<T>): QueryParam<T> {
      const raw = computed(() => data.get()[name]);
      const value = decodeField(raw.get, (input) =>
        schema ? schema.parse(fieldInput(schema, input)) : (input as T),
      );
      const patch = (next: T | null | undefined) => ({
        [name]: encodeField(schema, next),
      });
      return {
        name,
        get rawValue() {
          return raw.get();
        },
        get value() {
          return value.get();
        },
        async set(next, options) {
          return update(patch(next), { replace: true, ...options });
        },
        createUrl(next) {
          return createUrl(patch(next));
        },
      };
    },
  };
}
