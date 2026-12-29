import { PassThrough } from 'node:stream';
import { autorun, computed, createAtom, reaction, when } from '@xmob/core';
import { createInjector, inject, InjectionToken, Injector } from '@xmob/core/di';
import { renderComponent, useInjectedObserver } from '@xmob/react/runtime';
import { enableStaticRendering, isUsingStaticRendering, observer } from '@xmob/react';
import { Suspense, useState, type ReactNode } from 'react';
import { renderToString, renderToStaticMarkup, renderToPipeableStream } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => enableStaticRendering(false));

test('server rendering runs the component without subscribing, with or without static mode', () => {
  const observed = vi.fn();
  const atom = createAtom('server', observed);
  const View = observer(function View() {
    const [value] = useState('server');
    atom.reportObserved();
    return <span>{value}</span>;
  });

  expect(isUsingStaticRendering()).toBe(false);
  expect(renderToString(<View />)).toBe('<span>server</span>');
  enableStaticRendering(true);
  expect(isUsingStaticRendering()).toBe(true);
  expect(renderToString(<View />)).toBe('<span>server</span>');
  expect(observed).not.toHaveBeenCalled();
});

test('nested model SSR renders request-local dependencies without attaching abandoned scopes', () => {
  const title = new InjectionToken<string>('title');
  const started = vi.fn();
  const disposed = vi.fn();
  const observed = vi.fn();
  const atom = createAtom('title', observed);
  class Service {
    name = inject.get(title);
    constructor() {
      autorun(started);
    }
  }
  function request(name: string) {
    const root = createInjector([{ provide: title, useValue: name }]);
    class Parent {
      static injector = root;
      static providers = [Service];
      service = inject.get(Service);
      constructor(readonly props: { count: number }) {
        autorun(started);
        reaction(started, started, { fireImmediately: true });
        when(() => true, started);
        inject.get(Injector).onDestroy(disposed);
      }
    }
    class Child {
      parent = inject.get(Parent);
    }
    const Row = renderComponent(Child, ({ parent }) => {
      atom.reportObserved();
      return <p>{parent.service.name + ' / ' + parent.props.count}</p>;
    });
    const View = renderComponent(Parent, () => <Row />);
    try {
      expect(renderToString(<View count={2} />)).toBe('<p>' + name + ' / 2</p>');
      expect(renderToStaticMarkup(<View count={7} />)).toBe('<p>' + name + ' / 7</p>');
    } finally {
      root.destroy();
    }
  }
  request('Ada');
  request('Lin');
  expect(observed).not.toHaveBeenCalled();
  expect(started).not.toHaveBeenCalled();
  expect(disposed).not.toHaveBeenCalled();
});

test('server rendering never installs a listener or timeout for a pending when', () => {
  const controller = new AbortController();
  const add = vi.spyOn(controller.signal, 'addEventListener');
  vi.useFakeTimers();
  try {
    class Waiting {
      constructor() {
        when(
          () => false,
          () => {},
          { signal: controller.signal, timeout: 1 },
        );
      }
    }
    const Page = renderComponent(Waiting, () => <p>ready</p>);
    const timers = vi.getTimerCount();
    expect(renderToString(<Page />)).toBe('<p>ready</p>');
    expect(vi.getTimerCount()).toBe(timers);
    expect(add).not.toHaveBeenCalled();
  } finally {
    add.mockRestore();
    vi.useRealTimers();
  }
});

test('streaming SSR preserves each parent model across concurrent Suspense retries', async () => {
  const account = new InjectionToken<string>('account');
  const started = vi.fn();
  class Session {
    name = inject.get(account);
    onMount = started;
  }
  async function stream(name: string) {
    const injector = createInjector([{ provide: account, useValue: name }]);
    class Parent {
      static injector = injector;
      session = inject.singleton(Session);
      constructor() {
        autorun(started);
      }
    }
    class Child {
      parent = inject.get(Parent);
    }
    function Label() {
      return useInjectedObserver((read) => {
        const session = read.singleton(Session);
        expect(read.get(Child).parent.session).toBe(session);
        return <b>{session.name}</b>;
      });
    }
    const User = renderComponent(Child, () => <Label />);

    let resume!: () => void;
    const pending = new Promise<void>((done) => {
      resume = done;
    });
    let ready = false;
    function Gate({ children }: { children: ReactNode }) {
      if (!ready) throw pending;
      return children;
    }
    const Page = renderComponent(Parent, () => (
      <Suspense fallback="loading">
        <Gate>
          <User />
        </Gate>
      </Suspense>
    ));
    try {
      return await new Promise<string>((resolve, reject) => {
        const output = new PassThrough();
        let html = '';
        output.setEncoding('utf8');
        output.on('data', (chunk) => {
          html += chunk;
        });
        output.on('end', () => resolve(html));
        output.on('error', reject);
        const response = renderToPipeableStream(<Page />, {
          onShellReady() {
            ready = true;
            resume();
          },
          onAllReady() {
            response.pipe(output);
          },
          onError: reject,
        });
      });
    } finally {
      injector.destroy();
    }
  }
  const [a, b] = await Promise.all([stream('Ada'), stream('Lin')]);
  expect(a).toContain('<b>Ada</b>');
  expect(b).toContain('<b>Lin</b>');
  expect(started).not.toHaveBeenCalled();
});

test('injecting a new provider during SSR leaves no active subscription or injection context', () => {
  const started = vi.fn();
  class Audit {
    constructor() {
      autorun(started);
      reaction(started, started);
      when(() => true, started);
    }
  }
  const root = createInjector([Audit]);
  class Status {
    static injector = root;
    label = 'ready';
  }
  function Subcomp() {
    return useInjectedObserver((read) => {
      read.get(Audit);
      return <span>{read.get(Status).label}</span>;
    });
  }
  const Badge = renderComponent(Status, () => <Subcomp />);
  try {
    expect(renderToStaticMarkup(<Badge />)).toBe('<span>ready</span>');
    expect(started).not.toHaveBeenCalled();
    expect(() => inject.get(Status)).toThrow(/context/);
    const stop = autorun(started);
    stop();
    expect(started).toHaveBeenCalledOnce();
  } finally {
    root.destroy();
  }
});

test('static views share a temporary result without subscribing, even with keepAlive', () => {
  const observed = vi.fn();
  const source = createAtom('external', observed);
  const read = vi.fn(() => {
    source.reportObserved();
    return {};
  });
  const images = computed(read, { keepAlive: true });
  const preview = computed(() => images.get());
  const View = observer(() => <span>{String(preview.get() === preview.get())}</span>);
  for (const mode of [false, true]) {
    enableStaticRendering(mode);
    expect(renderToStaticMarkup(<View />)).toBe('<span>true</span>');
    expect(observed).not.toHaveBeenCalled();
  }
  expect(read).toHaveBeenCalledTimes(2);
  const Failed = observer(() => {
    images.get();
    throw Error('failed view');
  });
  expect(() => renderToStaticMarkup(<Failed />)).toThrow('failed view');
  expect(observed).not.toHaveBeenCalled();

  expect(images.get()).toBe(images.get());
  expect(read).toHaveBeenCalledTimes(4);
  expect(observed).toHaveBeenCalledOnce();
});
