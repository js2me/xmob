import { execFileSync } from 'node:child_process';
import { expect, expectTypeOf, test, vi } from 'vitest';
import {
  autorun,
  createInjector,
  getCurrentInjector,
  inject,
  Injectable,
  Injector,
  observable,
  reaction,
  when,
} from '@xmob/core';
import { createModel } from '@xmob/core/model';
import { query, type QueryContext } from '@xmob/queries';
import { showDialog } from '../examples/models/dialog';
import { ProductPage } from '../examples/models/product-page';
import type { ProductForm } from '../examples/models/product-form';

class Cart {
  items: string[] = [];
  owner = inject.get(Injector);
}

class Product {
  cart = inject.get(Cart);
  owner = inject.get(Injector);
  constructor(
    readonly props: { id: number },
    readonly currency = 'EUR',
  ) {}
}

test('direct creation is fresh even with a registration and keeps providers local', () => {
  const root = createInjector([Cart]);
  class Order {
    cart = inject.scoped(Cart);
    item = inject(Product, { id: 42 });
    self?: Order;
    onMount() {
      this.self = inject.get(Order);
    }
  }
  root.run(() => {
    const a = inject(Cart);
    const b = inject(Cart);
    expect(a).not.toBe(b);
    expect(a).not.toBe(inject.get(Cart));
    expect(a.owner.get(Cart)).toBe(a);
    expect(a.owner.get(Cart, { skipSelf: true })).toBe(inject.get(Cart));
    const order = inject(Order);
    expect(order.self).toBe(order);
    expect(order.item.cart).toBe(order.cart);
    expect(order.cart).not.toBe(inject.get(Cart));
    expect(order.item.props.id).toBe(42);
    expect(inject.optional(Order)).toBeNull();
    expect(inject.optional(Product)).toBeNull();
    order[Symbol.dispose]();
    expect(order.item.owner.destroyed).toBe(true);
    expect(order.cart.owner.destroyed).toBe(true);
    expect(a.owner.destroyed).toBe(false);
  });
  root.destroy();
});

test('scoped dependencies in fresh models follow the calling or captured owner', async () => {
  using external = createInjector([Cart]);
  using owner = createInjector([Cart]);
  const productId = inject.token<number>('product id');
  class Details {
    cart = inject.scoped(Cart);
    owner = inject.get(Injector);
    constructor(props: { id: number }) {
      this.owner.provide([{ provide: productId, useValue: props.id }]);
    }
  }

  const select = vi.fn(() => Details);
  const { direct, factory, lazy } = owner.run(() => ({
    direct: inject(Details, { id: 1 }),
    factory: inject.factory(Details),
    lazy: inject.lazy(async () => ({
      get default() {
        return select();
      },
    })),
  }));
  await Promise.resolve();
  const models = [
    direct,
    external.run(() => factory({ id: 2 })),
    await external.run(() => lazy({ id: 3 })),
    await external.run(() => lazy({ id: 4 })),
  ];
  expect(select).toHaveBeenCalledOnce();
  expect(new Set(models.map((model) => model.cart)).size).toBe(models.length);
  expect(models.map((model) => model.owner.createChild().get(productId))).toEqual([1, 2, 3, 4]);
  for (const model of models) {
    expect(model.owner.parent).toBe(owner);
    expect(model.cart.owner).toBe(model.owner);
    expect(model.cart).not.toBe(owner.get(Cart));
  }
  owner.destroy();
  for (const model of models) expect(model.cart.owner.destroyed).toBe(true);
  expect(external.destroyed).toBe(false);
});

test('scoped registers locally and singleton ignores child overrides and isolates roots', () => {
  using app = createInjector();
  using otherApp = createInjector();
  const page = app.createChild();
  const nested = page.createChild();
  const first = page.run(() => inject.scoped(Cart));
  const session = nested.run(() => inject.singleton(Cart));
  expect(session.owner).toBe(app);
  expect(first.owner).toBe(page);
  expect(first).not.toBe(session);
  expect(app.get(Cart)).toBe(session);
  expect(page.run(() => inject.scoped(Cart))).toBe(first);
  nested.run(() => {
    expect(inject.get(Cart)).toBe(first);
    expect(inject.optional(Cart, { self: true })).toBeNull();
    const own = inject.scoped(Cart);
    expect(own).not.toBe(first);
    expect(own.owner).toBe(nested);
    expect(inject.get(Cart)).toBe(own);
    expect(inject.optional(Cart, { self: true, skipSelf: true })).toBe(first);
    expect(inject.singleton(Cart)).toBe(session);
  });
  expect(otherApp.run(() => inject.singleton(Cart))).not.toBe(session);
  page.destroy();
  expect(first.owner.destroyed).toBe(true);
  expect(session.owner.destroyed).toBe(false);
});

