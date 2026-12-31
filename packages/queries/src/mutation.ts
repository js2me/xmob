import { getCurrentInjector, runInAction } from '@xmob/core';
import { signal } from '@xmob/core/internal';
import { resolveClient } from './client.js';
import type { QueryClient } from './types.js';

export type MutationStatus = 'idle' | 'pending' | 'success' | 'error';

export interface MutationContext {
  readonly client: QueryClient;
  /** Aborted when the mutation or its owning scope is destroyed.
   * [**documentation**](https://js2me.github.io/xmob/api/mutation.html#parameters)
   */
  readonly signal: AbortSignal;
}

export interface MutationOptions<TData, TVariables = void, TError = Error> {
  client?: QueryClient;
  onSuccess?(data: TData, variables: TVariables, context: MutationContext): unknown;
  onError?(error: TError, variables: TVariables, context: MutationContext): unknown;
  onSettled?(
    data: TData | undefined,
    error: TError | null,
    variables: TVariables,
    context: MutationContext,
  ): unknown;
}

export interface Mutation<TData = unknown, TVariables = void, TError = Error> {
  readonly variables: TVariables | undefined;
  readonly data: TData | undefined;
  readonly error: TError | null;
  readonly status: MutationStatus;
  readonly isIdle: boolean;
  /** Includes earlier concurrent writes even after the latest one has settled.
   * [**documentation**](https://js2me.github.io/xmob/api/mutation.html#result)
   */
  readonly isPending: boolean;
  readonly isSuccess: boolean;
  readonly isError: boolean;
  mutate(variables: TVariables): Promise<TData>;
  reset(): void;
  destroy(): void;
}

const idle = { status: 'idle', error: null, isPending: false } as const;

export function mutation<TData, TVariables = void, TError = Error>(
  fn: (variables: TVariables, context: MutationContext) => TData | PromiseLike<TData>,
  options: MutationOptions<NoInfer<TData>, NoInfer<TVariables>, NoInfer<TError>> = {},
): Mutation<TData, TVariables, TError> {
  const client = resolveClient(options.client);
  const controller = new AbortController();
  const context = { client, signal: controller.signal };
  const state = signal<{
    status: MutationStatus;
    isPending: boolean;
    variables?: TVariables;
    data?: TData;
    error: TError | null;
  }>(idle);

  // Reset visible state without dropping in-flight callbacks.
  let group = { latest: 0, pending: 0 };
  function reset() {
    group = { latest: 0, pending: 0 };
    runInAction(() => state.set(idle));
  }

  let unregister: (() => void) | undefined;
  function destroy() {
    if (context.signal.aborted) return;
    unregister?.();
    controller.abort();
    reset();
  }
  unregister = getCurrentInjector()?.onDestroy(destroy);

  async function execute(variables: TVariables) {
    let data: TData | undefined;
    let error: TError | null = null;
    try {
      context.signal.throwIfAborted();
      data = await fn(variables, context);
      if (!context.signal.aborted) await options.onSuccess?.(data, variables, context);
      return data;
    } catch (cause) {
      error = cause as TError;
      if (!context.signal.aborted) await options.onError?.(error, variables, context);
      throw cause;
    } finally {
      if (!context.signal.aborted) await options.onSettled?.(data, error, variables, context);
    }
  }

  async function mutate(variables: TVariables) {
    context.signal.throwIfAborted();
    const calls = group;
    const id = ++calls.latest;
    calls.pending++;
    runInAction(() =>
      state.set({ status: 'pending', variables, error: null, isPending: true }),
    );

    let result:
      { status: 'success'; data: TData; error: null } | { status: 'error'; error: TError };
    try {
      const data = await execute(variables);
      result = { status: 'success', data, error: null };
      return data;
    } catch (cause) {
      result = { status: 'error', error: cause as TError };
      throw cause;
    } finally {
      if (calls === group) {
        const isPending = --calls.pending > 0;
        runInAction(() => {
          if (id === calls.latest) state.set({ ...result, variables, isPending });
          else if (!isPending) state.set({ ...state.get(), isPending });
        });
      }
    }
  }

  return {
    get variables() {
      return state.get().variables;
    },
    get data() {
      return state.get().data;
    },
    get error() {
      return state.get().error;
    },
    get status() {
      return state.get().status;
    },
    get isIdle() {
      return state.get().status === 'idle';
    },
    get isPending() {
      return state.get().isPending;
    },
    get isSuccess() {
      return state.get().status === 'success';
    },
    get isError() {
      return state.get().status === 'error';
    },
    mutate,
    reset,
    destroy,
  };
}
