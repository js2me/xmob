// @vitest-environment jsdom
import { createInjector } from '@xmob/core/di';
import { QUERY_CLIENT, query } from '@xmob/queries';
import { disableObservableTracking, enableObservableTracking } from '@xmob/solid';
import { renderComponent } from '@xmob/solid/runtime';
import { createComponent, createRenderEffect, createRoot, createSignal } from 'solid-js';
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest';

beforeEach(enableObservableTracking);
afterEach(disableObservableTracking);

test('Solid follows the account prop, replaces old results and releases the query on unmount', async () => {
  const injector = createInjector();
  onTestFinished(() => injector.destroy());
  const client = injector.get(QUERY_CLIENT);
  const [account, change] = createSignal('one');
  const requests = new Map<string, { signal: AbortSignal; finish: (value: string) => void }>();
  class Avatar {
    constructor(readonly props: { account: string }) {}
    url = query(() => {
      const id = this.props.account;
      return {
        key: ['avatar', id],
        fn: ({ signal }) =>
          new Promise<string>((finish) => {
            requests.set(id, { signal, finish });
          }),
      };
    });
  }
  const element = document.createElement('output');
  const View = renderComponent(
    Avatar,
    ({ url }) => {
      createRenderEffect(() => {
        element.textContent = url.data ?? 'loading';
      });
      return element;
    },
    { injector },
  );
  const dispose = createRoot((stop) => {
    createComponent(View, {
      get account() {
        return account();
      },
    });
    return stop;
  });
  try {
    await vi.waitFor(() => expect(requests.has('one')).toBe(true));
    expect(element.textContent).toBe('loading');
    change('two');
    await vi.waitFor(() => expect(requests.has('two')).toBe(true));
    expect(requests.get('one')!.signal.aborted).toBe(true);
    requests.get('two')!.finish('current');
    await vi.waitFor(() => expect(element.textContent).toBe('current'));
    requests.get('one')!.finish('obsolete');
    await Promise.resolve();
    expect(element.textContent).toBe('current');
    client.setQueryData(['avatar', 'two'], 'renamed');
    expect(element.textContent).toBe('renamed');
    change('three');
    await vi.waitFor(() => expect(requests.has('three')).toBe(true));
    expect(element.textContent).toBe('loading');
  } finally {
    dispose();
  }
  expect(requests.get('three')!.signal.aborted).toBe(true);
});
