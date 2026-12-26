// @vitest-environment jsdom
import { computed } from '@xmob/core';
import { DestroyRef, inject } from '@xmob/core/di';
import { effect, signal } from '@xmob/core/signals';
import { renderComponent } from '@xmob/solid/runtime';
import { enableObservableTracking, disableObservableTracking } from '@xmob/solid';
import { createSignal, createComponent, createRoot, type JSX } from 'solid-js';
import { afterEach, beforeEach, expect, test } from 'vitest';

beforeEach(enableObservableTracking);
afterEach(disableObservableTracking);

test('Solid inputs update the same model and dispose with the owner', () => {
  const [name, setName] = createSignal('old');
  const log: string[] = [];
  class Review {
    scope = inject(DestroyRef);
    title = computed(() => this.props.repo.toUpperCase());
    constructor(readonly props: { repo: string }) {
      effect(() => {
        log.push(this.title.get());
      });
    }
  }
  let model!: Review;
  const Page = renderComponent(Review, (review) => {
    model = review;
    return null;
  });
  const dispose = createRoot((stop) => {
    createComponent(Page, {
      get repo() {
        return name();
      },
    });
    return stop;
  });
  setName('new');
  expect(log).toEqual(['OLD', 'NEW']);
  expect(model.props.repo).toBe('new');
  dispose();
  setName('unused');
  expect(log).toEqual(['OLD', 'NEW']);
  expect(model.scope.signal.aborted).toBe(true);
});

test('lazy children inherit the parent model and instantiate exactly once', () => {
  class Parent {
    constructor(readonly props: { children: JSX.Element }) {}
  }
  class Child {
    parent = inject(Parent);
  }
  const parents: Parent[] = [];
  let panel!: Parent;
  const Row = renderComponent(Child, (row) => {
    parents.push(row.parent);
    return 'row';
  });
  const Page = renderComponent(Parent, (parent) => {
    panel = parent;
    return parent.props.children;
  });
  const dispose = createRoot((stop) => {
    createComponent(Page, {
      get children() {
        return createComponent(Row, {});
      },
    });
    return stop;
  });
  expect(parents).toEqual([panel]);
  dispose();
});

test('changing accounts cancels old work and prevents late results from replacing the current avatar', async () => {
  const [account, change] = createSignal('one');
  const requests = new Map<string, { signal: AbortSignal; finish: (value: string) => void }>();
  const load = (id: string, signal: AbortSignal) =>
    new Promise<string>((finish) => {
      requests.set(id, { signal, finish });
    });
  class Avatar {
    url = signal('');
    constructor(readonly props: { account: string }) {
      effect((onCleanup) => {
        const controller = new AbortController();
        onCleanup(() => controller.abort());
        void load(props.account, controller.signal).then((url) => {
          if (!controller.signal.aborted) this.url.set(url);
        });
      });
    }
  }
  let avatar!: Avatar;
  const Page = renderComponent(Avatar, (model) => {
    avatar = model;
    return null;
  });
  const unmount = createRoot((dispose) => {
    createComponent(Page, {
      get account() {
        return account();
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
