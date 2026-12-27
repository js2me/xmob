import { BaseQueryClient, type QueryClient, type QueryKey } from '@xmob/queries';
import { matches, type Filter } from './filter.js';

export interface EndpointMeta {
  operationId: string;
  method: string;
  path: string;
  namespace?: string;
  group?: string;
  tags?: readonly string[];
}

export interface InvalidateEndpointsFilters {
  endpoint?: EndpointMeta | readonly EndpointMeta[];
  operationId?: Filter;
  namespace?: Filter;
  group?: Filter;
  tag?: Filter;
  predicate?: (meta: EndpointMeta) => boolean;
}

export type Invalidation = true | 'by-group' | 'by-tag' | InvalidateEndpointsFilters;

const prefix = '@xmob/queries-api';
const transforms = new WeakMap<object, number>();
let nextTransform = 0;

// Optional properties may be explicitly undefined. Leave non-JSON objects
// intact so the query client's key validation still catches them.
function compact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compact);
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype)
    return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, compact(v)]),
  );
}

export function endpointKey(
  { operationId, method, path, namespace, group, tags }: EndpointMeta,
  infinite: boolean,
  params: object,
  baseUrl: string,
  uniqKey?: unknown,
  transform?: object,
): QueryKey {
  // Exclude transport options and credentials. Use uniqKey for the account
  // or tenant when authorization affects which data the server returns.
  const { requestParams, headers, ...input } = params as {
    requestParams?: unknown;
    headers?: object;
  };
  const vary =
    headers &&
    Object.fromEntries(
      Object.entries(headers).filter(
        ([name]) => !/authorization|cookie|api[-_]?key|token|secret/i.test(name),
      ),
    );
  const key = [
    prefix,
    compact({ operationId, method, path, namespace, group, tags }),
    infinite ? 'infinite' : 'query',
    baseUrl,
    compact({ ...input, headers: vary }),
    compact(uniqKey ?? null),
  ];
  // The cache stores the transformed value. Never return a projection to a
  // caller expecting the raw data. An explicit uniqKey is stable across SSR.
  if (transform && uniqKey == null) {
    if (!transforms.has(transform)) transforms.set(transform, ++nextTransform);
    key.push(transforms.get(transform));
  }
  return key;
}

export function relatedEndpoints(
  endpoint: EndpointMeta,
  rule: Invalidation,
): InvalidateEndpointsFilters | undefined {
  if (typeof rule === 'object') return rule;
  const { group, tags, namespace } = endpoint;
  const sameScope = (other: EndpointMeta) => other.namespace === namespace;
  if (rule !== 'by-tag' && group) return { group, predicate: sameScope };
  if (rule !== 'by-group' && tags?.length) return { tag: tags, predicate: sameScope };
}

export function invalidateEndpoints(
  client: QueryClient,
  filters: InvalidateEndpointsFilters = {},
) {
  const { endpoint, operationId, tag, namespace, group, predicate } = filters;
  const endpoints = endpoint && (Array.isArray(endpoint) ? endpoint : [endpoint]);
  return client.invalidateQueries(({ key }) => {
    if (key[0] !== prefix || !key[1]) return false;
    const meta = key[1] as EndpointMeta;
    return (
      (!endpoints ||
        endpoints.some(
          (item) =>
            item.operationId === meta.operationId &&
            item.namespace === meta.namespace &&
            item.method === meta.method &&
            item.path === meta.path,
        )) &&
      matches(meta.operationId, operationId) &&
      matches(meta.namespace, namespace) &&
      matches(meta.group, group) &&
      (tag === undefined || !!meta.tags?.some((t) => matches(t, tag))) &&
      (!predicate || predicate(meta))
    );
  });
}

export class EndpointQueryClient extends BaseQueryClient {
  invalidateEndpoints(filters?: InvalidateEndpointsFilters) {
    return invalidateEndpoints(this, filters);
  }
}
