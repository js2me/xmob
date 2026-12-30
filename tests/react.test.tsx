// @vitest-environment jsdom

import { observable, onBecomeObserved, onBecomeUnobserved } from '@xmob/core';
import {
  Observer,
  enableStaticRendering,
  observer,
  useLocalObservable,
  useObserver,
} from '@xmob/react';
import {
  act,
  Component,
  createRef,
  forwardRef,
  StrictMode,
  Suspense,
  useLayoutEffect,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

function observableValue<T>(value: T, onObserved?: () => void, onUnobserved?: () => void) {
  const box = observable.box(value);
  if (onObserved) onBecomeObserved(box, onObserved);
  if (onUnobserved) onBecomeUnobserved(box, onUnobserved);
  return box;
}

let container: HTMLDivElement;
let root: Root | undefined;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
});

afterEach(async () => {
  await act(() => root?.unmount());
  root = undefined;
  enableStaticRendering(false);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render(node: ReactNode) {
  const client = (root ??= createRoot(container));
  await act(() => client.render(node));
}

test('observer tracks the current props and releases its observation on unmount', async () => {
  const firstReleased = vi.fn();
  const secondReleased = vi.fn();
  const first = observableValue(1, undefined, firstReleased);
  const second = observableValue(10, undefined, secondReleased);
  const renders = vi.fn();
  const View = observer(function View({ source }: { source: typeof first }) {
    renders();
    return <span>{source.get()}</span>;
  });

  await render(<View source={first} />);
  await render(<View source={first} />);
  expect(renders).toHaveBeenCalledTimes(1);
  await act(() => first.set(2));
  expect(container.textContent).toBe('2');

  await render(<View source={second} />);
  expect(firstReleased).toHaveBeenCalledTimes(1);
  expect(container.textContent).toBe('10');
  await act(() => first.set(3));
  expect(renders).toHaveBeenCalledTimes(3);

  await render(null);
  expect(secondReleased).toHaveBeenCalledTimes(1);
  await act(() => second.set(11));
  expect(renders).toHaveBeenCalledTimes(3);
});

test('observer keeps the parts of a compound component on the memo wrapper', async () => {
  const DialogView = ({ children }: { children: ReactNode }) => <section>{children}</section>;
  DialogView.Header = ({ title }: { title: string }) => <h1>{title}</h1>;
  DialogView.Body = () => <p>Steps</p>;
  DialogView.Footer = () => <button>Run</button>;
  const Dialog = observer(DialogView);

  expect(Dialog.Header).toBe(DialogView.Header);
  expect(Dialog.Body).toBe(DialogView.Body);
  expect(Dialog.Footer).toBe(DialogView.Footer);
  await render(
    <Dialog>
      <Dialog.Header title="Scenario" />
      <Dialog.Body />
      <Dialog.Footer />
    </Dialog>,
  );
  expect(container.textContent).toBe('ScenarioStepsRun');
});

test('observer keeps props required when React 19 ignores function defaultProps', () => {
  const View = ({ title }: { title: string }) => <h1>{title.toUpperCase()}</h1>;
  View.defaultProps = { title: 'Dialog' };
  const Heading = observer(View);

  // @ts-expect-error React 19 does not supply the missing title.
  const missing = <Heading />;
  expect(missing.props).not.toHaveProperty('title');
  expect(renderToString(<Heading title="Steps" />)).toBe('<h1>STEPS</h1>');
});

test('observer copies static descriptors without reading getters or replacing React fields', () => {
  const get = vi.fn(() => 'lazy');
  const View = Object.assign(() => null, {
    displayName: 'View',
    type: 'custom',
    compare: () => true,
  });
  Object.defineProperty(View, 'label', { enumerable: true, get });
  Object.defineProperty(View, 'hidden', { value: true });
  const Wrapped = observer(View);

  expect(get).not.toHaveBeenCalled();
  expect(Object.getOwnPropertyDescriptor(Wrapped, 'label')).toEqual(
    Object.getOwnPropertyDescriptor(View, 'label'),
  );
  expect(Wrapped).not.toHaveProperty('hidden');
  expect(Wrapped).not.toHaveProperty('type', View.type);
  expect(Wrapped).not.toHaveProperty('compare', View.compare);
  expect(Object.keys(Wrapped)).not.toContain('displayName');
});

test('observer accepts a forwardRef component and preserves the DOM ref', async () => {
  const value = observable.box(1);
  const ref = createRef<HTMLSpanElement>();
  const View = Object.assign(
    forwardRef<HTMLSpanElement, { label: string }>((props, ref) => (
      <span ref={ref}>
        {props.label} {value.get()}
      </span>
    )),
    { Label: () => <b>Value</b> },
  );
  const Counter = observer(View);
  expect(Counter.Label).toBe(View.Label);
  expect(Counter).not.toHaveProperty('render');
  await render(<Counter ref={ref} label="Value" />);
  expect(ref.current?.textContent).toBe('Value 1');
  await act(() => value.set(2));
  expect(ref.current?.textContent).toBe('Value 2');
});

test('Observer tracks both children and the render prop', async () => {
  const source = observableValue(1);
  const view = () => source.get();
  await render(
    <>
      <Observer>{view}</Observer>
      <Observer render={view} />
      <Observer />
    </>,
  );
  expect(container.textContent).toBe('11');
  await act(() => source.set(2));
  expect(container.textContent).toBe('22');
});

test('useObserver supports hooks in a transformed body under StrictMode', async () => {
  const source = observableValue(1);
  const released = vi.fn();
  const laterSource = observableValue(10, undefined, released);
  function View() {
    return useObserver(() => {
      const [later, setLater] = useState(false);
      return (
        <button onClick={() => setLater(true)}>
          {later ? laterSource.get() : source.get()}
        </button>
      );
    });
  }

  await render(
    <StrictMode>
      <View />
    </StrictMode>,
  );
  expect(container.textContent).toBe('1');
  await act(() => source.set(2));
  expect(container.textContent).toBe('2');
  await act(() => container.querySelector('button')!.click());
  expect(container.textContent).toBe('10');
  await act(() => laterSource.set(11));
  expect(container.textContent).toBe('11');
  await render(null);
  expect(released).toHaveBeenCalledTimes(1);
});

test('useObserver sees mutations between render and subscription', async () => {
  const source = observableValue(0);
  function View() {
    return useObserver(() => source.get());
  }
  function ChangeOnCommit() {
    useLayoutEffect(() => source.set(1), []);
    return null;
  }

  await render(
    <>
      <View />
      <ChangeOnCommit />
    </>,
  );
  expect(container.textContent).toBe('1');
});

test('static mode runs render hooks without observing on the client', async () => {
  const observed = vi.fn();
  const source = observableValue(1, observed);
  function View() {
    return useObserver(() => {
      const [label] = useState('value');
      return `${label}: ${source.get()}`;
    });
  }

  enableStaticRendering(true);
  await render(<View />);
  await act(() => source.set(2));
  expect(container.textContent).toBe('value: 1');
  expect(observed).not.toHaveBeenCalled();

  enableStaticRendering(false);
  await render(<View />);
  await act(() => source.set(3));
  expect(container.textContent).toBe('value: 3');
});

test('a suspended initial render releases its observation and can retry', async () => {
  const released = vi.fn();
  const source = observableValue(1, undefined, released);
  let ready = false;
  let resolve!: () => void;
  const pending = new Promise<void>((done) => {
    resolve = done;
  });
  function View() {
    return useObserver(() => {
      const value = source.get();
      if (!ready) throw pending;
      return value;
    });
  }

  await render(
    <Suspense fallback="Loading">
      <View />
    </Suspense>,
  );
  expect(container.textContent).toBe('Loading');
  expect(released).toHaveBeenCalled();

  await act(async () => {
    ready = true;
    resolve();
  });
  expect(container.textContent).toBe('1');
  await act(() => source.set(2));
  expect(container.textContent).toBe('2');
});

test('useObserver rethrows the original render error to React', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const failure = new Error('render failed');
  const caught = vi.fn();
  const released = vi.fn();
  const source = observableValue(1, undefined, released);

  class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    override state = { failed: false };

    static getDerivedStateFromError() {
      return { failed: true };
    }

    override componentDidCatch(error: Error) {
      caught(error);
    }

    override render() {
      return this.state.failed ? 'Failed' : this.props.children;
    }
  }

  function View() {
    return useObserver(() => {
      source.get();
      throw failure;
    });
  }

  function suppressExpectedError(event: ErrorEvent) {
    if (event.error === failure) event.preventDefault();
  }

  window.addEventListener('error', suppressExpectedError);
  try {
    await render(
      <Boundary>
        <View />
      </Boundary>,
    );
  } finally {
    window.removeEventListener('error', suppressExpectedError);
  }
  expect(container.textContent).toBe('Failed');
  expect(caught).toHaveBeenCalledWith(failure);
  expect(released).toHaveBeenCalled();
});

test('hydration starts tracking on the client', async () => {
  const observed = vi.fn();
  const source = observableValue(1, observed);
  function View() {
    return useObserver(() => {
      const [label] = useState('value');
      return (
        <span>
          {label}: {source.get()}
        </span>
      );
    });
  }

  container.innerHTML = renderToString(<View />);
  expect(observed).not.toHaveBeenCalled();

  const onRecoverableError = vi.fn();
  await act(() => {
    root = hydrateRoot(container, <View />, { onRecoverableError });
  });
  await act(() => source.set(2));
  expect(container.textContent).toBe('value: 2');
  expect(onRecoverableError).not.toHaveBeenCalled();
});

test('useLocalObservable retains the initialized store across renders', async () => {
  const initialize = vi.fn(() => ({ count: 1 }));
  const stores: ReturnType<typeof initialize>[] = [];
  function View({ label }: { label: string }) {
    const store = useLocalObservable(initialize);
    stores.push(store);
    return (
      <span>
        {label}: {store.count}
      </span>
    );
  }

  await render(<View label="first" />);
  await render(<View label="second" />);
  expect(container.textContent).toBe('second: 1');
  expect(initialize).toHaveBeenCalledTimes(1);
  expect(stores[0]).toBe(stores[1]);
});
