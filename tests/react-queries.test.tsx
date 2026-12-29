// @vitest-environment jsdom
import { createInjector, inject } from '@xmob/core/di';
import { createQueryClient, mutation, QUERY_CLIENT, query } from '@xmob/queries';
import { Endpoint, HTTP_CLIENT, HttpClient } from '@xmob/queries-api';
import { renderComponent } from '@xmob/react/runtime';
import { StrictMode, Suspense, act } from 'react';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

test('endpoint queries read the request-local SSR cache without starting HTTP', async () => {
  const users = new Endpoint<{ team: number }, string[]>({
    operationId: 'teamUsers',
    method: 'GET',
    path: '/teams/{team}/users',
  });
  const fetch = vi.fn<typeof globalThis.fetch>();
  for (const name of ['Ada', 'Lin']) {
    const injector = createInjector([
      {
        provide: HTTP_CLIENT,
        useValue: new HttpClient({ baseUrl: 'https://users.test', fetch }),
      },
    ]);
    @inject.model({ injector })
    class Team {
      constructor(readonly props: { team: number }) {}
      users = users.toQuery({ params: () => this.props });
      pages = users.toInfiniteQuery({
        params: () => this.props,
        initialPageParam: 0,
        getNextPageParam: () => null,
      });
    }
    const client = injector.get(QUERY_CLIENT);
    try {
      injector.run(() => {
        client.setQueryData(users.toQueryKey({ team: 1 }), [name]);
        client.setQueryData(users.toInfiniteQueryKey({ team: 1 }), {
          pages: [[name]],
          pageParams: [0],
        });
      });
      const View = renderComponent(Team, ({ users, pages }) => (
        <b>{users.data?.[0] + '/' + pages.data?.pages[0][0]}</b>
      ));
      expect(renderToString(<View team={1} />)).toBe('<b>' + name + '/' + name + '</b>');
      await Promise.resolve();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      injector.destroy();
    }
    expect(() => client.setQueryData(['closed'], name)).toThrow('destroyed');
  }
});

test('StrictMode hydrates a request-local snapshot and refreshes it once after commit', async () => {
  const element = document.createElement('div');
  const load = vi.fn(async () => 'fresh');
  function page(seed: string) {
    const client = createQueryClient();
    client.setQueryData(['project', 1], seed);
    const injector = createInjector([{ provide: QUERY_CLIENT, useValue: client }]);
    @inject.model({ injector })
    class Project {
      constructor(readonly props: { id: number }) {}
      name = query(() => ({ key: ['project', this.props.id], fn: load, staleTime: 0 }));
    }
    const View = renderComponent(Project, ({ name }) => <b>{name.data}</b>);
    return {
      view: (
        <StrictMode>
          <View id={1} />
        </StrictMode>
      ),
      destroy() {
        injector.destroy();
        client.destroy();
      },
    };
  }
  for (const seed of ['first', 'second']) {
    const server = page(seed);
    try {
      element.innerHTML = renderToString(server.view);
      expect(element.innerHTML).toBe('<b>' + seed + '</b>');
      await Promise.resolve();
      expect(load).not.toHaveBeenCalled();
    } finally {
      server.destroy();
    }
  }

  const client = page('second');
  const original = element.firstChild;
  const onRecoverableError = vi.fn();
  let root: Root | undefined;
  try {
    await act(() => {
      root = hydrateRoot(element, client.view, { onRecoverableError });
    });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(element.firstChild).toBe(original);
    expect(load).toHaveBeenCalledOnce();
    expect(element.textContent).toBe('fresh');
  } finally {
    await act(() => root?.unmount());
    client.destroy();
  }
});

test('discarded React views never fetch or retain a query after the last unmount', async () => {
  const element = document.createElement('div');
  const root = createRoot(element);
  const injector = createInjector();
  const pending = new Promise<never>(() => {});
  const requests: AbortSignal[] = [];
  @inject.model({ injector })
  class Project {
    name = query({
      key: ['project'],
      fn: ({ signal }) => {
        requests.push(signal);
        return pending;
      },
    });
  }
  const View = renderComponent(Project, ({ name }) => <b>{name.data}</b>);
  function Block(): never {
    throw pending;
  }
  try {
    await act(() =>
      root.render(
        <Suspense fallback="waiting">
          <View />
          <Block />
        </Suspense>,
      ),
    );
    expect(element.textContent).toBe('waiting');
    expect(requests).toHaveLength(0);
    await act(() =>
      root.render(
        <StrictMode>
          <View />
        </StrictMode>,
      ),
    );
    expect(requests).toHaveLength(1);
    expect(requests[0].aborted).toBe(false);
    await act(() => root.render(null));
    expect(requests[0].aborted).toBe(true);
  } finally {
    await act(() => root.unmount());
    injector.destroy();
  }
});

test('a child mutation updates a parent query through their default injector client', async () => {
  const element = document.createElement('div');
  const root = createRoot(element);
  const key = ['project', 1];
  let finish!: (name: string) => void;
  const saved = new Promise<string>((resolve) => {
    finish = resolve;
  });
  class Project {
    name = query({ key, fn: async () => 'old' });
  }
  class Editor {
    save = mutation(() => saved, {
      onSuccess(name, _, { client }) {
        client.setQueryData(key, name);
      },
    });
  }
  const Edit = renderComponent(Editor, ({ save }) => (
    <button disabled={save.isPending} onClick={() => save.mutate()}>
      save
    </button>
  ));
  const Page = renderComponent(Project, ({ name }) => (
    <>
      <b>{name.data}</b>
      <Edit />
    </>
  ));
  try {
    await act(() => root.render(<Page />));
    expect(element.querySelector('b')!.textContent).toBe('old');
    const button = element.querySelector('button')!;
    await act(() => button.click());
    expect(button.disabled).toBe(true);
    await act(() => finish('new'));
    expect(button.disabled).toBe(false);
    expect(element.querySelector('b')!.textContent).toBe('new');
  } finally {
    await act(() => root.unmount());
  }
});
