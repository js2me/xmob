import {
  autorun,
  component,
  computed,
  createAtom,
  createInjector,
  Injector,
  inject,
  Injectable,
  InjectionToken,
  observable,
  observer,
  reaction,
  runInAction,
  when,
} from '@xmob/core';
import { createModel } from '@xmob/core/model';
import { createModule, type ModuleContext } from '@xmob/core/modules';
import { expect, expectTypeOf, test, vi } from 'vitest';

test('models own one shallow props object and apply updates in a batch', () => {
  const changes: string[] = [];
  const file = { id: 7 };
  type Props = { file: typeof file; name: string; prefix?: string };
  class Row {
    constructor(readonly props: Props) {
      autorun(() => {
        changes.push((props.prefix ?? '') + props.name);
      });
    }
  }
  const row = createModel(Row, { file, name: 'one', prefix: '>' });
  const props = row.model.props;
  expect(props.file).toBe(file);
  row.update({ file, name: 'two' });
  expect(row.model.props).toBe(props);
  expect(Object.keys(props)).toEqual(['file', 'name']);
  row.update({ file, name: 'two', prefix: '+' });
  row.update({ file, name: 'two', prefix: '+' });
  row.destroy();
  row.update({ file, name: 'ignored' });
  expect(props.name).toBe('two');
  expect(changes).toEqual(['>one', 'two', '+two']);
});

test('model providers shadow a shared root default and follow the local lifetime', () => {
  @Injectable({ providedIn: 'root' })
  class ImagesFactory {
    ngOnDestroy = vi.fn();
  }
  class Avatar {
    factory = inject.get(ImagesFactory);
  }
  @inject.model({ providers: [ImagesFactory] as const })
  class LocalAvatar extends Avatar {}
  const injector = createInjector();
  const shared = createModel(Avatar, {}, { injector });
  const sibling = createModel(Avatar, {}, { injector });
  const local = createModel(LocalAvatar, {}, { injector });
  const other = createModel(LocalAvatar, {}, { injector });
  const preview = createModel(Avatar, {}, { injector: local.injector });
  const factory = local.model.factory;
  const root = injector.get(ImagesFactory);

  expect(shared.model.factory).toBe(root);
  expect(sibling.model.factory).toBe(root);
  expect(factory).not.toBe(root);
  expect(other.model.factory).not.toBe(factory);
  expect(preview.model.factory).toBe(factory);

  shared.destroy();
  local.destroy();
  expect(factory.ngOnDestroy).toHaveBeenCalledOnce();
  expect(other.model.factory.ngOnDestroy).not.toHaveBeenCalled();
  expect(root.ngOnDestroy).not.toHaveBeenCalled();
  injector.destroy();
  expect(root.ngOnDestroy).toHaveBeenCalledOnce();
  expect(other.model.factory.ngOnDestroy).toHaveBeenCalledOnce();
  expect(factory.ngOnDestroy).toHaveBeenCalledOnce();
});

test('an observed getter reuses its local factory and only rebuilds images on size changes', () => {
  class ImagesFactory {
    create = vi.fn((size: number) => ({ size }));
  }
  @inject.model({ providers: [ImagesFactory] })
  class Avatar {
    private factory = inject.get(ImagesFactory);
    constructor(readonly props: { id: string; compact: boolean }) {}

    @computed
    get images() {
      return this.factory.create(this.props.compact ? 64 : 128);
    }
  }
  class Preview {
    avatar = inject.get(Avatar);
    factory = inject.get(ImagesFactory);
  }
  const local = createModel(Avatar, { id: 'a', compact: false });
  const preview = createModel(Preview, {}, { injector: local.injector });
  const { avatar, factory } = preview.model;
  expect(factory.create).not.toHaveBeenCalled();

  const seen: number[] = [];
  preview.injector.run(() => autorun(() => seen.push(avatar.images.size)));
  const initial = avatar.images;
  local.update({ id: 'b', compact: false });
  expect(avatar.images).toBe(initial);
  local.update({ id: 'b', compact: true });
  expect(avatar.images).not.toBe(initial);
  expect(seen).toEqual([128, 64]);
  expect(factory.create).toHaveBeenCalledTimes(2);
  local.destroy();
});

