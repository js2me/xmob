// @vitest-environment jsdom
import {
  autorun,
  component,
  computed,
  makeAutoObservable,
  observable,
  onBecomeObserved,
  onBecomeUnobserved,
  reaction,
  when,
} from '@xmob/core';
import { createInjector, Injector, inject, InjectionToken } from '@xmob/core/di';
import { renderComponent, useInjectedObserver } from '@xmob/react/runtime';
import {
  Component,
  StrictMode,
  Suspense,
  act,
  forwardRef,
  memo,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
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
    name = inject.get(Name);
    scope = inject.get(Injector);
    constructor(readonly props: { label: string; extra?: string }) {
      autorun(() => {
        active.add(this);
      });
      autorun(() => {
        log.push(props.label + (props.extra ?? ''));
      });
    }
    ngOnDestroy() {
      active.delete(this);
    }
  }
  class Child {
    panel = inject.get(Panel);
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
  expect(seen.has(model)).toBe(true);
  for (const previous of seen) {
    if (previous !== model) expect(previous.scope.destroyed).toBe(true);
  }
  const rendered = seen.size;
  log.length = 0;
  await render(
    <StrictMode>
      <Page label="two" />
    </StrictMode>,
  );
  expect(element.textContent).toBe('root tworoot two');
  expect(seen.size).toBe(rendered);
  expect([...active]).toEqual([model]);
  expect(log).toEqual(['two']);
  expect('extra' in model.props).toBe(false);
  await render(
    <StrictMode>
      <Page key="new" label="three" />
    </StrictMode>,
  );
  expect(model.scope.destroyed).toBe(true);
  expect(seen.size).toBeGreaterThan(rendered);
  expect(active.has(model)).toBe(false);
  expect(active.size).toBe(1);
  await render(null);
  expect(active.size).toBe(0);
  expect(parent.destroyed).toBe(false);
  parent.destroy();
});

