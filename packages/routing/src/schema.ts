import type { QueryInput, RawQuery, RawValue } from './search.js';

// Use structural Zod types so declarations do not require the optional peer.
interface FieldInput {
  readonly type: string;
  readonly in?: FieldInput;
  unwrap?(): FieldInput;
}

export interface QueryField<T = unknown> extends FieldInput {
  parse(input: unknown): T;
  encode(value: T): unknown;
}

type Shape = Record<string, QueryField>;
interface QueryObject {
  readonly type: 'object';
  readonly shape: Shape;
  parse(input: unknown): Record<string, unknown>;
}

export type QuerySchema = Shape | QueryObject;
type Fields<S extends QuerySchema> = S extends QueryObject ? S['shape'] : S;
type Output<S extends QuerySchema> = S extends QueryObject
  ? ReturnType<S['parse']>
  : S extends Shape
    ? { [K in keyof S]: ReturnType<S[K]['parse']> }
    : never;

// Merge parsed values to preserve optional and loose Zod outputs through extend().
type WithoutKeys<T, Keys> = { [K in keyof T as K extends Keys ? never : K]: T[K] };
export type Inherit<P extends QuerySchema, C extends QuerySchema> = keyof P extends never
  ? C
  : keyof C extends never
    ? P
    : {
        readonly type: 'object';
        readonly shape: Omit<Fields<P>, keyof Fields<C>> & Fields<C>;
        parse(input: unknown): WithoutKeys<Output<P>, keyof Fields<C>> & Output<C>;
      };

export type QueryData<S extends QuerySchema> = keyof S extends never
  ? RawQuery
  : Readonly<Output<S>>;
export type QueryValues<S extends QuerySchema> = keyof S extends never
  ? QueryInput
  : { [K in keyof Output<S>]?: Output<S>[K] | null | undefined };

export function fieldInput(schema: FieldInput, raw: RawValue): RawValue {
  if (raw === undefined) return undefined;
  // Unwrap defaults/optional/pipes so a single array occurrence reaches Zod as an array.
  while (schema.type !== 'array' && schema.type !== 'tuple') {
    const inner = schema.in ?? schema.unwrap?.();
    if (!inner) return typeof raw === 'string' ? raw : raw[0];
    schema = inner;
  }
  return typeof raw === 'string' ? [raw] : raw;
}

function serialize(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && value !== null)
    throw new TypeError('Use z.codec() to encode structured query values as strings');
  return String(value);
}

export function encodeField(
  schema: QueryField | undefined,
  value: unknown,
): QueryInput[string] {
  if (value == null) return undefined;
  if (!schema) return value as QueryInput[string];
  const encoded = schema.encode(value);
  if (encoded == null) return undefined;
  return Array.isArray(encoded) ? encoded.map(serialize) : serialize(encoded);
}

export function encodeQuery(fields: Shape | undefined, values: object): QueryInput {
  if (!fields) return values as QueryInput;
  return Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      encodeField(Object.hasOwn(fields, name) ? fields[name] : undefined, value),
    ]),
  );
}

type ParsedQuery = Readonly<Record<string, unknown>>;

interface RouteQuery {
  fields?: Shape;
  parse(raw: RawQuery, parent?: ParsedQuery): ParsedQuery;
}

function isObject(schema: QuerySchema): schema is QueryObject {
  return schema.type === 'object';
}

export function createRouteQuery(schema?: QuerySchema, parent?: Shape): RouteQuery {
  if (!schema || (!isObject(schema) && !Object.keys(schema).length)) {
    return { fields: parent, parse: (raw, inherited) => inherited ?? raw };
  }
  const fields = isObject(schema) ? schema.shape : schema;
  const names = Object.keys(fields);
  const inheritedNames = Object.keys(parent ?? {}).filter(
    (name) => !Object.hasOwn(fields, name),
  );
  return {
    fields: { ...parent, ...fields },
    parse(raw, parentData) {
      const inherited = parent && parentData;
      let own: Record<string, unknown>;
      if (isObject(schema)) {
        // Parse the full object to apply refinements and unknown-key rules.
        const input: Record<string, RawValue> = Object.assign(Object.create(null), raw);
        // Keep parsed parent values instead of raw loose-object strings.
        for (const name of inheritedNames) delete input[name];
        for (const name of names) {
          if (Object.hasOwn(raw, name)) input[name] = fieldInput(fields[name], raw[name]);
        }
        own = schema.parse(input);
      } else {
        own = Object.fromEntries(
          names.map((name) => [name, fields[name].parse(fieldInput(fields[name], raw[name]))]),
        );
      }
      if (!inherited) return own;
      const result = { ...inherited, ...own };
      for (const name of names) if (!Object.hasOwn(own, name)) delete result[name];
      return result;
    },
  };
}
