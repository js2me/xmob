import { component, observer } from '@xmob/core';
import { createInjector, DestroyRef, inject, InjectionToken } from '@xmob/core/di';
import { createModel } from '@xmob/core/model';
import { createModuleHost, type ModuleContext } from '@xmob/core/modules';
import { effect, signal } from '@xmob/core/signals';
import { expect, expectTypeOf, test, vi } from 'vitest';

test('models own one shallow props object and apply updates in a batch', () => {
  const changes: string[] = [];
  const file = { id: 7 };
  type Props = { file: typeof file; name: string; prefix?: string };
  class Row {
    constructor(readonly props: Props) {
      effect(() => {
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

test('a microfrontend owns its mounted models and services across reconnects', async () => {
  const workspace = new InjectionToken<string>('workspace');
  const root = createInjector([{ provide: workspace, useValue: 'shared' }]);
  const host = createModuleHost(root);
  const page = signal(1);
  const log: string[] = [];
  class Request {
    name = inject(workspace);
    ngOnDestroy() {
      log.push('request');
    }
  }
  class Panel {
    request = inject(Request);
    ngOnDestroy() {
      log.push('panel');
    }
  }
  class Row {
    panel = inject(Panel);
    constructor() {
      effect((onCleanup) => {
        log.push('page ' + page());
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
      const panel = createModel(Panel, {}, { injector, providers: [Request] });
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
      inject(DestroyRef).onDestroy(stop);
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
      inject(DestroyRef).onDestroy(() => {
        throw new Error('cleanup');
      });
      throw new Error('start');
    }
  }
  expect(() => createModel(Broken, {})).toThrow(AggregateError);
});

test('the public component infers model props and gives a clear error without the plugin', () => {
  class User {
    constructor(readonly props: { id: string }) {}
  }
  const define = () =>
    component(User, (user) => {
      expectTypeOf(user).toEqualTypeOf<User>();
      return user.props.id;
    });
  type ViewProps = Parameters<ReturnType<typeof define>>[0];
  expectTypeOf<ViewProps['id']>().toEqualTypeOf<string>();
  expectTypeOf<{}>().not.toExtend<ViewProps>();
  expect(define).toThrow(/xmob\(\).*Vite/);
  expect(() => observer(() => null)).toThrow(/xmob\(\).*Vite/);
});
