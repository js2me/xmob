// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { action, computed, observable, onBecomeUnobserved } from 'mobx';
import { observer } from 'mobx-react-lite';
import { observable as native } from '@xmob/core';
import { expect, test, vi } from 'vitest';

class Line {
  @observable accessor quantity = 1;
  constructor(readonly price: number) {}
  @computed get total() {
    return this.quantity * this.price;
  }
  @action.bound add() {
    this.quantity++;
  }
}

test('a compound dialog opens and closes through the mobx-react-lite alias', async () => {
  const open = observable.box(false);
  const DialogView = ({ children }: { children: ReactNode }) =>
    open.get() ? <section role="dialog">{children}</section> : null;
  DialogView.Header = () => <h1>Run scenario</h1>;
  DialogView.Body = () => <p>Steps</p>;
  DialogView.Footer = () => <button onClick={() => open.set(false)}>Close</button>;
  const Dialog = observer(DialogView);

  const container = document.createElement('div');
  const root = createRoot(container);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  try {
    await act(() =>
      root.render(
        <Dialog>
          <Dialog.Header />
          <Dialog.Body />
          <Dialog.Footer />
        </Dialog>,
      ),
    );
    expect(container.childElementCount).toBe(0);
    await act(() => open.set(true));
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toBe('Run scenarioStepsClose');
    await act(() => dialog!.querySelector('button')!.click());
    expect(container.childElementCount).toBe(0);
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

test('an observed row follows selection in an automatically tracked parent', async () => {
  const first = new Line(3);
  const second = new Line(5);
  const selected = native.box(first);
  const released = vi.fn();
  const unmounted = vi.fn();
  onBecomeUnobserved(first, 'total', released);
  onBecomeUnobserved(second, 'total', unmounted);
  const Row = observer(({ line }: { line: Line }) => (
    <button onClick={line.add}>{line.total}</button>
  ));
  const Cart = () => <Row line={selected.get()} />;
  const container = document.createElement('div');
  const root = createRoot(container);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  try {
    await act(() => root.render(<Cart />));
    expect(container.textContent).toBe('3');
    await act(() => container.querySelector('button')!.click());
    expect(container.textContent).toBe('6');
    await act(() => selected.set(second));
    expect(container.textContent).toBe('5');
    expect(released).toHaveBeenCalledOnce();
    await act(() => first.add());
    expect(container.textContent).toBe('5');
    await act(() => container.querySelector('button')!.click());
    expect(container.textContent).toBe('10');
    expect(unmounted).not.toHaveBeenCalled();
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
  expect(unmounted).toHaveBeenCalledOnce();
});