test('scoped takes constructor arguments once per scope and preserves the class lifecycle', () => {
  using root = createInjector();
  const constructed = vi.fn();
  const mounted = vi.fn();
  const stopped = vi.fn();
  const disposed = vi.fn();
  class Api {
    owner = inject.get(Injector);
    constructor(
      readonly id: number,
      readonly config = { retry: 3 },
    ) {
      expect(new.target).toBe(Api);
      constructed(id, config);
    }
    onMount(signal: AbortSignal) {
      expect(inject.get(Api)).toBe(this);
      mounted(this, signal);
      return () => stopped(this);
    }
    [Symbol.dispose]() {
      disposed(this);
    }
  }
  class Page {
    api: Api;
    constructor(props: { id: number }) {
      this.api = inject.scoped(Api, props.id, { retry: props.id });
    }
  }
  const first = createModel(Page, { id: 1 }, { injector: root });
  const second = createModel(Page, { id: 2 }, { injector: root });
  const api = first.model.api;
  expectTypeOf(api).toEqualTypeOf<Api>();
  expect(api).toBeInstanceOf(Api);
  expect(api.id).toBe(1);
  expect(api.config).toEqual({ retry: 1 });
  expect(api.owner).toBe(first.injector);
  expect(first.injector.run(() => inject.scoped(Api, 99))).toBe(api);
  expect(second.model.api.id).toBe(2);
  expect(second.model.api).not.toBe(api);
  expect(root.run(() => inject.optional(Api))).toBeNull();

  const child = first.injector.createChild();
  expect(child.get(Api)).toBe(api);
  const own = child.run(() => inject.scoped(Api, 3));
  expect(own).not.toBe(api);
  expect(own.config).toEqual({ retry: 3 });
  expect(constructed.mock.calls).toEqual([
    [1, { retry: 1 }],
    [2, { retry: 2 }],
    [3, { retry: 3 }],
  ]);
  expect(mounted).toHaveBeenCalledTimes(3);
  first.update({ id: 4 });
  expect(first.model.api).toBe(api);
  expect(api.id).toBe(1);
  first.destroy();
  expect(stopped.mock.calls).toEqual([[own], [api]]);
  expect(disposed.mock.calls).toEqual([[own], [api]]);
  expect(second.injector.destroyed).toBe(false);
  second.destroy();
  expect(stopped).toHaveBeenCalledTimes(3);
  expect(disposed).toHaveBeenCalledTimes(3);
});

test('provide registers a local class lazily with typed constructor arguments', () => {
  using root = createInjector();
  const constructed = vi.fn();
  const mounted = vi.fn();
  const stopped = vi.fn();
  const disposed = vi.fn();
  class TodoStore {
    owner = inject.get(Injector);
    constructor(
      readonly listId: number,
      readonly limit = 20,
    ) {
      expect(new.target).toBe(TodoStore);
      constructed(listId, limit);
    }
    onMount(signal: AbortSignal) {
      expect(inject.get(TodoStore)).toBe(this);
      mounted(this, signal);
      return () => stopped(this);
    }
    [Symbol.dispose]() {
      disposed(this);
    }
  }
  class TodoAppVM {
    constructor(props: { listId: number }) {
      const result = inject.provide(TodoStore, props.listId, 5);
      expectTypeOf(result).toEqualTypeOf<void>();
      expect(result).toBeUndefined();
      inject.provide(TodoStore, 99);
    }
  }
  class TodoListVM {
    store = inject.get(TodoStore);
  }
  root.run(() => inject.provide(TodoStore, 0));
  const first = createModel(TodoAppVM, { listId: 1 }, { injector: root });
  const second = createModel(TodoAppVM, { listId: 2 }, { injector: root });
  const unused = createModel(TodoAppVM, { listId: 3 }, { injector: root });
  expect(constructed).not.toHaveBeenCalled();
  expect(mounted).not.toHaveBeenCalled();

  const list = first.injector.run(() => inject(TodoListVM));
  const store = list.store;
  expect(store).toBeInstanceOf(TodoStore);
  expect(store.listId).toBe(1);
  expect(store.limit).toBe(5);
  expect(store.owner).toBe(first.injector);
  expect(first.injector.run(() => inject.scoped(TodoStore, 99))).toBe(store);
  first.injector.run(() => inject.provide(TodoStore, 99));
  expect(first.injector.get(TodoStore)).toBe(store);
  expect(second.injector.get(TodoStore).listId).toBe(2);
  expect(root.get(TodoStore).listId).toBe(0);
  expect(constructed.mock.calls).toEqual([
    [1, 5],
    [2, 5],
    [0, 20],
  ]);
  expect(mounted).toHaveBeenCalledTimes(3);

  unused.destroy();
  expect(disposed).not.toHaveBeenCalled();
  first.destroy();
  expect(stopped.mock.calls).toEqual([[store]]);
  expect(disposed.mock.calls).toEqual([[store]]);
  second.destroy();
  root.destroy();
  expect(stopped).toHaveBeenCalledTimes(3);
  expect(disposed).toHaveBeenCalledTimes(3);
  expect(() => inject.provide(TodoStore, 1)).toThrow('context');
});

