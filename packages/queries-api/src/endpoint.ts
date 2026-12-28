import { getCurrentInjector, runInAction } from '@xmob/core';
import { signal } from '@xmob/core/internal';
import {
  hashQueryKey,
  infiniteQuery,
  mutation,
  query,
  QUERY_CLIENT,
  type InfiniteQueryContext,
  type InfiniteQueryOptions,
  type MutationOptions,
  type QueryClient,
  type QueryContext,
  type QueryDefaults,
} from '@xmob/queries';
import {
  HttpClient,
  HttpResponse,
  isHttpResponse,
  mergeHeaders,
  noContent,
  resolveHttpClient,
  type FullRequestParams,
  type RequestParams,
  type ResponseFormat,
} from './http.js';
import {
  endpointKey,
  invalidateEndpoints,
  relatedEndpoints,
  type EndpointMeta,
  type Invalidation,
} from './keys.js';

interface Contract {
  parse(value: unknown): unknown;
}

export interface EndpointConfiguration extends EndpointMeta {
  baseUrl?: string;
  contentType?: string;
  format?: ResponseFormat;
  requiredParams?: readonly string[];
  contract?: { params?: Contract; data?: Contract };
}

type Input<P> = P & { requestParams?: RequestParams };
type Args<P, Rest extends unknown[] = []> = {} extends P
  ? [params?: Input<P>, ...Rest]
  : [params: Input<P>, ...Rest];
type MaybeParams<P> = Input<P> | null | undefined | false;
type Source<T> = T | (() => T);
type Failure<E> = Error | HttpResponse<null, E>;

interface Clients {
  client?: QueryClient;
  queryClient?: QueryClient;
  httpClient?: HttpClient;
}

interface Operation<T, E, R> extends Clients {
  transform?: (response: HttpResponse<T, E>) => R | Promise<R>;
}

export interface EndpointQueryOptions<P, T, E, R> extends QueryDefaults, Operation<T, E, R> {
  params?: Source<MaybeParams<P>>;
  enabled?: boolean;
  uniqKey?: unknown;
}

export interface EndpointMutationOptions<P, T, E, R>
  extends MutationOptions<NoInfer<R>, Input<P>, Failure<E>>, Operation<T, E, R> {
  invalidateEndpoints?: Invalidation;
}

export type EndpointInfiniteQueryOptions<P, T, E, R, C> = EndpointQueryOptions<P, T, E, R> &
  Omit<InfiniteQueryOptions<R, C>, 'key' | 'fn'> & {
    mergePageParam?:
      | 'params'
      | 'query'
      | 'body'
      | 'headers'
      | ((params: Input<P>, cursor: C, context: InfiniteQueryContext<C>) => Input<P>);
  };

function mergePage<P, C>(
  params: Input<P>,
  ctx: InfiniteQueryContext<C>,
  merge: EndpointInfiniteQueryOptions<P, unknown, unknown, unknown, C>['mergePageParam'],
) {
  const page = ctx.pageParam;
  if (!merge) return params;
  if (typeof merge === 'function') return merge(params, page, ctx);
  if (page == null) return params;
  if (typeof page !== 'object' || Array.isArray(page))
    throw new TypeError('Use a mergePageParam function for primitive cursors');
  if (merge === 'params') return { ...params, ...page };
  const base = (params as Record<string, unknown>)[merge];
  return { ...params, [merge]: { ...(base as object), ...page } };
}

export interface Endpoint<P extends object, T, E = unknown> extends EndpointConfiguration {
  (...args: Args<P>): Promise<HttpResponse<T, E>>;
}

export class Endpoint<P extends object, T, E = unknown> {
  static {
    // Keep Function methods such as bind and apply on the callable instance.
    Object.setPrototypeOf(this.prototype, Function.prototype);
  }

  constructor(
    readonly configuration: EndpointConfiguration,
    private clients: Clients = {},
  ) {
    // Calling the endpoint and invoking .request() share one interceptable method.
    const call = ((...args: Args<P>) => call.request(...args)) as Endpoint<P, T, E>;
    return Object.assign(
      Object.setPrototypeOf(call, new.target.prototype),
      this,
      configuration,
    );
  }

  get httpClient() {
    return this.clients.httpClient ?? resolveHttpClient(getCurrentInjector());
  }

  private client(options?: Clients) {
    return (
      options?.queryClient ?? options?.client ?? this.clients.queryClient ?? this.clients.client
    );
  }

