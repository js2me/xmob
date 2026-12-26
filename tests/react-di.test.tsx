// @vitest-environment jsdom
import { createInjector, DestroyRef, inject, InjectionToken } from '@xmob/core/di';
import { effect } from '@xmob/core/signals';
import { renderComponent } from '@xmob/react/runtime';
import { StrictMode, Suspense, act, useLayoutEffect, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

let root: Root;
let element: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  element = document.createElement('div');
  root = createRoot(element);
});
afterEach(async () => {
  await act(() => root.unmount());
  vi.unstubAllGlobals();
});

const render = (content: ReactNode) => act(() => root.render(content));

test('nested models share parent services, keep live props and dispose on key change or unmount', async () => {
  const Name = new InjectionToken<string>('name');
  const parent = createInjector([{ provide: Name, useValue: 'root' }]);
  const seen = new Set<Panel>();
  const active = new Set<Panel>();
  const log: string[] = [];
  class Panel {
    name = inject(Name);
    scope = inject(DestroyRef);
    constructor(readonly props: { label: string; extra?: string }) {
      active.add(this);
      effect(() => {
        log.push(props.label + (props.extra ?? ''));
      });
    }
    ngOnDestroy() {
      active.delete(this);
    }
  }
  class Child {
    panel = inject(Panel);
  }
  const Row = renderComponent(Child, ({ panel }) => {
    seen.add(panel);
    return (
      <span>
        {panel.name} {panel.props.label}
      </span>
    );
  });
  const Page = renderComponent(
    Panel,
    () => (
      <>
        <Row />
        <Row />
      </>
    ),
    { injector: parent },
  );
  await render(
    <StrictMode>
      <Page label="one" extra="!" />
    </StrictMode>,
  );
  expect(element.textContent).toBe('root oneroot one');
  expect(active.size).toBe(1);
  const [model] = active;
  log.length = 0;
  await render(
    <StrictMode>
      <Page label="two" />
    </StrictMode>,
  );
  expect(element.textContent).toBe('root tworoot two');
  expect(seen.size).toBe(1);
  expect(log).toEqual(['two']);
  expect('extra' in model.props).toBe(false);
  await render(
    <StrictMode>
      <Page key="new" label="three" />
    </StrictMode>,
  );
  expect(model.scope.destroyed).toBe(true);
  expect(seen.size).toBe(2);
  expect(active.size).toBe(1);
  await render(null);
  expect(active.size).toBe(0);
  expect(parent.destroyed).toBe(false);
  parent.destroy();
});

test('suspended and server renders never start uncommitted models', async () => {
  const started = vi.fn();
  class Model {
    constructor() {
      started();
    }
  }
  const Page = renderComponent(Model, () => <b>live</b>, { fallback: 'loading' });
  function Block(): never {
    throw new Promise(() => {});
  }
  expect(renderToString(<Page />)).toBe('loading');
  await render(
    <Suspense fallback="wait">
      <Page />
      <Block />
    </Suspense>,
  );
  expect(element.textContent).toBe('wait');
  expect(started).not.toHaveBeenCalled();
  await render(<Page />);
  expect(element.textContent).toBe('live');
  expect(started).toHaveBeenCalledOnce();
});

test('prop synchronization preserves callback and element identity', async () => {
  const original = vi.fn();
  const next = vi.fn();
  class Button {
    constructor(readonly props: { onClick: () => void; children: ReactNode }) {}
  }
  let model!: Button;
  const Action = renderComponent(Button, (b) => {
    model = b;
    return <button onClick={b.props.onClick}>{b.props.children}</button>;
  });
  const label = <span>save</span>;
  await render(<Action onClick={original}>{label}</Action>);
  expect(model.props.onClick).toBe(original);
  expect(model.props.children).toBe(label);
  await render(<Action onClick={next}>update</Action>);
  element.querySelector('button')!.click();
  expect(original).not.toHaveBeenCalled();
  expect(next).toHaveBeenCalledOnce();
  expect(element.textContent).toBe('update');
});
test('restoring a suspended subtree waits for a fresh parent scope', async () => {
  const started = vi.fn();
  const stopped = vi.fn();
  class Panel {}
  class Child {
    parent = inject(Panel);
    constructor() {
      started();
    }
    ngOnDestroy() {
      stopped();
    }
  }
  const Row = renderComponent(Child, () => <p>child</p>);
  const Page = renderComponent(Panel, () => <Row />);
  const pending = new Promise<never>(() => {});
  function Block({ hidden }: { hidden: boolean }) {
    if (hidden) throw pending;
    return null;
  }
  const screen = (hidden: boolean) => (
    <Suspense fallback="wait">
      <Page />
      <Block hidden={hidden} />
    </Suspense>
  );
  await render(screen(false));
  expect(element.textContent).toBe('child');
  await render(screen(true));
  expect(stopped).toHaveBeenCalledOnce();
  await render(screen(false));
  expect(element.textContent).toBe('child');
  expect(started).toHaveBeenCalledTimes(2);
  await render(null);
  expect(stopped).toHaveBeenCalledTimes(2);
});
test('a parent disconnected between render and commit cannot start a late model', async () => {
  const parent = createInjector();
  const start = vi.fn();
  class Panel {
    constructor() {
      start();
    }
  }
  const Page = renderComponent(Panel, () => <p>late</p>, { injector: parent });
  function Disconnect() {
    useLayoutEffect(() => parent.destroy(), []);
    return null;
  }
  await render(
    <>
      <Disconnect />
      <Page />
    </>,
  );
  expect(start).not.toHaveBeenCalled();
  expect(element.textContent).toBe('');
});
