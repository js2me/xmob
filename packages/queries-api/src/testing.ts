import { http, type HttpHandler, type HttpResponseResolver } from 'msw';
import { vi, type MockInstance } from 'vitest';
import type { QueryClient } from '@xmob/queries';
import type { Endpoint } from './endpoint.js';
import { HttpResponse, type HttpClient } from './http.js';

export type MockHttpClientOutput<T, E = unknown> = ({ success: T } | { error: E }) & {
  status?: number;
};

function stub<T, E>(output: MockHttpClientOutput<T, E>) {
  return async () => {
    if ('error' in output) {
      throw new HttpResponse(
        new Response(null, { status: output.status ?? 400 }),
        null,
        output.error,
      );
    }
    return new HttpResponse<T, E>(
      new Response(null, { status: output.status ?? 200 }),
      output.success,
    );
  };
}

function mockRequest<A extends unknown[], T, E>(
  target: { request(...args: A): Promise<HttpResponse<T, E>> },
  output:
    | MockHttpClientOutput<NoInfer<T>, NoInfer<E>>
    | readonly MockHttpClientOutput<NoInfer<T>, NoInfer<E>>[],
) {
  const spy = vi.spyOn(target, 'request');
  if (Array.isArray(output)) {
    for (const item of output) spy.mockImplementationOnce(stub<T, E>(item));
  } else spy.mockImplementation(stub<T, E>(output as MockHttpClientOutput<T, E>));
  return spy;
}

export function mockEndpointRequest<P extends object, T, E>(
  endpoint: Endpoint<P, T, E>,
  output: MockHttpClientOutput<NoInfer<T>, NoInfer<E>>,
) {
  return mockRequest(endpoint, output);
}

export function mockEndpointRequestSequence<P extends object, T, E>(
  endpoint: Endpoint<P, T, E>,
  outputs: readonly MockHttpClientOutput<NoInfer<T>, NoInfer<E>>[],
) {
  return mockRequest(endpoint, outputs);
}

export function mockEndpointRequestOnce<P extends object, T, E>(
  endpoint: Endpoint<P, T, E>,
  output: MockHttpClientOutput<NoInfer<T>, NoInfer<E>>,
) {
  return mockEndpointRequestSequence(endpoint, [output]);
}

export function mockHttpClientRequest(
  client: HttpClient,
  output: MockHttpClientOutput<unknown>,
) {
  return mockRequest(client, output);
}

export function mockHttpClientRequestSequence(
  client: HttpClient,
  outputs: readonly MockHttpClientOutput<unknown>[],
) {
  return mockRequest(client, outputs);
}

export function mockHttpClientRequestOnce(
  client: HttpClient,
  output: MockHttpClientOutput<unknown>,
) {
  return mockHttpClientRequestSequence(client, [output]);
}

function capture<F extends (...args: never[]) => unknown>(spy: MockInstance<F>) {
  return {
    spy,
    get calls(): Parameters<F>[0][] {
      return spy.mock.calls.map((call) => call[0]);
    },
    get last(): Parameters<F>[0] | undefined {
      return spy.mock.calls.at(-1)?.[0];
    },
    restore: () => spy.mockRestore(),
  };
}

export function captureEndpointRequestParams<P extends object, T, E>(
  endpoint: Endpoint<P, T, E>,
) {
  return capture(vi.spyOn(endpoint, 'request'));
}

export function captureInvalidations(client: QueryClient) {
  return capture(vi.spyOn(client, 'invalidateQueries'));
}

export function mswPathPattern<P extends object, T, E>(endpoint: Endpoint<P, T, E>) {
  return endpoint.httpClient.buildUrl({
    path: endpoint.path.replace(/\{([^}]+)\}/g, ':$1'),
    baseUrl: endpoint.httpClient.baseUrl ?? endpoint.configuration.baseUrl,
  });
}

export function mswEndpointResponse<P extends object, T, E>(
  _endpoint: Endpoint<P, T, E>,
  data: NoInfer<T>,
  init?: ResponseInit,
) {
  return data === undefined || data instanceof Blob || typeof data === 'string'
    ? new Response(data as string | Blob | undefined, init)
    : Response.json(data, init);
}

export function mswEndpointErrorResponse<P extends object, T, E>(
  _endpoint: Endpoint<P, T, E>,
  error: NoInfer<E>,
  init?: ResponseInit,
) {
  return Response.json(error, { status: 400, ...init });
}

export function mswEndpointHandler<P extends object, T, E>(
  endpoint: Endpoint<P, T, E>,
  resolve: (
    info: Parameters<HttpResponseResolver>[0],
  ) => NoInfer<T> | Response | Promise<NoInfer<T> | Response>,
): HttpHandler {
  const method = endpoint.method.toLowerCase() as keyof typeof http;
  if (!Object.hasOwn(http, method)) throw new TypeError(`Unsupported HTTP method ${method}`);
  return http[method](mswPathPattern(endpoint), async (info) => {
    const result = await resolve(info);
    return result instanceof Response ? result : mswEndpointResponse(endpoint, result);
  });
}