test('a keepAlive getter reuses the service between independent reads of model props', () => {
  const create = vi.fn((size: number) => ({ size }));
  class Avatar {
    constructor(readonly props: { id: string; compact: boolean }) {}

    @computed({ keepAlive: true })
    get images() {
      return create(this.props.compact ? 64 : 128);
    }
  }
  const scope = createModel(Avatar, { id: 'a', compact: false });
  const avatar = scope.model;
  const first = avatar.images;
  expect(avatar.images).toBe(first);
  scope.update({ id: 'b', compact: false });
  expect(runInAction(() => avatar.images)).toBe(first);
  scope.update({ id: 'b', compact: true });
  expect(create).toHaveBeenCalledOnce();
  const small = avatar.images;
  expect(small).toEqual({ size: 64 });
  expect(avatar.images).toBe(small);
  expect(create).toHaveBeenCalledTimes(2);
  scope.destroy();
});

test('inject.model preserves class identity and inherits only the omitted options', () => {
  const label = inject.token<string>('label');
  using root = createInjector();
  using other = createInjector();
  let original!: Function;
  function remember(Class: Function) {
    original = Class;
  }
  @inject.model({ injector: root, providers: [{ provide: label, useValue: 'base' }] })
  @remember
  class Base {
    label = inject.get(label);
  }
  expect(Base).toBe(original);
  expect(Object.hasOwn(Base, 'injector')).toBe(false);
  expect(Object.hasOwn(Base, 'providers')).toBe(false);

  class Inherited extends Base {}
  @inject.model()
  class Decorated extends Base {}
  @inject.model({ injector: other })
  class OtherRoot extends Base {}
  @inject.model({ providers: [{ provide: label, useValue: 'local' }] })
  class Local extends Base {}

  const local = createModel(Local, {});
  expect(local.model.label).toBe('local');
  expect(local.injector.parent).toBe(root);
  const separate = createModel(OtherRoot, {});
  expect(separate.model.label).toBe('base');
  expect(separate.injector.parent).toBe(other);
  for (const Model of [Base, Inherited, Decorated]) {
    const scope = createModel(Model, {});
    expect(scope.model.label).toBe('base');
    expect(scope.injector.parent).toBe(root);
    expect(scope.injector.get(Model)).toBe(scope.model);
  }
});

test('unrelated class properties cannot configure a model or a factory', () => {
  using root = createInjector();
  class Local {}
  class Page {
    service = inject.optional(Local);
  }
  Object.assign(Page, { injector: root, providers: [Local] });
  const page = createModel(Page, {});
  expect(page.injector.parent).toBeUndefined();
  expect(page.model.service).toBeNull();
  expect(root.run(() => inject(Page)).service).toBeNull();
  page.destroy();
});

test('a model uses its configured parent unless createModel overrides it for a single mount', () => {
  const url = inject.token<string>('API_URL');
  using root = createInjector([{ provide: url, useValue: '/api' }]);
  using other = createInjector([{ provide: url, useValue: '/test' }]);
  class Session {}
  class Local {
    [Symbol.dispose] = vi.fn();
  }
  @inject.model({ injector: root, providers: [Local] })
  class AppModel {
    url = inject.get(url);
    local = inject.get(Local);
    session = inject.singleton(Session);
  }
  const first = createModel(AppModel, {});
  const test = createModel(AppModel, {}, { injector: other });
  const second = createModel(AppModel, {});
  expect(first.injector.parent).toBe(root);
  expect(first.model.url).toBe('/api');
  expect(test.model.url).toBe('/test');
  expect(test.model.session).not.toBe(first.model.session);
  expect(second.model.session).toBe(first.model.session);
  expect(second.model.local).not.toBe(first.model.local);
  first.destroy();
  expect(root.destroyed).toBe(false);
  root.destroy();
  expect(first.model.local[Symbol.dispose]).toHaveBeenCalledOnce();
  expect(second.model.local[Symbol.dispose]).toHaveBeenCalledOnce();
  expect(test.model.local[Symbol.dispose]).not.toHaveBeenCalled();
  expect(() => createModel(AppModel, {})).toThrow(/destroyed/);
  test.destroy();
});