test('an explicit fallback opts into client-only construction after commit', async () => {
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

test('React renders fallback components with props, hooks and independent cleanup', async () => {
  type Props = { id: number };
  const created = vi.fn();
  const stopped = vi.fn();
  class AppModel {
    constructor(readonly props: Props) {
      created(props.id);
    }
  }
  function Loader({ id }: Props) {
    const [label] = useState('Loading ' + id);
    useEffect(
      () => () => {
        stopped(id);
      },
      [id],
    );
    return <span>{label}</span>;
  }
  const Forwarded = forwardRef<HTMLDivElement, Props>((props, ref) => (
    <div ref={ref}>
      <Loader {...props} />
    </div>
  ));
  const view = (app: AppModel) => <b>{app.props.id}</b>;
  if (false) {
    component(AppModel, view, { fallback: <Loader id={1} /> });
    component(AppModel, view, { fallback: memo(Loader) });
    component(AppModel, view, { fallback: Forwarded });
  }
  for (const fallback of [Loader, memo(Loader), Forwarded, memo(Forwarded)]) {
    const App = renderComponent(AppModel, view, { fallback });
    created.mockClear();
    stopped.mockClear();
    expect(renderToString(<App id={42} />)).toContain('<span>Loading 42</span>');
    expect(created).not.toHaveBeenCalled();
    await render(<App id={7} />);
    expect(element.textContent).toBe('7');
    expect(created.mock.calls).toEqual([[7]]);
    expect(stopped.mock.calls).toEqual([[7]]);
    await render(<App id={8} />);
    expect(element.textContent).toBe('8');
    expect(created).toHaveBeenCalledOnce();
    await render(null);
    await render(<App id={9} />);
    expect(stopped.mock.calls).toEqual([[7], [9]]);
    expect(created.mock.calls).toEqual([[7], [9]]);
    await render(null);
  }
});

test('React preserves ready-made JSX, a render function and null during SSR', () => {
  class AppModel {
    constructor(readonly props: { id: number }) {
      throw Error('unexpected server construction');
    }
  }
  const view = (app: AppModel) => <b>{app.props.id}</b>;
  const Fixed = renderComponent(AppModel, view, { fallback: <i>fixed</i> });
  const Inline = renderComponent(AppModel, view, { fallback: ({ id }) => <i>{id}</i> });
  const Empty = renderComponent(AppModel, view, { fallback: null });
  expect(renderToString(<Fixed id={4} />)).toBe('<i>fixed</i>');
  expect(renderToString(<Inline id={4} />)).toBe('<i>4</i>');
  expect(renderToString(<Empty id={4} />)).toBe('');
});

test('React composition options isolate mounts of one class and override scoped services before construction', async () => {
  const name = inject.token<string>('name');
  using first = createInjector([{ provide: name, useValue: 'first' }]);
  using second = createInjector([{ provide: name, useValue: 'second' }]);
  const constructed = vi.fn();
  class Service {
    constructor(readonly id: number) {
      constructed(id);
    }
  }
  class Model {
    name = inject.get(name);
    service: Service;
    constructor(props: { id: number }) {
      this.service = inject.scoped(Service, props.id);
    }
  }
  const view = (model: Model) => <span>{model.name + '/' + model.service.id}</span>;
  const Left = renderComponent(Model, view, {
    injector: first,
    providers: [
      { provide: name, useValue: 'local' },
      { provide: Service, useValue: { id: 42 } },
    ],
    fallback: null,
  });
  const Right = renderComponent(Model, view, { injector: second });

  await render(
    <>
      <Left id={1} />
      <Right id={2} />
    </>,
  );
  expect(element.textContent).toBe('local/42second/2');
  expect(constructed).toHaveBeenCalledExactlyOnceWith(2);
  expect(first.get(name)).toBe('first');
  expect(second.get(name)).toBe('second');
  await render(null);
});

test('an explicit parent injector takes precedence over the surrounding React model', async () => {
  const key = inject.token<string>('key');
  using root = createInjector([{ provide: key, useValue: 'root' }]);
  class Outer {}
  class Inner {
    value = inject.get(key);
  }
  class Row {
    parent = inject.get(Inner);
  }
  const Child = renderComponent(Row, (row) => <span>{row.parent.value}</span>);
  const Nested = renderComponent(Inner, () => <Child />, { injector: root });
  const App = renderComponent(Outer, () => <Nested />, {
    providers: [{ provide: key, useValue: 'outer' }],
  });
  await render(<App />);
  expect(element.textContent).toBe('root');
  await render(null);
  expect(root.destroyed).toBe(false);
  root.destroy();
  await render(<App />);
  expect(element.textContent).toBe('');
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
    parent = inject.get(Panel);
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
test('a parent disconnected between render and commit cannot start a late subscription', async () => {
  const parent = createInjector();
  const start = vi.fn();
  class Panel {
    constructor() {
      autorun(start);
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

test.each([false, true])(
  'hydration reuses the model HTML and tracks mutations (StrictMode %s)',
  async (strict) => {
    const started = vi.fn();
    const ended = vi.fn();
    const clicks = observable.box(0);
    const observed = vi.fn();
    const released = vi.fn();
    onBecomeObserved(clicks, observed);
    onBecomeUnobserved(clicks, released);

    class Counter {
      value = 1;
      constructor(readonly props: { title: string }) {
        makeAutoObservable(this);
        autorun(({ onCleanup: cleanup }) => {
          started();
          cleanup(ended);
        });
      }
    }
    class Button {
      counter = inject.get(Counter);
    }
    const Action = renderComponent(Button, ({ counter }) => (
      <button onClick={() => counter.value++}>
        {counter.props.title + ' ' + (counter.value + clicks.get())}
      </button>
    ));
    const Panel = renderComponent(Counter, () => <Action />);
    const screen = (title: string) =>
      strict ? (
        <StrictMode>
          <Panel title={title} />
        </StrictMode>
      ) : (
        <Panel title={title} />
      );
    const page = screen('Items');
    const markup = renderToString(page);
    expect(markup).toBe('<button>Items 1</button>');
    expect(started).not.toHaveBeenCalled();
    expect(observed).not.toHaveBeenCalled();
    const onRecoverableError = vi.fn();
    await act(() => root.unmount());
    element.innerHTML = markup;
    const original = element.firstChild as HTMLButtonElement;
    await act(() => {
      root = hydrateRoot(element, page, { onRecoverableError });
    });
    expect(element.firstChild).toBe(original);
    const mounts = started.mock.calls.length;
    expect(mounts - ended.mock.calls.length).toBe(1);
    expect(mounts).toBe(1);
    expect(observed.mock.calls.length - released.mock.calls.length).toBe(1);
    await act(() => original.click());
    expect(original.textContent).toBe('Items 2');
    await render(screen('Count'));
    await act(() => clicks.set(3));
    expect(original.textContent).toBe('Count 5');
    expect(element.firstChild).toBe(original);
    expect(started).toHaveBeenCalledTimes(mounts);
    expect(onRecoverableError).not.toHaveBeenCalled();
    await render(null);
    expect(ended).toHaveBeenCalledTimes(mounts);
    expect(released).toHaveBeenCalledTimes(observed.mock.calls.length);
  },
);

test('the first client commit already contains the view before model effects run', async () => {
  const log: string[] = [];
  class Model {
    constructor(readonly props: { title: string }) {
      autorun(() => {
        log.push('start ' + element.textContent);
      });
    }
  }
  const Page = renderComponent(Model, (model) => {
    log.push('render ' + model.props.title);
    return <b>{model.props.title}</b>;
  });
  function Before() {
    useLayoutEffect(() => {
      log.push('layout ' + element.textContent);
    }, []);
    return null;
  }
  await render(
    <>
      <Before />
      <Page title="ready" />
    </>,
  );
  expect(log).toEqual(['render ready', 'layout ready', 'start ready']);
});

test('an abandoned tree does not activate views, services or reactions, even through a shared root', async () => {
  const source = observable.box(1);
  const observed = vi.fn();
  const released = vi.fn();
  onBecomeObserved(source, observed);
  onBecomeUnobserved(source, released);
  const events: string[] = [];
  class Service {
    constructor() {
      autorun(() => {
        events.push('service ' + source.get());
      });
    }
  }
  const parent = createInjector([Service]);
  class Model {
    service = inject.get(Service);
    constructor() {
      autorun(() => events.push('autorun ' + source.get()));
      reaction(
        () => source.get(),
        (n) => events.push('reaction ' + n),
        { fireImmediately: true },
      );
      when(
        () => source.get() > 0,
        () => events.push('when'),
      );
      autorun(() => {
        events.push('effect ' + source.get());
      });
    }
  }
  const Page = renderComponent(Model, () => <p>{source.get()}</p>, { injector: parent });
  const pending = new Promise<never>(() => {});
  function Block(): never {
    throw pending;
  }
  try {
    await render(
      <Suspense fallback="wait">
        <Page />
        <Block />
      </Suspense>,
    );
    expect(element.textContent).toBe('wait');
    expect(events).toEqual([]);
    expect(observed).not.toHaveBeenCalled();
    await render(null);
    source.set(2);
    expect(events).toEqual([]);
    await render(<Page />);
    expect(element.textContent).toBe('2');
    expect(events).toEqual(['service 2', 'autorun 2', 'reaction 2', 'when', 'effect 2']);
    await render(null);
    events.length = 0;
    source.set(3);
    expect(events).toEqual(['service 3']);
    parent.destroy();
    source.set(4);
    expect(events).toEqual(['service 3']);
    expect(released).toHaveBeenCalledOnce();
  } finally {
    parent.destroy();
  }
});

test('a suspended render reuses nested keepAlive results without retaining its model', async () => {
  const size = observable.box(128);
  const enter = vi.fn();
  onBecomeObserved(size, enter);
  const create = vi.fn(() => ({ size: size.get() }));
  class Avatar {
    @computed({ keepAlive: true })
    get images() {
      return create();
    }
    @computed
    get preview() {
      return this.images;
    }
  }
  const pending = new Promise<never>(() => {});
  const renders: boolean[] = [];
  const Page = renderComponent(Avatar, (avatar) => {
    renders.push(avatar.preview === avatar.images);
    throw pending;
  });
  await render(
    <Suspense fallback="wait">
      <Page />
    </Suspense>,
  );
  expect(element.textContent).toBe('wait');
  expect(renders.length).toBeGreaterThan(0);
  expect(renders.every(Boolean)).toBe(true);
  expect(create).toHaveBeenCalledTimes(renders.length);
  await render(null);
  expect(enter).not.toHaveBeenCalled();

  const current = new Avatar();
  const first = current.preview;
  expect(current.preview).toBe(first);
  expect(enter).toHaveBeenCalledOnce();
});

test('committing a snapshot rechecks stale fields, map keys and computed values', async () => {
  const value = observable.box(0);
  const rows = observable.map<string, number>();
  const released = vi.fn();
  onBecomeUnobserved(value, released);
  class Model {
    constructor() {
      makeAutoObservable(this);
      autorun(() => {
        value.set(1);
        rows.set('current', 2);
      });
    }
    get double() {
      return value.get() * 2;
    }
  }
  const renders: string[] = [];
  const Page = renderComponent(Model, (model) => {
    const text = [model.double, rows.get('current'), rows.has('current')].join('-');
    renders.push(text);
    return <p>{text}</p>;
  });
  await render(<Page />);
  expect(renders).toEqual(['0--false', '2-2-true']);
  expect(element.textContent).toBe('2-2-true');
  await act(() => {
    rows.set('other', 1);
  });
  expect(renders).toHaveLength(2);
  await act(() => value.set(3));
  expect(element.textContent).toBe('6-2-true');
  await act(() => {
    rows.delete('current');
  });
  expect(element.textContent).toBe('6--false');
  await render(null);
  expect(released).toHaveBeenCalledOnce();
});

test('retrying a suspended view prepares a fresh model and starts only its own effects', async () => {
  const starts: string[] = [];
  const stops: string[] = [];
  const source = observable.box(1);
  const observed = vi.fn();
  onBecomeObserved(source, observed);
  class Model {
    constructor(readonly props: { name: string }) {
      makeAutoObservable(this);
      autorun(({ onCleanup: cleanup }) => {
        const id = props.name;
        starts.push(id);
        cleanup(() => stops.push(id));
      });
    }
    get label() {
      return this.props.name + source.get();
    }
  }

  let release!: () => void;
  const promise = new Promise<void>((done) => {
    release = done;
  });
  let ready = false;
  const Page = renderComponent(Model, (model) => {
    const label = model.label;
    if (!ready) throw promise;
    return <span>{label}</span>;
  });
  await render(
    <Suspense fallback="wait">
      <Page name="old" />
    </Suspense>,
  );
  expect(element.textContent).toBe('wait');
  expect(observed).not.toHaveBeenCalled();
  expect(starts).toEqual([]);
  await render(
    <Suspense fallback="wait">
      <Page name="new" />
    </Suspense>,
  );
  await act(async () => {
    source.set(2);
    ready = true;
    release();
  });
  expect(element.textContent).toBe('new2');
  expect(starts).toEqual(['new']);
  expect(observed).toHaveBeenCalledOnce();
  await render(null);
  expect(stops).toEqual(['new']);
});

test('destroying the host disconnects a mounted model and drops its view subscription', async () => {
  const root = createInjector();
  const released = vi.fn();
  const stopped = vi.fn();
  const count = observable.box(2);
  onBecomeUnobserved(count, released);
  class Model {
    constructor() {
      autorun(({ onCleanup: cleanup }) => cleanup(stopped));
    }
  }
  const Page = renderComponent(Model, () => <p>{count.get()}</p>, { injector: root });
  await render(<Page />);
  expect(element.textContent).toBe('2');
  await act(() => root.destroy());
  expect(stopped).toHaveBeenCalledOnce();
  expect(released).toHaveBeenCalledOnce();
  expect(element.textContent).toBe('');
  await render(null);
  expect(stopped).toHaveBeenCalledOnce();
});

test('computed reads that initially fail can recover after commit', async () => {
  const available = observable.box(false);
  class Model {
    constructor() {
      makeAutoObservable(this);
    }
    get title() {
      if (!available.get()) throw new Error('missing');
      return 'ready';
    }
  }
  const Page = renderComponent(Model, (model) => {
    try {
      return <span>{model.title}</span>;
    } catch {
      return <span>empty</span>;
    }
  });
  await render(<Page />);
  expect(element.textContent).toBe('empty');
  await act(() => available.set(true));
  expect(element.textContent).toBe('ready');
});

test('StrictMode and discarded Suspense renders open a custom connection only once', async () => {
  const start = vi.fn();
  const close = vi.fn();
  const subscribed = vi.fn();
  class Model {
    constructor() {
      autorun(subscribed);
    }
    onMount(signal: AbortSignal) {
      start(signal);
      return close;
    }
  }
  const Page = renderComponent(Model, () => <b>mounted</b>);
  const never = new Promise<never>(() => {});
  function Block(): never {
    throw never;
  }
  await render(
    <StrictMode>
      <Suspense fallback="wait">
        <Page />
        <Block />
      </Suspense>
    </StrictMode>,
  );
  expect(start).not.toHaveBeenCalled();
  await render(
    <StrictMode>
      <Page />
    </StrictMode>,
  );
  expect(start).toHaveBeenCalledOnce();
  expect(subscribed).toHaveBeenCalledOnce();
  const [signal] = start.mock.calls[0];
  expect(signal.aborted).toBe(false);
  await render(null);
  expect(signal.aborted).toBe(true);
  expect(close).toHaveBeenCalledOnce();
});

test('mount failures reach the nearest React error boundary and abort the model', async () => {
  const failure = new Error('mount failed');
  const closed = vi.fn();
  class Panel {
    onMount(signal: AbortSignal) {
      signal.addEventListener('abort', closed);
      throw failure;
    }
  }
  class Boundary extends Component<{ children: ReactNode }> {
    override state = { failed: false };
    static getDerivedStateFromError(error: unknown) {
      return { failed: error === failure };
    }
    override render() {
      return this.state.failed ? 'caught' : this.props.children;
    }
  }
  const Page = renderComponent(Panel, () => <span>ready</span>);
  const report = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await render(
      <Boundary>
        <Page />
      </Boundary>,
    );
    expect(element.textContent).toBe('caught');
    expect(closed).toHaveBeenCalledOnce();
  } finally {
    report.mockRestore();
  }
});

test('a plain child only starts a lazy service when its own Suspense boundary commits', async () => {
  const value = observable.box(1);
  const observed = vi.fn();
  const released = vi.fn();
  onBecomeObserved(value, observed);
  onBecomeUnobserved(value, released);
  const events: string[] = [];
  class Service {
    constructor() {
      autorun(() => events.push('start'));
      autorun(({ onCleanup: cleanup }) => cleanup(() => events.push('stop')));
    }
  }
  const host = createInjector([Service]);
  class Panel {
    value = value;
  }
  let ready = false;
  let resume!: () => void;
  const pending = new Promise<void>((resolve) => {
    resume = resolve;
  });
  function Gate() {
    if (!ready) throw pending;
    return null;
  }
  function Subcomp() {
    return useInjectedObserver((read) => {
      const [show, toggle] = useState(true);
      if (!show) return <button onClick={() => toggle(true)}>hidden</button>;
      read.get(Service);
      const panel = read.get(Panel, { self: true });
      return (
        <>
          <button onClick={() => toggle(false)}>{panel.value.get()}</button>
          <Gate />
        </>
      );
    });
  }
  const Page = renderComponent(
    Panel,
    () => (
      <Suspense fallback="wait">
        <Subcomp />
      </Suspense>
    ),
    { injector: host },
  );
  try {
    await render(
      <StrictMode>
        <Page />
      </StrictMode>,
    );
    expect(element.textContent).toBe('wait');
    expect(events).toEqual([]);
    expect(observed).not.toHaveBeenCalled();
    await act(async () => {
      ready = true;
      resume();
    });
    expect(element.textContent).toBe('1');
    expect(events).toEqual(['start']);
    await act(() => value.set(2));
    expect(element.textContent).toBe('2');
    await act(() => element.querySelector('button')!.click());
    expect(element.textContent).toBe('hidden');
    await act(() => element.querySelector('button')!.click());
    expect(element.textContent).toBe('2');
    await render(null);
    expect(released).toHaveBeenCalledTimes(observed.mock.calls.length);
    expect(events).toEqual(['start']);
  } finally {
    host.destroy();
  }
  expect(events).toEqual(['start', 'stop']);
});

test('a child can request a provider for the first time after its parent commits', async () => {
  const events: string[] = [];
  const visible = observable.box(false);
  class Service {
    constructor() {
      autorun(({ onCleanup: cleanup }) => {
        events.push('start');
        cleanup(() => events.push('stop'));
      });
    }
  }
  class Panel {}
  function Toolbar() {
    return useInjectedObserver((read) => {
      read.get(Panel);
      if (!visible.get()) return null;
      read.get(Service);
      return <b>shown</b>;
    });
  }
  const Page = renderComponent(Panel, () => <Toolbar />, { providers: [Service] });
  await render(<Page />);
  expect(events).toEqual([]);
  await act(() => visible.set(true));
  expect(element.textContent).toBe('shown');
  await act(() => visible.set(false));
  expect(element.textContent).toBe('');
  await act(() => visible.set(true));
  expect(events).toEqual(['start']);
  await render(null);
  expect(events).toEqual(['start', 'stop']);
});

test('a transient JSX model only starts on commit and closes when React replaces the render', async () => {
  const version = observable.box(1);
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
  function Row() {
    return useInjectedObserver((read) => {
      const item = read(Item, version.get());
      expect(item.page).toBe(read.get(PageModel));
      return <span>{item.id}</span>;
    });
  }
  const Page = renderComponent(PageModel, () => <Row />);
  const tree = (
    <StrictMode>
      <Page />
    </StrictMode>
  );
  expect(renderToString(tree)).toContain('<span>1</span>');
  expect(log).toEqual([]);
  await render(tree);
  expect(log).toEqual(['start 1']);
  await act(() => version.set(2));
  expect(element.textContent).toBe('2');
  expect(log).toEqual(['start 1', 'stop 1', 'start 2']);
  await render(null);
  expect(log).toEqual(['start 1', 'stop 1', 'start 2', 'stop 2']);
});