test('provide preserves unresolved mock providers and does not instantiate either service', () => {
  const real = vi.fn();
  const mocked = vi.fn();
  class Store {
    constructor(readonly id: number) {
      real();
    }
  }
  class MockStore {
    readonly id = 42;
    constructor() {
      mocked();
    }
  }
  class Page {
    constructor(props: { id: number }) {
      inject.provide(Store, props.id);
      inject.provide(Store, 99);
    }
  }
  const page = createModel(
    Page,
    { id: 1 },
    {
      providers: [{ provide: Store, useClass: MockStore }],
    },
  );
  expect(real).not.toHaveBeenCalled();
  expect(mocked).not.toHaveBeenCalled();
  const child = page.injector.createChild();
  const store = child.run(() => inject.get(Store));
  expect(store).toBeInstanceOf(MockStore);
  expect(child.get(Store)).toBe(store);
  expect(page.injector.run(() => inject.scoped(Store, 99))).toBe(store);
  expect(mocked).toHaveBeenCalledOnce();
  expect(real).not.toHaveBeenCalled();
  page.destroy();
});

test('provide retains root defaults and rejects a released context', () => {
  const constructed = vi.fn();
  @Injectable({ providedIn: 'root' })
  class Service {
    constructor(readonly value = 1) {
      constructed(value);
    }
  }
  const root = createInjector();
  const child = root.createChild();
  root.run(() => inject.provide(Service, 2));
  child.run(() => inject.provide(Service, 3));
  expect(constructed).not.toHaveBeenCalled();
  expect(root.get(Service).value).toBe(1);
  expect(child.get(Service).value).toBe(3);
  child.run(() => {
    child.destroy();
    expect(() => inject.provide(Service)).toThrow('destroyed');
  });
  root.destroy();
});

test('lazy providers in prepared models start only when the owner commits', () => {
  using root = createInjector();
  const log: string[] = [];
  class Store {
    constructor(readonly name: string) {
      log.push('construct ' + name);
      autorun(() => log.push('watch ' + name));
    }
    onMount() {
      log.push('start ' + this.name);
      return () => log.push('stop ' + this.name);
    }
  }
  class Page {
    constructor(props: { name: string }) {
      inject.provide(Store, props.name);
    }
  }
  const prepare = (name: string) =>
    createModel(Page, { name }, { injector: root, deferred: true });
  const unused = prepare('unused');
  unused.destroy();
  const discarded = prepare('discarded');
  discarded.injector.get(Store);
  discarded.destroy();
  const page = prepare('committed');
  expect(log).toEqual(['construct discarded']);
  const store = page.injector.get(Store);
  expect(log).toEqual(['construct discarded', 'construct committed']);
  page.injector.activate();
  expect(log).toEqual([
    'construct discarded',
    'construct committed',
    'watch committed',
    'start committed',
  ]);
  expect(page.injector.get(Store)).toBe(store);
  page.destroy();
  expect(log.at(-1)).toBe('stop committed');
});

test('provide supports generic classes and overloaded zero-argument constructors', () => {
  using root = createInjector();
  const child = root.createChild();
  const constructed = vi.fn();
  class Box<T> {
    constructor(readonly value: T) {
      constructed(value);
    }
  }
  class OptionalBox<T> {
    constructor(readonly value?: T) {
      constructed(value);
    }
  }
  class Api {
    constructor();
    constructor(id: string);
    constructor(readonly id = 'default') {
      constructed(id);
    }
  }
  root.run(() => {
    expectTypeOf(inject.provide(Box, 'value')).toEqualTypeOf<void>();
    inject.provide(OptionalBox, 'optional');
    inject.provide(Api);
  });
  child.run(() => {
    expectTypeOf(inject.provide(Box<number>, 7)).toEqualTypeOf<void>();
    inject.provide(OptionalBox);
    inject.provide(Api, 'child');
  });
  expect(constructed).not.toHaveBeenCalled();
  expect(root.get(Box).value).toBe('value');
  expect(root.get(OptionalBox).value).toBe('optional');
  expect(root.get(Api).id).toBe('default');
  expect(child.get(Box<number>).value).toBe(7);
  expect(child.get(OptionalBox).value).toBeUndefined();
  expect(child.get(Api).id).toBe('child');
  if (false) {
    // @ts-expect-error Generic constructors still require necessary arguments.
    inject.provide(Box);
    // @ts-expect-error Specializing the class fixes its constructor argument type.
    inject.provide(Box<number>, 'wrong');
    // @ts-expect-error An overloaded constructor expects a string.
    inject.provide(Api, 1);
    // @ts-expect-error A generic constructor accepts only one argument.
    inject.provide(Box, 1, 2);
  }
});