  get queryClient() {
    const client = this.client() ?? getCurrentInjector()?.get(QUERY_CLIENT);
    if (!client) throw new Error('Pass a query client or create the query inside an injector');
    return client;
  }

  getPath(...[params]: Args<P>) {
    return this.path.replace(/\{([^{}]+)\}/g, (_, name: string) => {
      const value = params && Object.hasOwn(params, name) ? params[name as keyof P] : undefined;
      if (value == null)
        throw new Error(`Missing path parameter "${name}" for ${this.operationId}`);
      return encodeURIComponent(String(value));
    });
  }

  private build(input: Input<P>, http: HttpClient): FullRequestParams {
    const { query, body, headers, requestParams } = input as Input<P> & {
      query?: object;
      body?: unknown;
      headers?: HeadersInit;
    };
    return {
      ...requestParams,
      method: this.method,
      path: this.getPath(input),
      baseUrl: requestParams?.baseUrl ?? http.baseUrl ?? this.configuration.baseUrl,
      query,
      body,
      headers: mergeHeaders(headers, requestParams?.headers),
      contentType: this.configuration.contentType,
      format: requestParams?.format ?? this.configuration.format,
    };
  }

  getFullUrl(...[params]: Args<P>) {
    const http = this.httpClient;
    return http.buildUrl(this.build(params ?? ({} as Input<P>), http));
  }

  async request(
    ...[params, http = this.httpClient]: Args<P, [http?: HttpClient]>
  ): Promise<HttpResponse<T, E>> {
    const input = params ?? ({} as Input<P>);
    const { contract } = this.configuration;
    contract?.params?.parse(input);
    const response = await http.request<T, E>(this.build(input, http));
    if (contract?.data && !noContent(this.method, response.status))
      contract.data.parse(response.data);
    return response;
  }

  checkResponse(response: unknown, status?: number): response is HttpResponse<T, E> {
    return isHttpResponse(response, status);
  }

  private key(
    params: Input<P> | undefined,
    uniqKey: unknown,
    infinite: boolean,
    http: HttpClient,
    transform?: object,
  ) {
    return endpointKey(
      this,
      infinite,
      params ?? {},
      params?.requestParams?.baseUrl ?? http.baseUrl ?? this.configuration.baseUrl ?? '',
      uniqKey,
      transform,
    );
  }
  toQueryKey(params?: Input<P>, uniqKey?: unknown) {
    return this.key(params, uniqKey, false, this.httpClient);
  }
  toInfiniteQueryKey(params?: Input<P>, uniqKey?: unknown) {
    return this.key(params, uniqKey, true, this.httpClient);
  }
  invalidateQuery(params?: Input<P>, options: Clients & { uniqKey?: unknown } = {}) {
    const client = this.client(options) ?? this.queryClient;
    return client.invalidateQueries(
      this.key(params, options.uniqKey, false, options.httpClient ?? this.httpClient),
      { exact: options.uniqKey != null },
    );
  }

  private async execute<R>(
    input: Input<P>,
    signal: AbortSignal,
    http: HttpClient,
    transform?: Operation<T, E, R>['transform'],
    onResponse?: (response: HttpResponse<T, E>) => void,
  ) {
    const external = input.requestParams?.signal;
    const requestParams = {
      ...input.requestParams,
      signal: external ? AbortSignal.any([external, signal]) : signal,
    };
    requestParams.signal.throwIfAborted();
    const response = await this.request({ ...input, requestParams }, http);
    requestParams.signal.throwIfAborted();
    onResponse?.(response);
    return transform ? transform(response) : (response.data as unknown as R);
  }

  toMutation<R = T>(
    options: EndpointMutationOptions<P, T, E, R> = {},
    transport?: { httpClient?: HttpClient },
  ) {
    const { invalidateEndpoints: invalidate, onSuccess, transform } = options;
    const http = transport?.httpClient ?? options.httpClient ?? this.httpClient;
    const view = mutation<R, Input<P>, Failure<E>>(
      (input, { signal }) => this.execute(input, signal, http, transform),
      {
        ...options,
        client: this.client(options),
        onSuccess: async (data, input, ctx) => {
          await onSuccess?.(data, input, ctx);
          if (!invalidate || ctx.signal.aborted) return;
          const filters = relatedEndpoints(this, invalidate);
          if (filters) return invalidateEndpoints(ctx.client, filters);
        },
      },
    );
    return Object.assign(view, { start: view.mutate });
  }

