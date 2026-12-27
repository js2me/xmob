import { expect, expectTypeOf, test, vi } from 'vitest';
import { effect } from '@xmob/core/signals';
import * as di from '@xmob/core/di';
import {
  createInjector,
  inject,
  Injectable,
  InjectionToken,
  DestroyRef,
  Injector,
  getCurrentInjector,
  runInInjectionContext,
  type Type,
  type Token,
  type Provider,
  type InjectOptions,
} from '@xmob/core';

test('both public entry points share one injector, token and lifetime API', () => {
  const api: typeof di = {
    createInjector,
    inject,
    Injectable,
    InjectionToken,
    DestroyRef,
    Injector,
    getCurrentInjector,
    runInInjectionContext,
  };
  expectTypeOf<Type<Store>>().toEqualTypeOf<di.Type<Store>>();
  expectTypeOf<Token<string>>().toEqualTypeOf<di.Token<string>>();
  expectTypeOf<Provider<string>>().toEqualTypeOf<di.Provider<string>>();
  expectTypeOf<InjectOptions>().toEqualTypeOf<di.InjectOptions>();
  for (const key of Object.keys(api) as (keyof typeof api)[]) expect(api[key]).toBe(di[key]);

  const root = createInjector();
  const tab = root.createChild([Store, { provide: name, useValue: 'project-a' }]);
  const store = di.runInInjectionContext(tab, () => inject(Store));
  expect(store.name).toBe('project-a');
  expect(store.lifecycle).toBe(tab.get(di.DestroyRef));
  root.destroy();
  expect(store.lifecycle.signal.aborted).toBe(true);
});

const name = new InjectionToken<string>('name');
const alias = new InjectionToken<Store>('alias');
class Store {
  name = inject(name);
  owner = inject(Injector);
  lifecycle = inject(DestroyRef);
  ngOnDestroy = vi.fn();
}

test('resolution runs inside the declaring injector, with lazy singletons and aliases', () => {
  const factory = vi.fn(() => new Store());
  const root = createInjector([
    { provide: name, useValue: 'root' },
    { provide: Store, useFactory: factory },
  ]);
  const child = root.createChild([
    { provide: alias, useExisting: Store },
    { provide: name, useValue: 'child' },
  ]);
  expect(factory).not.toHaveBeenCalled();
  const store = child.get(alias);
  expect(store.name).toBe('root');
  expect(store.owner).toBe(root);
  expect(store).toBe(child.get(Store));
  expect(child.get(name)).toBe('child');
  expect(child.get(name, { skipSelf: true })).toBe('root');
  expect(child.get(Store, { self: true, optional: true })).toBeNull();
  expect(factory).toHaveBeenCalledOnce();
  child.destroy();
  expect(store.lifecycle.signal.aborted).toBe(false);
  root.destroy();
  root.destroy();
  expect(store.ngOnDestroy).toHaveBeenCalledOnce();
  expect(store.lifecycle.signal.aborted).toBe(true);
  expect(() => child.get(Store)).toThrow(/destroyed/);
});

test('each root owns its default services and children may override them', () => {
  @Injectable({ providedIn: 'root' })
  class Api {}
  const request = new InjectionToken('request', { factory: () => ({ api: inject(Api) }) });
  const a = createInjector();
  const b = createInjector();
  const child = a.createChild([Api]);
  expect(child.get(request).api).toBe(a.get(Api));
  expect(child.get(Api)).not.toBe(a.get(Api));
  expect(a.get(request)).not.toBe(b.get(request));
  expect(child.run(() => inject(Api))).toBe(child.get(Api));
  a.destroy();
  b.destroy();
});

test('injection context is synchronous, nested and restored after errors', async () => {
  const a = createInjector([{ provide: name, useValue: 'a' }]);
  const b = createInjector([{ provide: name, useValue: 'b' }]);
  await runInInjectionContext(a, async () => {
    expect(() =>
      b.run(() => {
        throw new Error(inject(name));
      }),
    ).toThrow('b');
    expect(inject(name)).toBe('a');
    await Promise.resolve();
    expect(() => inject(name)).toThrow(/context/);
  });
  a.destroy();
  b.destroy();
});