test('scoped constructor args do not replace existing provider overrides', () => {
  const constructed = vi.fn();
  class Api {
    constructor(readonly id: number) {
      constructed(id);
    }
  }
  class Page {
    api: Api;
    constructor(props: { id: number }) {
      this.api = inject.scoped(Api, props.id);
    }
  }
  const mock: Api = { id: 42 };
  const page = createModel(Page, { id: 1 }, { providers: [{ provide: Api, useValue: mock }] });
  expect(page.model.api).toBe(mock);
  expect(page.injector.get(Api)).toBe(mock);
  expect(constructed).not.toHaveBeenCalled();
  page.destroy();
});

test('parameterized scoped services wait for the owner to commit', () => {
  using root = createInjector();
  const log: string[] = [];
  class Api {
    constructor(readonly name: string) {
      autorun(() => log.push('watch ' + name));
    }
    onMount() {
      log.push('start ' + this.name);
      return () => log.push('stop ' + this.name);
    }
  }
  class Page {
    api: Api;
    constructor(props: { name: string }) {
      this.api = inject.scoped(Api, props.name);
    }
  }
  const prepare = (name: string) =>
    createModel(Page, { name }, { injector: root, deferred: true });
  const discarded = prepare('discarded');
  discarded.destroy();
  const page = prepare('committed');
  expect(log).toEqual([]);
  page.injector.activate();
  expect(log).toEqual(['watch committed', 'start committed']);
  page.destroy();
  expect(log).toEqual(['watch committed', 'start committed', 'stop committed']);
});

test('existing aliases, values and factories take precedence and optional preserves errors', () => {
  const dispose = vi.fn();
  class Session {
    [Symbol.dispose] = dispose;
  }
  class Alias extends Session {}
  const external = new Session();
  const broken = inject.token('broken', {
    factory() {
      throw Error('offline');
    },
  });
  const missing = inject.token<undefined>('missing');
  const app = createInjector([Session, { provide: Alias, useExisting: Session }]);
  const child = app.createChild([
    { provide: Alias, useValue: external },
    { provide: missing, useValue: undefined },
  ]);
  child.run(() => {
    expect(inject.scoped(Alias)).toBe(external);
    expect(inject.singleton(Alias)).toBe(inject.get(Session));
    expect(inject.optional(missing)).toBeUndefined();
    expect(() => inject.optional(broken)).toThrow('offline');
  });
  child.destroy();
  expect(dispose).not.toHaveBeenCalled();
  app.destroy();
  expect(dispose).toHaveBeenCalledOnce();
  expect(() => inject.optional(missing)).toThrow('context');
});

test('factories retain their declaring scope across await and calls in another scope', async () => {
  const page = createInjector([Cart]);
  using other = createInjector([Cart]);
  const create = page.run(() => inject.factory(Product));
  await Promise.resolve();
  expect(getCurrentInjector()).toBeUndefined();
  const a = create({ id: 1 });
  const b = other.run(() => create({ id: 2 }, 'GBP'));
  expect(a.cart).toBe(page.get(Cart));
  expect(b.cart).toBe(a.cart);
  expect(b.owner.parent).toBe(page);
  expect(a.owner).not.toBe(b.owner);
  expect(a.currency).toBe('EUR');
  expect(b.currency).toBe('GBP');
  page.destroy();
  expect(a.owner.destroyed).toBe(true);
  expect(b.owner.destroyed).toBe(true);
  expect(() => create({ id: 3 })).toThrow(/destroyed/);
  expect(() => inject.factory(Product)).toThrow('context');
});

test('using cleans up original hooks, reactions, pending when and queries once', async () => {
  const root = createInjector();
  const value = observable.box(1);
  const log: number[] = [];
  const changed = vi.fn();
  const disposed = vi.fn();
  const stopped = vi.fn();
  const request = vi.fn(
    ({ signal }: QueryContext) =>
      new Promise<void>(() => {
        expect(signal.aborted).toBe(false);
      }),
  );
  class Live {
    result = query({ key: ['product'], fn: request });
    ready = when(() => value.get() === 3);
    constructor() {
      autorun(() => log.push(value.get()));
      reaction(() => value.get(), changed);
    }
    onMount(signal: AbortSignal) {
      expect(inject.get(Live)).toBe(this);
      return () => stopped(signal.aborted);
    }
    [Symbol.dispose]() {
      disposed(this);
    }
  }
  const live = root.run(() => inject(Live));
  const aborted = expect(live.ready).rejects.toThrow('WHEN_ABORTED');
  {
    using item = live;
    expect(item.result.isFetching).toBe(true);
    expect(Object.keys(item)).toEqual(['result', 'ready']);
    value.set(2);
  }
  await aborted;
  expect(request.mock.calls[0][0].signal.aborted).toBe(true);
  await expect(live.result.refetch()).rejects.toThrow('destroyed');
  value.set(3);
  expect(log).toEqual([1, 2]);
  expect(changed).toHaveBeenCalledOnce();
  expect(stopped).toHaveBeenCalledExactlyOnceWith(true);
  expect(disposed).toHaveBeenCalledExactlyOnceWith(live);
  expect(root.destroyed).toBe(false);
  live[Symbol.dispose]();
  root.destroy();
  expect(disposed).toHaveBeenCalledOnce();
  expect(stopped).toHaveBeenCalledOnce();
});