  // Keep reads lazy so model field initializers can reference constructor props.
  // Capture clients before any deferred fetch or asynchronous callback runs.
  private reader<R, O extends EndpointQueryOptions<P, T, E, R>, C extends QueryContext>(
    source: Source<O>,
    transport?: { httpClient?: HttpClient },
    merge?: (params: Input<P>, ctx: C, options: O) => Input<P>,
  ) {
    const owner = getCurrentInjector();
    const overrides = signal<Partial<O>>({});
    const response = signal<HttpResponse<T, E> | null>(null);
    let applied: Partial<O> | undefined;
    let active: { hash: string; client?: QueryClient } | undefined;
    const resolve = (patch = overrides.get()) => {
      const options = {
        ...(typeof source === 'function' ? source() : source),
        ...patch,
      };
      const sourceParams: Source<MaybeParams<P>> | undefined = options.params;
      const params =
        'params' in options
          ? typeof sourceParams === 'function'
            ? sourceParams()
            : sourceParams
          : ({} as Input<P>);
      return { options, params };
    };

    function clear() {
      active = undefined;
      runInAction(() => response.set(null));
      return null;
    }

    const read = () => {
      applied = overrides.get();
      const { options, params } = resolve(applied);
      if (!params) return clear();
      const page = 'mergePageParam' in options && options.mergePageParam;
      if (
        typeof page !== 'function' &&
        page !== 'params' &&
        this.configuration.requiredParams?.some(
          (name) => name !== page && !Object.hasOwn(params, name),
        )
      )
        return clear();
      const transportClient =
        transport?.httpClient ??
        options.httpClient ??
        this.clients.httpClient ??
        resolveHttpClient(owner);
      const uniqKey =
        typeof options.uniqKey === 'function' ? options.uniqKey() : options.uniqKey;
      const key = this.key(params, uniqKey, !!merge, transportClient, options.transform);
      const client = this.client(options);
      const hash = hashQueryKey(key);
      // Another observer can keep the old flight alive after this view switches keys.
      if (active?.hash !== hash || active.client !== client) {
        clear();
        active = { hash, client };
      }
      const current = active;
      function publish(value: HttpResponse<T, E> | null) {
        if (current === active) runInAction(() => response.set(value));
      }
      return {
        ...options,
        client,
        key,
        fn: (ctx: C) => {
          const input = merge ? merge(params, ctx, options) : params;
          publish(null);
          return this.execute<R>(
            input,
            ctx.signal,
            transportClient,
            options.transform,
            publish,
          );
        },
      };
    };

    function attach<V extends { refetch(): Promise<unknown> }>(view: V) {
      function update(patch: Partial<O>) {
        runInAction(() => overrides.set({ ...overrides.get(), ...patch }));
      }
      const result = Object.assign(view, {
        update,
        start(params: Input<P>) {
          update({ params } as Partial<O>);
          // An enclosing action defers the key change until its reactions run.
          const pending =
            applied === overrides.get() ? view.refetch() : Promise.resolve().then(view.refetch);
          return pending as ReturnType<V['refetch']>;
        },
      });
      return Object.defineProperties(result, {
        params: { get: () => resolve().params },
        response: { get: () => response.get() },
      }) as typeof result & {
        readonly params: MaybeParams<P>;
        readonly response: HttpResponse<T, E> | null;
      };
    }
    return { read, attach };
  }

  toQuery<R = T>(
    options: Source<EndpointQueryOptions<P, T, E, R>> = {},
    transport?: { httpClient?: HttpClient },
  ) {
    const binding = this.reader<R, EndpointQueryOptions<P, T, E, R>, QueryContext>(
      options,
      transport,
    );
    return binding.attach(query<R, Failure<E>>(binding.read));
  }

  toInfiniteQuery<C, R = T>(
    options: Source<EndpointInfiniteQueryOptions<P, T, E, R, C>>,
    transport?: { httpClient?: HttpClient },
  ) {
    const binding = this.reader<
      R,
      EndpointInfiniteQueryOptions<P, T, E, R, C>,
      InfiniteQueryContext<C>
    >(options, transport, (params, ctx, opts) => mergePage(params, ctx, opts.mergePageParam));
    return binding.attach(infiniteQuery<R, C, Failure<E>>(binding.read));
  }
}

export type InferEndpointInput<A> =
  A extends Endpoint<infer P, infer _T, infer _E> ? Input<P> : never;
export type InferEndpointResponse<A> =
  A extends Endpoint<infer _P, infer T, infer E> ? HttpResponse<T, E> : never;