test('decorated providers resolve before fields and constructor with per-token overrides', () => {
  const base = new InjectionToken<string>('base');
  const url = new InjectionToken<string>('url');
  const alias = new InjectionToken<string>('alias');
  const fallback = vi.fn(() => '/default');
  class Client {
    url = inject.get(alias);
  }
  class LocalClient extends Client {}
  @inject.model({
    providers: [
      { provide: base, useFactory: fallback },
      { provide: url, useFactory: () => inject.get(base) + '/avatar' },
      { provide: alias, useExisting: url },
      { provide: Client, useClass: LocalClient },
    ],
  })
  class Avatar {
    client = inject.get(Client);
    readonly base: string;
    constructor() {
      this.base = inject.get(base);
    }
  }
  const override = createModel(
    Avatar,
    {},
    { providers: [{ provide: base, useValue: '/test' }] },
  );
  expect(override.model.base).toBe('/test');
  expect(override.model.client).toBeInstanceOf(LocalClient);
  expect(override.model.client.url).toBe('/test/avatar');
  expect(fallback).not.toHaveBeenCalled();
  override.destroy();

  const original = createModel(Avatar, {});
  expect(original.model.client.url).toBe('/default/avatar');
  expect(fallback).toHaveBeenCalledOnce();
  original.destroy();
});

test('a microfrontend owns its mounted models and services across reconnects', async () => {
  const workspace = new InjectionToken<string>('workspace');
  const root = createInjector([{ provide: workspace, useValue: 'shared' }]);
  const host = createModule(root);
  const page = observable.box(1);
  const log: string[] = [];
  class Request {
    name = inject.get(workspace);
    ngOnDestroy() {
      log.push('request');
    }
  }
  @inject.model({ providers: [Request] })
  class Panel {
    request = inject.get(Request);
    ngOnDestroy() {
      log.push('panel');
    }
  }
  class Row {
    panel = inject.get(Panel);
    constructor() {
      autorun(({ onCleanup }) => {
        log.push('page ' + page.get());
        onCleanup(() => log.push('cancel'));
      });
    }
    ngOnDestroy() {
      log.push('row');
    }
  }
  const panels: Panel[] = [];
  const load = () => ({
    mount({ injector }: ModuleContext) {
      const panel = createModel(Panel, {}, { injector });
      const row = createModel(Row, {}, { injector: panel.injector });
      expect(row.model.panel).toBe(panel.model);
      expect(row.model.panel.request.name).toBe('shared');
      panels.push(panel.model);
      return () => panel.destroy();
    },
  });
  const first = host.connect('files', load);
  await first.ready;
  first.disconnect();
  first.disconnect();
  page.set(2);
  expect(log).toEqual(['page 1', 'row', 'cancel', 'panel', 'request']);
  await host.connect('files', load).ready;
  expect(panels[0]).not.toBe(panels[1]);
  expect(panels[0].request).not.toBe(panels[1].request);
  expect(root.get(workspace)).toBe('shared');
  host.destroy();
  expect(log.slice(5)).toEqual(['page 2', 'row', 'cancel', 'panel', 'request']);
  root.destroy();
});

test('a failed constructor releases its partially initialized scope and leaves siblings alive', () => {
  const parent = createInjector();
  const stop = vi.fn();
  class Broken {
    constructor() {
      inject.get(Injector).onDestroy(stop);
      throw new Error('cannot start');
    }
  }
  const sibling = createModel(class {}, {}, { injector: parent });
  expect(() => createModel(Broken, {}, { injector: parent })).toThrow('cannot start');
  expect(stop).toHaveBeenCalledOnce();
  expect(sibling.injector.destroyed).toBe(false);
  parent.destroy();
  expect(stop).toHaveBeenCalledOnce();
});

test('failed startup reports both initialization and cleanup errors', () => {
  class Broken {
    constructor() {
      inject.get(Injector).onDestroy(() => {
        throw new Error('cleanup');
      });
      throw new Error('start');
    }
  }
  expect(() => createModel(Broken, {})).toThrow(AggregateError);
});