test('failed construction and mount close the partial model and leave its parent usable', () => {
  using root = createInjector([Cart]);
  const closed = vi.fn();
  class Broken {
    constructor(throwEarly: boolean) {
      inject.get(Injector).onDestroy(closed);
      if (throwEarly) throw Error('constructor');
    }
    onMount() {
      throw Error('mount');
    }
  }
  const create = root.run(() => inject.factory(Broken));
  expect(() => create(true)).toThrow('constructor');
  expect(() => create(false)).toThrow('mount');
  expect(closed).toHaveBeenCalledTimes(2);
  expect(root.get(Cart)).toBeInstanceOf(Cart);
  expect(getCurrentInjector()).toBeUndefined();
});

test('nested models and shared services wait for a commit and follow their own lifetimes', () => {
  const log: string[] = [];
  class Form {
    constructor(readonly name: string) {
      autorun(() => log.push('watch ' + name));
    }
    onMount() {
      log.push('start ' + this.name);
      return () => log.push('stop ' + this.name);
    }
  }
  class Session {
    form = inject(Form, 'shared');
    onMount() {
      expect(inject.get(Session)).toBe(this);
      log.push('session');
    }
  }
  class Page {
    form = inject(Form, 'page');
    session = inject.singleton(Session);
    constructor() {
      using gone = inject(Form, 'closed');
      expect(gone.name).toBe('closed');
    }
  }
  const root = createInjector();
  const prepare = () => createModel(Page, {}, { injector: root, deferred: true });
  const first = prepare();
  first.destroy();
  const next = prepare();
  expect(next.model.session).toBe(first.model.session);
  expect(log).toEqual([]);
  next.injector.activate();
  expect(log).toEqual(['watch page', 'start page', 'watch shared', 'start shared', 'session']);
  next.destroy();
  expect(log.at(-1)).toBe('stop page');
  root.destroy();
  expect(log.at(-1)).toBe('stop shared');
});

test('a lazy dialog gets a blank draft each time and closes on success, cancel or failure', async () => {
  const signals: AbortSignal[] = [];
  const page = createModel(
    ProductPage,
    {},
    {
      providers: [
        {
          provide: showDialog,
          async useValue(form: ProductForm, signal: AbortSignal) {
            signals.push(signal);
            expect(form.draft).toBe('');
            form.draft = 'Тест';
            await Promise.resolve();
            expect(signal.aborted).toBe(false);
            if (form.product.id === 3) throw Error('offline');
            return form.product.id === 1;
          },
        },
      ],
    },
  );
  await expect(page.model.openForm(1)).resolves.toBe('Тест');
  await expect(page.model.openForm(2)).resolves.toBeNull();
  await expect(page.model.openForm(3)).rejects.toThrow('offline');
  expect(signals.map((s) => s.aborted)).toEqual([true, true, true]);
  page.destroy();
});

test('lazy shares an in-flight named export and caches only its constructor', async () => {
  using root = createInjector([{ provide: showDialog, useValue: async () => true }]);
  const load = vi.fn(() =>
    import('../examples/models/product-form').then((m) => m.ProductForm),
  );
  const create = root.run(() => inject.lazy(load));
  expect(load).not.toHaveBeenCalled();
  const [first, second] = await Promise.all([create({ id: 1 }), create({ id: 2 })]);
  expect(first).not.toBe(second);
  first.draft = 'test';
  expect(second.draft).toBe('');
  expect(second.product.id).toBe(2);
  expect((await create({ id: 1 })).draft).toBe('');
  expect(load).toHaveBeenCalledOnce();
});

test('a rejected lazy load can retry and a failed constructor does not invalidate the module', async () => {
  using root = createInjector();
  class Form {
    constructor(valid: boolean) {
      if (!valid) throw Error('invalid');
    }
  }
  const load = vi
    .fn(async () => Form)
    .mockImplementationOnce(() => {
      throw Error('sync');
    })
    .mockRejectedValueOnce(Error('network'));
  const create = root.run(() => inject.lazy(load));
  await expect(create(true)).rejects.toThrow('sync');
  const failed = await Promise.allSettled([create(true), create(false)]);
  expect(failed.map((item) => item.status)).toEqual(['rejected', 'rejected']);
  await expect(create(false)).rejects.toThrow('invalid');
  await expect(create(true)).resolves.toBeInstanceOf(Form);
  expect(load).toHaveBeenCalledTimes(3);
});