test('cycles are detected, optional and undefined values are distinguishable, failed factories can retry', () => {
  const token = new InjectionToken<undefined>('undefined');
  const optional = new InjectionToken<string>('missing');
  let attempts = 0;
  const root = createInjector([
    { provide: token, useValue: undefined },
    { provide: name, useFactory: () => (++attempts === 1 ? inject(name) : 'ok') },
  ]);
  expect(root.get(token)).toBeUndefined();
  expect(root.run(() => inject(optional, { optional: true }))).toBeNull();
  expect(() => root.get(optional)).toThrow('missing');
  expect(() => root.get(name)).toThrow(/Circular/);
  expect(root.get(name)).toBe('ok');
  root.destroy();
});

test('destruction releases descendants first and runs all cleanups even after a failure', () => {
  const log: string[] = [];
  const root = createInjector();
  const child = root.createChild();
  child.onDestroy(() => log.push('one'));
  child.onDestroy(() => {
    throw new Error('broken');
  });
  child.onDestroy(() => log.push('two'));
  root.onDestroy(() => log.push('parent'));
  expect(() => root.destroy()).toThrow(AggregateError);
  expect(child.destroyed).toBe(true);
  expect(log).toEqual(['two', 'one', 'parent']);
  expect(() => root.createChild()).toThrow(/destroyed/);
});

test('registration is atomic and distinguishes unresolved providers from cached undefined', () => {
  const cached = new InjectionToken<undefined>('cached');
  const factory = vi.fn(() => undefined);
  const root = createInjector([{ provide: cached, useFactory: factory }]);
  root.provide([
    { provide: name, useValue: 'first' },
    { provide: name, useValue: 'last' },
  ]);
  expect(root.get(cached)).toBeUndefined();
  expect(() =>
    root.provide([
      { provide: name, useValue: 'bad' },
      { provide: cached, useValue: undefined },
    ]),
  ).toThrow(/cached/);
  expect(root.get(name)).toBe('last');
  expect(root.get(cached)).toBeUndefined();
  expect(factory).toHaveBeenCalledOnce();
  root.destroy();
});

test('only owned providers are disposed, including class providers behind aliases', () => {
  const shared = { [Symbol.dispose]: vi.fn() };
  const external = new InjectionToken<typeof shared>('external');
  const root = createInjector([
    { provide: external, useValue: shared },
    { provide: name, useValue: 'owned' },
    { provide: Store, useClass: Store },
    { provide: alias, useExisting: Store },
  ]);
  expect(root.get(external)).toBe(shared);
  const store = root.get(alias);
  expect(store).toBe(root.get(Store));
  root.destroy();
  expect(store.ngOnDestroy).toHaveBeenCalledOnce();
  expect(shared[Symbol.dispose]).not.toHaveBeenCalled();
});

test('a provider that destroys its scope cannot publish an instance or be activated later', () => {
  const dispose = vi.fn();
  const value = new InjectionToken<Disposable>('value');
  const root = createInjector();
  const child = new Injector(
    [
      {
        provide: value,
        useFactory() {
          inject(Injector).destroy();
          return { [Symbol.dispose]: dispose };
        },
      },
    ],
    root,
    true,
  );
  expect(() => child.get(value)).toThrow(/destroyed/);
  expect(dispose).toHaveBeenCalledOnce();
  const destroy = vi.spyOn(child, 'destroy');
  child.activate();
  root.destroy();
  expect(destroy).not.toHaveBeenCalled();
  expect(getCurrentInjector()).toBeUndefined();
});

test('failed nested providers retry and keep the declaring injector across child lookups', () => {
  const value = new InjectionToken<Injector>('owner');
  const alias = new InjectionToken<Injector>('alias');
  let count = 0;
  const root = createInjector([
    { provide: alias, useExisting: value },
    {
      provide: value,
      useFactory: () => {
        if (!count++) return inject(alias);
        return inject(Injector);
      },
    },
  ]);
  const child = root.createChild();
  expect(() => child.get(alias)).toThrow(/Circular/);
  expect(getCurrentInjector()).toBeUndefined();
  expect(child.get(alias, { skipSelf: true, self: true })).toBe(root);
  expect(root.get(value)).toBe(root);
  expect(count).toBe(2);
  root.destroy();
});

