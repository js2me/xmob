import type { ParsedRoute } from 'swagger-typescript-api';

interface Parameter {
  name: string;
  required?: boolean;
  schema?: object;
}

interface ResponseSchema {
  $ref?: string;
  content?: Record<string, { schema?: object }>;
}

interface Document {
  openapi?: string;
  components?: { schemas?: Record<string, object>; responses?: Record<string, ResponseSchema> };
}

function object(params: Parameter[]) {
  return {
    type: 'object',
    properties: Object.fromEntries(params.map((p) => [p.name, p.schema ?? {}])),
    required: params.filter((p) => p.required).map((p) => p.name),
  };
}

function requestSchema(route: ParsedRoute) {
  const fields: Parameter[] = [...(route.routeParams?.path ?? [])];
  for (const [name, source] of [
    ['query', 'query'],
    ['headers', 'header'],
  ] as const) {
    const params = route.routeParams?.[source];
    if (params?.length)
      fields.push({ name, schema: object(params), required: !route.request[name]?.optional });
  }
  if (route.request.payload)
    fields.push({
      name: 'body',
      schema: route.requestBodySchema,
      required: !route.request.payload.optional,
    });
  return object(fields);
}

// Convert one shared schema graph, preserving recursion and omitting unrelated
// components. Zod understands JSON Schema references under definitions/$defs.
export function zodContracts(
  operations: [string, ParsedRoute][],
  document: unknown,
  z: typeof import('zod'),
) {
  const schema = document as Document;
  const { components } = schema;
  const properties: Record<string, unknown> = {};
  for (const [name, route] of operations) {
    properties[name + 'Params'] = requestSchema(route);
    const data = route.raw.responsesTypes
      .filter((r) => r.isSuccess)
      .flatMap((r) => {
        let response: ResponseSchema = r as ResponseSchema;
        if (response.$ref)
          response = components?.responses?.[response.$ref.split('/').at(-1)!] ?? response;
        return Object.values(response.content ?? {}).flatMap((media) => media.schema ?? []);
      });
    properties[name + 'Data'] = data.length > 1 ? { anyOf: data } : (data[0] ?? {});
  }
  const modern = schema.openapi?.startsWith('3.1');
  const defs = modern ? '$defs' : 'definitions';
  const defaultTarget = modern ? 'draft-2020-12' : 'openapi-3.0';
  const pending = new Set<string>();
  const clean = (value: object) =>
    JSON.parse(
      JSON.stringify(value, (key, value) => {
        if (key === '$parsed' || key === '$prepared') return;
        // Binary strings in the wire schema are Blob objects on both sides of Fetch.
        if (
          value?.type === 'file' ||
          (value?.type === 'string' && ['binary', 'file'].includes(value.format))
        ) {
          return {
            type: 'object',
            properties: { size: { type: 'integer' }, type: { type: 'string' } },
            required: ['size', 'type'],
            nullable: value.nullable,
          };
        }
        if (
          key === '$ref' &&
          typeof value === 'string' &&
          value.startsWith('#/components/schemas/')
        ) {
          const name = value.slice('#/components/schemas/'.length);
          pending.add(name);
          return `#/${defs}/${name}`;
        }
        return value;
      }),
    );
  const definitions: Record<string, object> = Object.create(null);
  const root = {
    type: 'object' as const,
    properties: clean(properties),
    required: Object.keys(properties),
    [defs]: definitions,
  };
  for (const name of pending) {
    const key = name.replaceAll('~1', '/').replaceAll('~0', '~');
    const value = components?.schemas?.[key];
    if (!value) throw new Error(`Unknown Zod contract reference "${name}"`);
    definitions[key] = clean(value);
  }
  // Fail before replacing working output if the optional dependency or a contract is invalid.
  z.fromJSONSchema(root, { defaultTarget });
  return `import * as xmobZod from 'zod';
    const contracts = (xmobZod.fromJSONSchema(${JSON.stringify(root)}, {defaultTarget: "${defaultTarget}"}) as xmobZod.ZodObject<Record<string, xmobZod.ZodType>>).shape;`;
}