test.each(['resolve', 'reject'])(
  'destroy cancels all lazy callers before a late %s',
  async (outcome) => {
    const root = createInjector();
    const built = vi.fn();
    class Form {
      constructor() {
        built();
      }
    }
    let finish!: () => void;
    const load = vi.fn(
      () =>
        new Promise<typeof Form>((resolve, reject) => {
          finish = () => (outcome === 'resolve' ? resolve(Form) : reject(Error('late')));
        }),
    );
    const create = root.run(() => inject.lazy(load));
    const pending = Promise.allSettled([create(), create()]);
    root.destroy();
    expect(await pending).toEqual(
      Array(2).fill({ status: 'rejected', reason: root.signal.reason }),
    );
    finish();
    await expect(create()).rejects.toThrow('destroyed');
    expect(load).toHaveBeenCalledOnce();
    expect(built).not.toHaveBeenCalled();
  },
);

test('constructor tuples and return types survive both factories and module shapes', async () => {
  using root = createInjector([Cart, { provide: showDialog, useValue: async () => true }]);
  const { direct, sync, lazy, named, optional } = root.run(() => ({
    direct: inject(Product, { id: 1 }),
    sync: inject.factory(Product),
    lazy: inject.lazy(() => import('../examples/models/product-form')),
    named: inject.lazy(() =>
      import('../examples/models/product-form').then((m) => m.ProductForm),
    ),
    optional: inject.optional(Cart),
  }));
  expectTypeOf(direct).toEqualTypeOf<Product & Disposable>();
  expectTypeOf(sync).parameters.toEqualTypeOf<ConstructorParameters<typeof Product>>();
  expectTypeOf(lazy).parameters.toEqualTypeOf<[{ id: number }]>();
  expectTypeOf(named).toEqualTypeOf(lazy);
  expectTypeOf(await lazy({ id: 1 })).toEqualTypeOf<ProductForm & Disposable>();
  expectTypeOf(optional).toEqualTypeOf<Cart | null>();
  const scoped = root.run(() => inject.scoped(Product, { id: 2 }, 'GBP'));
  expectTypeOf(scoped).toEqualTypeOf<Product>();
  expect(scoped.currency).toBe('GBP');
  expectTypeOf(root.run(() => inject.scoped<Cart>(Cart))).toEqualTypeOf<Cart>();
  expectTypeOf(root.run(() => inject.provide(Product, { id: 3 }, 'GBP'))).toEqualTypeOf<void>();
  expectTypeOf(root.run(() => inject.provide(Cart))).toEqualTypeOf<void>();
  expectTypeOf(
    root.run(() => inject.provide<typeof Product>(Product, { id: 3 })),
  ).toEqualTypeOf<void>();
  if (false) {
    // @ts-expect-error Missing required parameter.
    inject(Product);
    // @ts-expect-error Missing required scoped constructor parameter.
    inject.scoped(Product);
    // @ts-expect-error The scoped constructor expects a numeric id.
    inject.scoped(Product, { id: '1' });
    // @ts-expect-error Too many scoped constructor parameters.
    inject.scoped(Product, { id: 1 }, 'EUR', false);
    // @ts-expect-error A lookup token cannot be constructed.
    inject.scoped(showDialog);
    // @ts-expect-error Missing required provider constructor parameter.
    inject.provide(Product);
    // @ts-expect-error The provider expects a numeric id.
    inject.provide(Product, { id: '1' });
    // @ts-expect-error Too many provider constructor parameters.
    inject.provide(Product, { id: 1 }, 'EUR', false);
    // @ts-expect-error A lookup token cannot be constructed.
    inject.provide(showDialog);
    // @ts-expect-error Product has a required parameter.
    inject.singleton(Product);
    // @ts-expect-error A lookup token cannot be constructed.
    inject(showDialog);
    // @ts-expect-error The field is numeric.
    sync({ id: '1' });
    // @ts-expect-error A class or a module with a default class is required.
    inject.lazy(() => import('../examples/models/dialog'));
    // @ts-expect-error A lazy call requires the same parameter as the constructor.
    lazy();
  }
});

test('scoped supports generic constructors and zero-argument overloads', () => {
  class Box<T> {
    constructor(readonly value: T) {}
  }
  class OptionalBox<T> {
    constructor(readonly value?: T) {}
  }
  class Api {
    constructor();
    constructor(id: string);
    constructor(readonly id = 'default') {}
  }
  using root = createInjector();
  const box = root.run(() => inject.scoped(Box, 'value'));
  const optional = root.run(() => inject.scoped(OptionalBox, 1));
  const api = root.run(() => inject.scoped(Api));
  expectTypeOf(box).toEqualTypeOf<Box<unknown>>();
  expectTypeOf(optional).toEqualTypeOf<OptionalBox<unknown>>();
  expectTypeOf(api).toEqualTypeOf<Api>();
  expect(box.value).toBe('value');
  expect(optional.value).toBe(1);
  expect(api.id).toBe('default');
  expect(root.run(() => inject.scoped<Api>(Api))).toBe(api);
  const child = root.createChild();
  expect(child.run(() => inject.scoped(Api, 'child')).id).toBe('child');
  const empty = child.run(() => inject.scoped(OptionalBox));
  expectTypeOf(empty).toEqualTypeOf<OptionalBox<unknown>>();
  expect(empty.value).toBeUndefined();
  if (false) {
    // @ts-expect-error The generic constructor still requires its argument.
    inject.scoped(Box);
    // @ts-expect-error The overloaded constructor expects a string.
    inject.scoped(Api, 1);
    // @ts-expect-error The generic constructor accepts only one argument.
    inject.scoped(Box, 1, 2);
  }
});