test('a failed deferred factory discards its own work and can retry with a new consumer', () => {
  const service = new InjectionToken<string>('service');
  const events: number[] = [];
  let attempts = 0;
  const host = createInjector([
    {
      provide: service,
      useFactory() {
        const attempt = ++attempts;
        effect(() => events.push(attempt));
        if (attempt === 1) throw Error('retry');
        return 'cached';
      },
    },
  ]);
  const first = new Injector([], host, true);
  expect(() => first.get(service)).toThrow('retry');
  first.activate();
  expect(events).toEqual([]);
  const abandoned = new Injector([], host, true);
  expect(abandoned.get(service)).toBe('cached');
  abandoned.destroy();
  expect(events).toEqual([]);
  const live = new Injector([], host, true);
  expect(live.get(service)).toBe('cached');
  live.activate();
  expect(host.get(service)).toBe('cached');
  expect(events).toEqual([2]);
  host.destroy();
});

test('root registration is per class and keeps inherited tokens explicit', () => {
  @di.Injectable({ providedIn: 'root' })
  class Session {}
  class Tab extends Session {}
  const root = createInjector();
  const tab = root.createChild([Tab]);
  expect(root.get(Tab, { optional: true })).toBeNull();
  expect(tab.get(Tab)).toBeInstanceOf(Tab);
  expect(root.get(Session)).toBe(tab.get(Session));
  expect(tab.get(di.Injector)).toBe(tab);
  expect(tab.get(DestroyRef, { skipSelf: true })).toBe(root);
  root.destroy();
});

test('deferred get forwards its queue through multiple scopes even without a current injector', () => {
  const events: string[] = [];
  const key = new InjectionToken('key', {
    factory() {
      effect(() => events.push('start'));
      return inject(Injector);
    },
  });
  const host = createInjector();
  const middle = host.createChild();
  const child = new Injector([], middle, true);
  expect(child.get(key, { skipSelf: true, self: true, optional: true })).toBeNull();
  expect(child.get(key, { skipSelf: true })).toBe(host);
  expect(events).toEqual([]);
  child.activate();
  expect(events).toEqual(['start']);
  host.destroy();
});

test('a legacy remote can add startup callbacks to a plain Set before the first commit', () => {
  // The 0.1.1 signals entry point only knows about the shared pending Set.
  const pending = Symbol.for('@xmob/di/pending/v1');
  const start = vi.fn();
  class Service {
    constructor() {
      const scope = inject(Injector) as Injector & { [pending]: Set<() => void> };
      scope[pending].add(start);
    }
  }
  const host = createInjector([Service]);
  const abandoned = new Injector([], host, true);
  const instance = abandoned.get(Service);
  abandoned.destroy();
  const consumer = new Injector([], host, true);
  expect(consumer.get(Service)).toBe(instance);
  expect(start).not.toHaveBeenCalled();
  consumer.activate();
  host.get(Service);
  expect(start).toHaveBeenCalledOnce();
  host.destroy();
});

test('a failed startup preserves the original error alongside cleanup failures', () => {
  const injector = new Injector([], undefined, true);
  const start = Error('start');
  const cleanup = Error('cleanup');
  injector.onDestroy(() => {
    throw cleanup;
  });
  injector.run(() =>
    effect(() => {
      throw start;
    }),
  );
  let thrown: unknown;
  try {
    injector.activate();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(AggregateError);
  const [first, second] = (thrown as AggregateError).errors;
  expect(first).toBe(start);
  expect(second.errors).toEqual([cleanup]);
  expect(injector.destroyed).toBe(true);
});

test('a failed factory that destroys its injector does not restore a stale queue', () => {
  const injector = new Injector([], undefined, true);
  injector.provide([
    {
      provide: name,
      useFactory() {
        injector.destroy();
        throw Error('factory failed');
      },
    },
  ]);
  expect(() => injector.get(name)).toThrow('factory failed');
  expect(() => injector.activate()).not.toThrow();
  expect(injector.destroyed).toBe(true);
});

test('a startup task can cancel a later effect in the same queue', () => {
  const skipped = vi.fn();
  const service = new InjectionToken('service', {
    factory() {
      effect(() => later.destroy());
      const later = effect(skipped);
      return true;
    },
  });
  const root = createInjector();
  const consumer = new Injector([], root, true);
  consumer.get(service);
  consumer.activate();
  expect(skipped).not.toHaveBeenCalled();
  root.destroy();
});
