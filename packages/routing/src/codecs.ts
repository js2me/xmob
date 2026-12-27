export type RawValue = string | readonly string[] | undefined;
export type RawQuery = Readonly<Record<string, RawValue>>;
export type QueryValue = string | number | boolean;
export type QueryInput = Record<string, QueryValue | readonly QueryValue[] | null | undefined>;

/** A codec receives all occurrences of the key, or undefined when it is missing. */
export interface QueryCodec<T> {
  parse(raw: RawValue): T;
  serialize(value: NonNullable<T>): RawValue;
}

export type QuerySchema = Record<string, QueryCodec<unknown>>;
export type QueryData<S extends QuerySchema> = keyof S extends never
  ? RawQuery
  : { readonly [K in keyof S]: ReturnType<S[K]['parse']> };
export type QueryValues<S extends QuerySchema> = keyof S extends never
  ? QueryInput
  : { [K in keyof S]?: ReturnType<S[K]['parse']> | null | undefined };

function scalar<T, D extends T | undefined>(
  fallback: D,
  parse: (text: string) => T | undefined,
  serialize: (value: NonNullable<T>) => string = String,
): QueryCodec<T | NoInfer<D>> {
  return {
    parse(raw) {
      const text = typeof raw === 'string' ? raw : raw?.[0];
      if (text === undefined) return fallback;
      const value = parse(text);
      return value === undefined ? fallback : value;
    },
    serialize,
  };
}

function json<T = unknown>(): QueryCodec<T | undefined>;
function json<T>(fallback: T): QueryCodec<T>;
function json<T>(fallback?: T) {
  return scalar<T, T | undefined>(
    fallback,
    (text) => {
      try {
        return JSON.parse(text);
      } catch {
        return undefined;
      }
    },
    JSON.stringify,
  );
}

export const codecs = {
  string<D extends string | undefined = undefined>(fallback?: D) {
    return scalar<string, D>(fallback as D, (text) => text);
  },
  number<D extends number | undefined = undefined>(fallback?: D) {
    return scalar<number, D>(fallback as D, (text) =>
      text.trim() && Number.isFinite(+text) ? +text : undefined,
    );
  },
  boolean<D extends boolean | undefined = undefined>(fallback?: D) {
    return scalar<boolean, D>(
      fallback as D,
      (text) => {
        if (text === '1' || text === 'true') return true;
        if (text === '0' || text === 'false') return false;
      },
      (value) => (value ? '1' : '0'),
    );
  },
  date<D extends Date | undefined = undefined>(fallback?: D) {
    return scalar<Date, D>(
      fallback as D,
      (text) => {
        const date = new Date(text);
        if (Number.isFinite(+date)) return date;
      },
      (value) => value.toISOString(),
    );
  },
  enum<const V extends readonly string[], D extends V[number] | undefined = undefined>(
    values: V,
    fallback?: D,
  ) {
    return scalar<V[number], D>(fallback as D, (text) =>
      values.includes(text) ? text : undefined,
    );
  },
  json,
  array<T>(item: QueryCodec<T>, fallback: NonNullable<T>[] = []): QueryCodec<NonNullable<T>[]> {
    return {
      parse(raw) {
        if (raw === undefined) return fallback;
        const result: NonNullable<T>[] = [];
        for (const text of typeof raw === 'string' ? [raw] : raw) {
          const value = item.parse(text);
          if (value == null) return fallback;
          result.push(value);
        }
        return result;
      },
      serialize(values) {
        return values.flatMap((value) => item.serialize(value) ?? []);
      },
    };
  },
};

export function parseSearchString(search: string): RawQuery {
  const result: Record<string, string | string[]> = Object.create(null);
  new URLSearchParams(search).forEach((text, name) => {
    const current = result[name];
    if (current === undefined) result[name] = text;
    else if (typeof current === 'string') result[name] = [current, text];
    else current.push(text);
  });
  return result;
}

export function buildSearchString(data: QueryInput): string {
  const search = new URLSearchParams();
  for (const [name, input] of Object.entries(data)) {
    if (input == null) continue;
    if (Array.isArray(input)) {
      for (const value of input) search.append(name, String(value));
    } else search.append(name, String(input));
  }
  const text = search.toString();
  return text ? '?' + text : '';
}

export function decodeQuery(schema: QuerySchema, raw: RawQuery) {
  const keys = Object.keys(schema);
  return keys.length
    ? Object.fromEntries(keys.map((name) => [name, schema[name].parse(raw[name])]))
    : raw;
}

export function encodeQuery(schema: QuerySchema, values: object): QueryInput {
  return Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      value == null || !Object.hasOwn(schema, name) ? value : schema[name].serialize(value),
    ]),
  );
}