test('generic classes work across owned, shared and lookup injection APIs', async () => {
  class Box<T> {
    constructor(readonly value: T) {}
  }
  class OptionalBox<T> {
    constructor(readonly value?: T) {}
  }
  class GenericModel<T> {
    readonly dependency = inject.scoped(OptionalBox<string>);
    constructor(readonly value: T) {}
  }
  using root = createInjector();
  using direct = root.run(() => inject(Box, 'owned'));
  using directTyped = root.run(() => inject(Box<string>, 'typed'));
  using model = root.run(() => inject(GenericModel<number>, 1));
  const shared = root.run(() => inject.scoped(Box<string>, 'shared'));
  const singleton = root.run(() => inject.singleton(OptionalBox));
  const singletonTyped = root.run(() => inject.singleton(OptionalBox<string>));
  const found = root.run(() => inject.get(Box));
  const foundTyped = root.run(() => inject.get(Box<string>));
  const foundExplicit = root.run(() => inject.get<Box<string>>(Box));
  const optional = root.run(() => inject.optional(Box));
  const optionalTyped = root.run(() => inject.optional(Box<string>));
  const optionalExplicit = root.run(() => inject.optional<Box<string>>(Box));
  const factory = root.run(() => inject.factory(Box));
  const factoryTyped = root.run(() => inject.factory(Box<string>));
  using made = factory(1);
  using madeTyped = factoryTyped('factory');
  const lazy = root.run(() => inject.lazy(async () => Box));
  const lazyTyped = root.run(() => inject.lazy(async () => ({ default: Box<string> })));
  using loaded = await lazy(2);
  using loadedTyped = await lazyTyped('lazy');
  const key = inject.token<Box<string>>('generic box');
  const alias = inject.token.shared<Box<string>>('generic box alias');
  root.provide([
    { provide: key, useExisting: Box<string> },
    { provide: alias, useExisting: key },
  ]);
  const byKey = root.run(() => inject.get(key));
  const byAlias = root.run(() => inject.get(alias));
  expectTypeOf(direct).toEqualTypeOf<Box<unknown> & Disposable>();
  expectTypeOf(directTyped).toEqualTypeOf<Box<string> & Disposable>();
  expectTypeOf(model).toEqualTypeOf<GenericModel<number> & Disposable>();
  expectTypeOf(model.dependency).toEqualTypeOf<OptionalBox<string>>();
  expectTypeOf(shared).toEqualTypeOf<Box<string>>();
  expectTypeOf(singleton).toEqualTypeOf<OptionalBox<unknown>>();
  expectTypeOf(singletonTyped).toEqualTypeOf<OptionalBox<string>>();
  expectTypeOf(found).toEqualTypeOf<Box<unknown>>();
  expectTypeOf(foundTyped).toEqualTypeOf<Box<string>>();
  expectTypeOf(foundExplicit).toEqualTypeOf<Box<string>>();
  expectTypeOf(optional).toEqualTypeOf<Box<unknown> | null>();
  expectTypeOf(optionalTyped).toEqualTypeOf<Box<string> | null>();
  expectTypeOf(optionalExplicit).toEqualTypeOf<Box<string> | null>();
  expectTypeOf(factory).parameters.toEqualTypeOf<[value: unknown]>();
  expectTypeOf(factoryTyped).parameters.toEqualTypeOf<[value: string]>();
  expectTypeOf(made).toEqualTypeOf<Box<unknown> & Disposable>();
  expectTypeOf(madeTyped).toEqualTypeOf<Box<string> & Disposable>();
  expectTypeOf(lazy).parameters.toEqualTypeOf<[value: unknown]>();
  expectTypeOf(lazyTyped).parameters.toEqualTypeOf<[value: string]>();
  expectTypeOf(loaded).toEqualTypeOf<Box<unknown> & Disposable>();
  expectTypeOf(loadedTyped).toEqualTypeOf<Box<string> & Disposable>();
  expectTypeOf(byKey).toEqualTypeOf<Box<string>>();
  expectTypeOf(byAlias).toEqualTypeOf<Box<string>>();
  expect(direct.value).toBe('owned');
  expect(directTyped.value).toBe('typed');
  expect(model.value).toBe(1);
  expect(model.dependency).toBeInstanceOf(OptionalBox);
  expect(model.dependency).not.toBe(singleton);
  expect(shared.value).toBe('shared');
  expect(singletonTyped).toBe(singleton);
  for (const value of [
    found,
    foundTyped,
    foundExplicit,
    optional,
    optionalTyped,
    optionalExplicit,
    byKey,
    byAlias,
  ]) {
    expect(value).toBe(shared);
  }
  expect(made.value).toBe(1);
  expect(madeTyped.value).toBe('factory');
  expect(loaded.value).toBe(2);
  expect(loadedTyped.value).toBe('lazy');
  if (false) {
    // @ts-expect-error The generic constructor requires an argument.
    inject(Box);
    // @ts-expect-error The specialized constructor expects a string.
    inject(Box<string>, 1);
    // @ts-expect-error The specialized scoped constructor expects a string.
    inject.scoped(Box<string>, 1);
    // @ts-expect-error Singleton constructors cannot require arguments.
    inject.singleton(Box);
    // @ts-expect-error The factory requires an argument.
    factory();
    // @ts-expect-error The specialized factory expects a string.
    factoryTyped(1);
    // @ts-expect-error The lazy factory requires an argument.
    lazy();
    // @ts-expect-error The specialized lazy factory expects a string.
    lazyTyped(1);
    // @ts-expect-error The token fixes Box's value type to string.
    inject.get<Box<number>>(key);
    // @ts-expect-error The shared token also fixes the value type.
    inject.optional<Box<number>>(alias);
  }
});

