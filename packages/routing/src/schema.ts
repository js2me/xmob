import type { QueryInput, RawQuery, RawValue } from './search.js';

// Describe the public Zod methods we use structurally. Even a type-only import
// from the optional peer would require it in consumers' declaration builds.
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

// Merge parsed values as well as fields so optional object keys and loose
// object outputs keep their Zod types across extend().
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
  // Look through defaults, optional fields and the input side of a Zod pipe.
  // One occurrence of an array parameter still has to reach Zod as an array.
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
        // Parse the entire object so refinements and unknown-key policies run.
        const input: Record<string, RawValue> = Object.assign(Object.create(null), raw);
        // A loose object must not replace a parsed parent value with its raw string.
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
      // An absent optional field can override a parent's default.
      for (const name of names) if (!Object.hasOwn(own, name)) delete result[name];
      return result;
    },
  };
}
