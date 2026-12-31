// @vitest-environment jsdom
import { autorun, computed, observable } from '@xmob/core';
import { createInjector, Injector, inject } from '@xmob/core/di';
import { renderComponent, useInjection } from '@xmob/solid/runtime';
import { enableObservableTracking, disableObservableTracking } from '@xmob/solid';
import {
  createMemo,
  createSignal,
  createComponent,
  createRoot,
  onCleanup,
  onMount,
  type JSX,
} from 'solid-js';
import { afterEach, beforeEach, expect, test } from 'vitest';

beforeEach(enableObservableTracking);
afterEach(disableObservableTracking);

test('Solid inputs update the same model and dispose with the owner', () => {
  const [name, setName] = createSignal('old');
  const log: string[] = [];
  class Review {
    scope = inject.get(Injector);
    title = computed(() => this.props.repo.toUpperCase());
    constructor(readonly props: { repo: string }) {
      autorun(() => {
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

test('Solid passes live props to a fallback and disposes it before creating the model', () => {
  type Props = { id: number };
  const events: string[] = [];
  const [id, change] = createSignal(1);
  class AppModel {
    constructor(readonly props: Props) {
      events.push('model ' + props.id);
    }
    onMount() {
      events.push('mount');
      return () => {
        events.push('stop');
      };
    }
  }
  function Loader(props: Props) {
    events.push('loader ' + props.id);
    onMount(() => events.push('show'));
    onCleanup(() => events.push('release'));
    return 'loading';
  }
  let current!: AppModel;
  const App = renderComponent(
    AppModel,
    (model) => {
      current = model;
      return String(model.props.id);
    },
    { fallback: Loader },
  );
  const mount = () =>
    createRoot((stop) => {
      createComponent(App, {
        get id() {
          return id();
        },
      });
      return stop;
    });
  expect(events).toEqual([]);
  const stop = mount();
  expect(events).toEqual(['loader 1', 'show', 'release', 'model 1', 'mount']);
  change(2);
  expect(current.props.id).toBe(2);
  stop();
  expect(events.at(-1)).toBe('stop');
  events.length = 0;
  const stopAgain = mount();
  stopAgain();
  expect(events).toEqual(['loader 2', 'show', 'release', 'model 2', 'mount', 'stop']);
});

test('a Solid model can select an explicit parent inside a different view tree', () => {
  const token = inject.token<string>('key');
  using root = createInjector([{ provide: token, useValue: 'root' }]);
  class Parent {}
  class Child {
    name = inject.get(token);
  }
  const seen: string[] = [];
  const Nested = renderComponent(
    Child,
    (child) => {
      seen.push(child.name);
      return child.name;
    },
    { injector: root },
  );
  const Page = renderComponent(Parent, () => createComponent(Nested, {}), {
    providers: [{ provide: token, useValue: 'parent' }],
  });
  const mount = () =>
    createRoot((stop) => {
      createComponent(Page, {});
      return stop;
    });
  const dispose = mount();
  expect(seen).toEqual(['root']);
  dispose();
  expect(root.destroyed).toBe(false);
  root.destroy();
  const unmount = mount();
  expect(seen).toEqual(['root']);
  unmount();
});

test('lazy children inherit the parent model and instantiate exactly once', () => {
  class Parent {
    constructor(readonly props: { children: JSX.Element }) {}
  }
  class Child {
    parent = inject.get(Parent);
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
    url = observable.box('');
    constructor(readonly props: { account: string }) {
      autorun(({ onCleanup }) => {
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
  expect(avatar.url.get()).toBe('new');
  change('three');
  unmount();
  expect(requests.get('three')!.signal.aborted).toBe(true);
  requests.get('three')!.finish('after unmount');
  await Promise.resolve();
  expect(avatar.url.get()).toBe('new');
});

test('a lazy JSX read after mount resolves once and cleans up with the enclosing owner', () => {
  const [visible, show] = createSignal(false);
  const count = observable.box(0);
  const events: number[] = [];
  class Logger {
    status = inject.get(Status);
    constructor() {
      autorun(() => events.push(count.get()));
    }
  }
  class Status {}
  let status!: Status;
  let lookup!: () => Logger | undefined;
  function Subcomp() {
    return useInjection((read) => {
      lookup = createMemo(() => (visible() ? read.get(Logger) : undefined));
      return null;
    });
  }
  const Badge = renderComponent(
    Status,
    (model) => {
      status = model;
      return createComponent(Subcomp, {});
    },
    { providers: [Logger] },
  );
  const dispose = createRoot((stop) => {
    createComponent(Badge, {});
    return stop;
  });
  expect(lookup()).toBeUndefined();
  expect(events).toEqual([]);
  show(true);
  const service = lookup()!;
  expect(service.status).toBe(status);
  show(false);
  show(true);
  expect(lookup()).toBe(service);
  count.set(1);
  dispose();
  count.set(2);
  expect(events).toEqual([0, 1]);
});

test('transient JSX models close with each Solid expression and on unmount', () => {
  const [version, change] = createSignal(1);
  const log: string[] = [];
  class PageModel {}
  class Item {
    page = inject.get(PageModel);
    constructor(readonly id: number) {}
    onMount() {
      log.push('start ' + this.id);
      return () => log.push('stop ' + this.id);
    }
  }
  let item!: () => Item;
  let parent!: PageModel;
  const Page = renderComponent(PageModel, (page) =>
    useInjection((read) => {
      item = createMemo(() => read(Item, version()));
      parent = page;
      return null;
    }),
  );
  const unmount = createRoot((stop) => {
    createComponent(Page, {});
    return stop;
  });
  expect(item().page).toBe(parent);
  expect(log).toEqual(['start 1']);
  change(2);
  expect(item().id).toBe(2);
  expect(log).toEqual(['start 1', 'stop 1', 'start 2']);
  unmount();
  expect(log).toEqual(['start 1', 'stop 1', 'start 2', 'stop 2']);
});
