import { autorun } from '@xmob/core';
import { createInjector } from '@xmob/core/di';
import { createQueryClient, mutation, QUERY_CLIENT, type Mutation } from '@xmob/queries';
import { expect, expectTypeOf, test, vi } from 'vitest';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

test('a write keeps its client and original input through asynchronous callbacks', async () => {
  type Input = { id: number; account: string };
  const scope = createInjector();
  const client = scope.get(QUERY_CLIENT);
  const started = deferred<void>();
  const finish = deferred<void>();
  const key = ['account', 'alice', 7];
  const input: Input = { id: 7, account: 'alice' };
  const done = vi.fn();
  const save = scope.run(() =>
    mutation(async ({ id }: Input) => id * 2, {
      async onSuccess(data, variables, context) {
        expectTypeOf(data).toEqualTypeOf<number>();
        expectTypeOf(variables).toEqualTypeOf<Input>();
        expect(context.client).toBe(client);
        started.resolve();
        await finish.promise;
        context.client.setQueryData(['account', variables.account, variables.id], data);
      },
      onSettled: done,
    }),
  );
  expectTypeOf(save).toEqualTypeOf<Mutation<number, Input>>();
  const statuses: string[] = [];
  const stop = autorun(() => statuses.push(save.status));
  const { mutate } = save;
  const result = mutate(input);
  await started.promise;
  expect(save.isPending).toBe(true);
  expect(save.variables).toBe(input);
  expect(done).not.toHaveBeenCalled();
  finish.resolve();
  await expect(result).resolves.toBe(14);
  expect(client.getQueryData(key)).toBe(14);
  expect(done).toHaveBeenCalledWith(14, null, input, expect.objectContaining({ client }));
  expect(save.isSuccess).toBe(true);
  expect(save.data).toBe(14);
  save.reset();
  expect(save.isIdle).toBe(true);
  expect(save.data).toBeUndefined();
  expect(save.variables).toBeUndefined();
  expect(statuses).toEqual(['idle', 'pending', 'success', 'idle']);
  stop();
  scope.destroy();
});

test('overlapping writes settle independently while only the latest publishes its result', async () => {
  const client = createQueryClient();
  const first = deferred<string>();
  const error = new Error('first failed');
  const onError = vi.fn();
  const onSettled = vi.fn();
  const save = mutation((n: number) => (n === 1 ? first.promise : Promise.resolve('second')), {
    client,
    onError,
    onSettled,
  });
  const previous = save.mutate(1);
  await expect(save.mutate(2)).resolves.toBe('second');
  expect(save.isPending).toBe(true);
  expect(save.isSuccess).toBe(true);
  first.reject(error);
  await expect(previous).rejects.toBe(error);
  expect(onError).toHaveBeenCalledWith(error, 1, expect.objectContaining({ client }));
  expect(onSettled).toHaveBeenCalledTimes(2);
  expect(onSettled).toHaveBeenLastCalledWith(undefined, error, 1, expect.anything());
  expect(save.isPending).toBe(false);
  expect(save.variables).toBe(2);
  expect(save.data).toBe('second');
  expect(save.error).toBeNull();
  save.destroy();
  client.destroy();
});

test('reset detaches in-flight state without suppressing completion callbacks', async () => {
  const client = createQueryClient();
  const first = deferred<number>();
  const second = deferred<number>();
  const onSuccess = vi.fn();
  const save = mutation((old: boolean) => (old ? first.promise : second.promise), {
    client,
    onSuccess,
  });
  const old = save.mutate(true);
  save.reset();
  expect(save.isPending).toBe(false);
  const current = save.mutate(false);
  first.resolve(1);
  await old;
  expect(onSuccess).toHaveBeenCalledOnce();
  expect(save.isPending).toBe(true);
  expect(save.data).toBeUndefined();
  second.resolve(2);
  await expect(current).resolves.toBe(2);
  expect(save.data).toBe(2);
  save.destroy();
  client.destroy();
});

test('an explicit client overrides DI, while the owner still cancels callbacks on destroy', async () => {
  const scope = createInjector();
  const client = createQueryClient();
  const write = deferred<string>();
  let signal!: AbortSignal;
  const late = vi.fn();
  const save = scope.run(() =>
    mutation(
      (_, context) => {
        expect(context.client).toBe(client);
        signal = context.signal;
        return write.promise;
      },
      { client, onSuccess: late, onError: late, onSettled: late },
    ),
  );
  const result = save.mutate();
  scope.destroy();
  save.destroy();
  expect(signal.aborted).toBe(true);
  expect(save.isPending).toBe(false);
  write.resolve('already written');
  await expect(result).resolves.toBe('already written');
  expect(late).not.toHaveBeenCalled();
  expect(save.isIdle).toBe(true);
  await expect(save.mutate()).rejects.toMatchObject({ name: 'AbortError' });
  client.destroy();
});

test('synchronous errors and rejected hooks finish once, with no automatic retries', async () => {
  const client = createQueryClient();
  const failure = new Error('rejected');
  const write = vi.fn(() => {
    throw failure;
  });
  const settled = vi.fn();
  const save = mutation(write, { client, onSettled: settled });
  await expect(save.mutate()).rejects.toBe(failure);
  expect(write).toHaveBeenCalledOnce();
  expect(settled).toHaveBeenCalledOnce();
  expect(save.error).toBe(failure);
  expect(save.isError).toBe(true);
  expect(save.isPending).toBe(false);
  const hook = vi.fn(async () => {
    throw failure;
  });
  const invalidate = mutation(() => 1, { client, onSettled: hook });
  await expect(invalidate.mutate()).rejects.toBe(failure);
  expect(hook).toHaveBeenCalledOnce();
  expect(invalidate.isError).toBe(true);
  expect(invalidate.isPending).toBe(false);
  client.destroy();
});