test('a failed shared service rolls back its own work and can retry without closing dependencies', () => {
  const root = createInjector();
  const dispose = vi.fn();
  const released = vi.fn();
  const sharedCleanup = vi.fn();
  root.onDestroy(sharedCleanup);
  const source = observable.box(0);
  const events: number[] = [];
  const forms: Cart[] = [];
  let ready = false;
  class Session {
    ngOnDestroy = released;
  }
  class Service {
    session = inject.singleton(Session);
    ngOnDestroy = dispose;
    constructor(readonly name: string) {
      forms.push(inject(Cart));
      inject.get(Injector).onDestroy(sharedCleanup);
      autorun(() => events.push(source.get()));
    }
    onMount() {
      if (!ready) throw Error('not ready');
    }
  }
  const start = () => root.run(() => inject.scoped(Service, 'shared'));
  expect(start).toThrow('not ready');
  expect(dispose).toHaveBeenCalledOnce();
  expect(forms[0].owner.destroyed).toBe(true);
  expect(released).not.toHaveBeenCalled();
  expect(sharedCleanup).not.toHaveBeenCalled();
  source.set(1);
  expect(events).toEqual([0]);
  ready = true;
  const service = start();
  expect(service.session).toBe(root.get(Session));
  expect(service.name).toBe('shared');
  source.set(2);
  root.destroy();
  expect(events).toEqual([0, 1, 2]);
  expect(dispose).toHaveBeenCalledTimes(2);
  expect(released).toHaveBeenCalledOnce();
  expect(sharedCleanup).toHaveBeenCalledOnce();
});

test('no-argument cycles fail at the repeated constructor while parameterized trees can recurse', () => {
  using root = createInjector();
  class Parent {
    child: Child = inject(Child);
  }
  class Child {
    parent: Parent = inject(Parent);
  }
  class Branch {
    child?: Branch;
    constructor(depth: number) {
      if (depth) this.child = inject(Branch, depth - 1);
    }
  }
  expect(() => root.run(() => inject(Parent))).toThrow(/Circular Parent/);
  expect(root.run(() => inject(Branch, 2)).child?.child).toBeInstanceOf(Branch);
});

test('a stalled import and live parents do not keep released models or owners reachable', () => {
  execFileSync(process.execPath, ['--expose-gc', 'tests/fixtures/model-gc.mjs']);
});

test('a shared service can retry a failed deferred mount from another view', () => {
  using root = createInjector();
  const events: number[] = [];
  const source = observable.box(0);
  let ready = false;
  class Session {
    constructor() {
      autorun(() => events.push(source.get()));
    }
    onMount() {
      if (!ready) throw Error('mount failed');
    }
  }
  class Page {
    session = inject.singleton(Session);
  }
  const render = () => createModel(Page, {}, { injector: root, deferred: true });
  const first = render();
  expect(() => first.injector.activate()).toThrow('mount failed');
  expect(first.injector.destroyed).toBe(true);
  source.set(1);
  expect(events).toEqual([0]);
  ready = true;
  const second = render();
  second.injector.activate();
  expect(second.model.session).not.toBe(first.model.session);
  expect(root.get(Session)).toBe(second.model.session);
  expect(events).toEqual([0, 1]);
});

test('the default dialog opens with an empty draft even when editing the same product twice', async () => {
  const prompt = vi.fn().mockReturnValueOnce('Тест').mockReturnValueOnce(null);
  vi.stubGlobal('window', { prompt });
  try {
    using root = createInjector();
    const page = root.run(() => inject(ProductPage));
    await expect(page.openForm(7)).resolves.toBe('Тест');
    await expect(page.openForm(7)).resolves.toBeNull();
    expect(prompt.mock.calls).toEqual([
      ['#7', ''],
      ['#7', ''],
    ]);
  } finally {
    vi.unstubAllGlobals();
  }
});
