import { expect, test, vi } from 'vitest';
import {
  createInjector,
  inject,
  Injectable,
  InjectionToken,
  DestroyRef,
  Injector,
  runInInjectionContext,
} from '@xmob/core/di';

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
