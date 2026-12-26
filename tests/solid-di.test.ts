// @vitest-environment jsdom
import { computed } from '@xmob/core';
import { DestroyRef, inject, InjectionToken } from '@xmob/core/di';
import { effect, signal, type Signal } from '@xmob/core/signals';
import { InjectorProvider, createInput, useInject } from '@xmob/solid/di';
import { createSignal, createComponent, createRoot } from 'solid-js';
import { expect, test } from 'vitest';

test('a class receives reactive Solid inputs and scoped cleanup without a model base class', () => {
  const repo = new InjectionToken<Signal<string>>('repo');
  const [name, setName] = createSignal('old');
  const log: string[] = [];
  class Review {
    scope = inject(DestroyRef);
    repo = inject(repo);
    title = computed(() => this.repo().toUpperCase());
    constructor() {
      effect(() => {
        log.push(this.title.get());
      });
    }
  }
  let model!: Review;
  const dispose = createRoot((stop) => {
    const value = createInput(name);
    createComponent(InjectorProvider, {
      providers: [Review, { provide: repo, useValue: value }],
      get children() {
        model = useInject(Review);
        expect(useInject(Review)).toBe(model);
        return null;
      },
    });
    return stop;
  });
  setName('new');
  expect(log).toEqual(['OLD', 'NEW']);
  expect(model.repo()).toBe('new');
  dispose();
  setName('unused');
  expect(log).toEqual(['OLD', 'NEW']);
  expect(model.scope.signal.aborted).toBe(true);
});

test('changing accounts cancels old work and prevents late results from replacing the current avatar', async () => {
  const Account = new InjectionToken<Signal<string>>('account');
  const [account, change] = createSignal('one');
  const requests = new Map<string, { signal: AbortSignal; finish: (value: string) => void }>();
  const load = (id: string, signal: AbortSignal) =>
    new Promise<string>((finish) => {
      requests.set(id, { signal, finish });
    });

  class Avatar {
    account = inject(Account);
    url = signal('');

    constructor() {
      effect((onCleanup) => {
        const controller = new AbortController();
        onCleanup(() => controller.abort());
        void load(this.account(), controller.signal).then((url) => {
          if (!controller.signal.aborted) this.url.set(url);
        });
      });
    }
  }

  let avatar!: Avatar;
  const unmount = createRoot((dispose) => {
    const input = createInput(account);
    createComponent(InjectorProvider, {
      providers: [Avatar, { provide: Account, useValue: input }],
      get children() {
        avatar = useInject(Avatar);
        return null;
      },
    });
    return dispose;
  });
  change('two');
  expect(requests.get('one')!.signal.aborted).toBe(true);
  requests.get('two')!.finish('new');
  await Promise.resolve();
  requests.get('one')!.finish('old');
  await Promise.resolve();
  expect(avatar.url()).toBe('new');
  change('three');
  unmount();
  expect(requests.get('three')!.signal.aborted).toBe(true);
  requests.get('three')!.finish('after unmount');
  await Promise.resolve();
  expect(avatar.url()).toBe('new');
});