test('the public component infers model props and gives a clear error without the plugin', () => {
  class Service {}
  @inject.model({ providers: [Service] })
  class User {
    constructor(readonly props: { id: string }) {}
  }
  const define = () =>
    component(User, (user) => {
      expectTypeOf(user).toEqualTypeOf<User>();
      return user.props.id;
    });
  if (false) {
    // @ts-expect-error User requires props. Register it with useFactory.
    inject.model({ providers: [User] });
    // @ts-expect-error Supply an injector instance.
    inject.model({ injector: () => createInjector() });
    // @ts-expect-error Reject misspelled options at the point of declaration.
    inject.model({ provdiers: [Service] });
    // @ts-expect-error Only component accepts a fallback.
    inject.model({ fallback: null });
    const view = (user: User) => user.props.id;
    component(User, view, {
      fallback: (props) => {
        expectTypeOf(props).toEqualTypeOf<{ id: string }>();
        return props.id;
      },
    });
    component(User, view, { fallback: null });
    // @ts-expect-error Only the model determines which props a fallback can require.
    component(User, view, { fallback: (props: { id: number }) => props.id });
    // @ts-expect-error The model supplies the parent injector.
    component(User, view, { injector: createInjector() });
    // @ts-expect-error Local providers belong on the class, including with a fallback.
    component(User, view, { fallback: null, providers: [Service] });
    // @ts-expect-error Headless models have no fallback view.
    createModel(User, { id: 'key' }, { fallback: 'loading' });
  }
  type ViewProps = Parameters<ReturnType<typeof define>>[0];
  expectTypeOf<ViewProps['id']>().toEqualTypeOf<string>();
  expectTypeOf<{}>().not.toExtend<ViewProps>();
  expect(define).toThrow(/xmob\(\).*Vite/);
  expect(() => observer(() => null)).toThrow(/xmob\(\).*Vite/);
});

test('a child committing first rolls back a failing parent startup and leaves its host usable', () => {
  const host = createInjector();
  const stopped = vi.fn();
  const childStarted = vi.fn();
  class Parent {
    constructor() {
      autorun(({ onCleanup: cleanup }) => cleanup(stopped));
      autorun(() => {
        throw new Error('activation');
      });
    }
  }
  class Child {
    parent = inject.get(Parent);
    constructor() {
      autorun(childStarted);
    }
  }
  const parent = createModel(Parent, {}, { injector: host, deferred: true });
  const child = createModel(Child, {}, { injector: parent.injector, deferred: true });
  expect(() => child.injector.activate()).toThrow('activation');
  expect(stopped).toHaveBeenCalledOnce();
  expect(childStarted).not.toHaveBeenCalled();
  expect(parent.injector.destroyed).toBe(true);
  expect(child.injector.destroyed).toBe(true);
  expect(host.destroyed).toBe(false);
  host.destroy();
  expect(stopped).toHaveBeenCalledOnce();
});

test('a staged model can cancel work before commit and activate remaining tasks only once', async () => {
  const source = observable.box(1);
  const skipped = vi.fn();
  const runs: number[] = [];
  class Model {
    waiting = when(() => source.get() > 5);
    constructor() {
      autorun(skipped)();
      reaction(skipped, skipped)();
      when(() => true, skipped, { timeout: 1 })();
      autorun(skipped, { delay: 1 })();
      autorun(() => {
        runs.push(source.get());
      });
    }
  }
  const row = createModel(Model, {}, { deferred: true });
  expect(runs).toEqual([]);
  source.set(2);
  row.injector.activate();
  row.injector.activate();
  source.set(3);
  expect(runs).toEqual([2, 3]);
  const aborted = expect(row.model.waiting).rejects.toThrow('WHEN_ABORTED');
  row.destroy();
  await aborted;
  source.set(6);
  expect(runs).toEqual([2, 3]);
  expect(skipped).not.toHaveBeenCalled();
});

test('a model requested by a deferred view never registers cleanup with the parent', () => {
  const host = createInjector();
  const onDestroy = vi.spyOn(host, 'onDestroy');
  const start = vi.fn();
  class Panel {
    constructor() {
      autorun(start);
    }
  }
  const abandoned = createModel(Panel, {}, { injector: host, deferred: true });
  expect(onDestroy).not.toHaveBeenCalled();
  abandoned.destroy();
  const committed = createModel(Panel, {}, { injector: host, deferred: true });
  committed.injector.activate();
  expect(onDestroy).not.toHaveBeenCalled();
  expect(start).toHaveBeenCalledOnce();
  host.destroy();
});

test('preparing a model keeps constructor reads temporary when the render is abandoned', () => {
  const observed = vi.fn();
  const source = createAtom('external', observed);
  const read = vi.fn(() => {
    source.reportObserved();
    return {};
  });
  class Avatar {
    images = computed(read, { keepAlive: true });
    first = this.images.get();
    second = this.images.get();
  }
  const scope = createModel(Avatar, {}, { deferred: true });
  expect(scope.model.first).toBe(scope.model.second);
  scope.destroy();
  expect(read).toHaveBeenCalledOnce();
  expect(observed).not.toHaveBeenCalled();
});
