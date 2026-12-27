import { InjectionToken, type Injector } from '@xmob/core';

export type ResponseFormat = 'json' | 'text' | 'blob' | 'arrayBuffer' | 'formData';

export interface RequestParams extends Omit<RequestInit, 'body' | 'method'> {
  baseUrl?: string;
  format?: ResponseFormat;
}

export interface FullRequestParams extends RequestParams {
  method: string;
  path: string;
  query?: object;
  body?: unknown;
  contentType?: string;
}

export interface HttpClientConfig {
  baseUrl?: string;
  fetch?: typeof fetch;
  baseApiParams?: RequestParams;
  interceptor?: (params: FullRequestParams) => FullRequestParams | Promise<FullRequestParams>;
}

export class HttpResponse<T, E = unknown> {
  constructor(
    readonly originalResponse: Response,
    readonly data: T,
    readonly error: E | null = null,
  ) {}
  get status() {
    return this.originalResponse.status;
  }
  get headers() {
    return this.originalResponse.headers;
  }
  get ok() {
    return this.originalResponse.ok;
  }
  get url() {
    return this.originalResponse.url;
  }
}

export function isHttpResponse<T = unknown, E = unknown>(
  value: unknown,
  status?: number,
): value is HttpResponse<T, E> {
  return value instanceof HttpResponse && (status === undefined || value.status === status);
}

export function isHttpBadResponse<E = unknown>(
  value: unknown,
  status?: number,
): value is HttpResponse<null, E> {
  return isHttpResponse(value, status) && !value.ok;
}

export function mergeHeaders(...sources: (HeadersInit | undefined)[]) {
  const result = new Headers();
  for (const source of sources) {
    if (source) new Headers(source).forEach((value, key) => result.set(key, value));
  }
  return result;
}

function fields(value: object, form: FormData | URLSearchParams) {
  for (const [name, field] of Object.entries(value)) {
    for (const item of Array.isArray(field) ? field : [field]) {
      if (item == null) continue;
      if (form instanceof FormData && item instanceof Blob) form.append(name, item);
      else form.append(name, typeof item === 'object' ? JSON.stringify(item) : String(item));
    }
  }
}

function encodeBody(
  body: unknown,
  headers: Headers,
  contentType?: string,
): BodyInit | undefined {
  if (body === undefined) return;
  const type = headers.get('content-type') ?? contentType;
  if (body instanceof FormData || type?.startsWith('multipart/form-data')) {
    // fetch must supply its own multipart boundary.
    headers.delete('content-type');
    if (body instanceof FormData) return body;
    const form = new FormData();
    fields(body as object, form);
    return form;
  }
  if (type) headers.set('content-type', type);
  if (
    body instanceof Blob ||
    body instanceof URLSearchParams ||
    body instanceof ArrayBuffer ||
    ArrayBuffer.isView(body)
  )
    return body as BodyInit;
  if (type?.startsWith('application/x-www-form-urlencoded')) {
    const form = new URLSearchParams();
    fields(body as object, form);
    return form;
  }
  if (type && !type.includes('json')) return String(body);
  headers.set('content-type', type ?? 'application/json');
  return JSON.stringify(body);
}

export function noContent(method: string, status: number) {
  return method === 'HEAD' || status === 204 || status === 205;
}

async function decode(response: Response, method: string, format?: ResponseFormat) {
  if (noContent(method, response.status) || !response.body) return;
  const type = response.headers.get('content-type') ?? '';
  const mode =
    format ??
    (type.startsWith('text/') ? 'text' : !type || type.includes('json') ? 'json' : 'blob');
  if (mode !== 'json') return response[mode]();
  const text = await response.text();
  if (!text) return;
  try {
    return JSON.parse(text);
  } catch (error) {
    if (response.ok) throw error;
    return text;
  }
}

export class HttpClient {
  constructor(private config: HttpClientConfig = {}) {}

  get baseUrl() {
    return this.config.baseUrl ?? this.config.baseApiParams?.baseUrl;
  }

  buildUrl({
    baseUrl = this.baseUrl ?? '',
    path,
    query,
  }: Pick<FullRequestParams, 'path' | 'baseUrl' | 'query'>) {
    const params = new URLSearchParams();
    if (query) fields(query, params);
    const url = baseUrl.replace(/\/$/, '') + '/' + path.replace(/^\//, '');
    return url + (params.size ? (url.includes('?') ? '&' : '?') + params : '');
  }

  async request<T, E = unknown>(input: FullRequestParams): Promise<HttpResponse<T, E>> {
    const { baseApiParams, interceptor, fetch = globalThis.fetch } = this.config;
    const initial = {
      ...baseApiParams,
      ...input,
      headers: mergeHeaders(baseApiParams?.headers, input.headers),
    };
    const params = interceptor ? await interceptor(initial) : initial;
    const { body, format, contentType, path, query, baseUrl, ...init } = params;
    const headers = new Headers(init.headers);
    const url = this.buildUrl({ path, query, baseUrl });
    const response = await fetch(url, {
      ...init,
      headers,
      body: encodeBody(body, headers, contentType),
    });
    const data = await decode(
      response,
      init.method,
      response.ok ? (format ?? baseApiParams?.format) : undefined,
    );
    if (!response.ok) throw new HttpResponse<null, E>(response, null, data);
    return new HttpResponse<T, E>(response, data);
  }
}

export const HTTP_CLIENT = /* @__PURE__ */ new InjectionToken<HttpClient>('@xmob/queries-api', {
  factory: () => new HttpClient(),
});

const fallback = /* @__PURE__ */ new HttpClient();

export function resolveHttpClient(owner: Injector | undefined) {
  return owner?.get(HTTP_CLIENT) ?? fallback;
}
